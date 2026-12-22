import {
  canSkipFailedPhotos,
  createDebriefProgress,
  type DebriefEntry,
  sendMissionDebrief,
} from "@/services/missionDebriefService";
import { PhotosNotUploadedError } from "@/utils/photosNotUploadedError";

// A tiny stand-in for the server, so the tests check what families end up with.
type ProgressRow = { id: number; profile_id: number; completed: boolean };
const mockServer = {
  progress: [] as ProgressRow[],
  points: [] as { profile_id: number; source_id: number }[],
  rewards: [] as number[],
  photos: [] as string[],
  offlineUris: new Set<string>(),
  failNext: null as string | null,
};
const mockFail = (step: string) => {
  if (mockServer.failNext !== step) return;
  mockServer.failNext = null;
  throw new Error(`${step} failed`);
};

jest.mock("@/utils/imageCompression", () => ({ compressImageAsync: async (uri: string) => ({ uri }) }));
jest.mock("@/services/storageService", () => ({
  uploadUserActivityPhoto: jest.fn(async (file: { uri: string }) =>
    mockServer.offlineUris.has(file.uri) ? { success: false, error: "offline" } : { success: true, url: `https://x/${file.uri}` }
  ),
}));
jest.mock("@/services/activityService", () => ({
  completeActivity: async (_id: number, profileId: number) => {
    mockFail("rewards");
    mockServer.rewards.push(profileId);
    return { newBadges: [{ id: 7, name: "Trailblazer" }] };
  },
}));
jest.mock("@/services/activityProgressService", () => ({
  ensureProgressRows: async (ids: number[]) => {
    mockFail("ensure");
    const existingIncomplete = mockServer.progress.filter((r) => ids.includes(r.profile_id) && !r.completed);
    const inserted = ids
      .filter((id) => !mockServer.progress.some((r) => r.profile_id === id))
      .map((profile_id) => ({ id: profile_id * 100, profile_id, completed: false }));
    mockServer.progress.push(...inserted);
    return {
      progressIdByProfile: Object.fromEntries(mockServer.progress.map((r) => [r.profile_id, r.id])),
      inserted,
      existingIncomplete,
    };
  },
  updateProgressDebrief: async () => mockFail("answers"),
  completeProgressRows: async (ids: number[]) => {
    mockFail("complete");
    mockServer.progress.forEach((r) => {
      if (ids.includes(r.id)) r.completed = true;
    });
  },
  getMissionAchievementProgressIds: async (ids: number[]) =>
    new Set(mockServer.points.map((p) => p.source_id).filter((id) => ids.includes(id))),
  insertUserAchievementsForMission: async (rows: { profile_id: number; source_id: number }[]) => {
    mockServer.points.push(...rows);
    mockFail("points-reply");
  },
  getSavedActivityPhotoUrls: async (urls: string[]) => new Set(mockServer.photos.filter((u) => urls.includes(u))),
  insertUserActivityPhotos: async (rows: { photo_url: string }[]) => {
    mockServer.photos.push(...rows.map((r) => r.photo_url));
    mockFail("photos-reply");
  },
}));

const { uploadUserActivityPhoto } = jest.requireMock("@/services/storageService") as { uploadUserActivityPhoto: jest.Mock };

const activity = { id: 5, xp: 20 };
const entry = (profileId: number, ...photoUris: string[]): DebriefEntry => ({ profileId, photoUris, answer1: "", answer2: "" });

beforeEach(() => {
  Object.assign(mockServer, { progress: [], points: [], rewards: [], photos: [], offlineUris: new Set(), failNext: null });
  uploadUserActivityPhoto.mockClear();
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("sendMissionDebrief", () => {
  const input = { activity, teamId: 1, entries: [entry(1, "a", "b"), entry(2, "c")] };

  it("completes the mission and reports what was earned", async () => {
    const result = await sendMissionDebrief(input, createDebriefProgress());
    expect(result.firstTimers).toEqual([1, 2]);
    expect(result.unlockedBadges.map((b) => b.profile_id)).toEqual([1, 2]);
    expect(mockServer.progress.every((r) => r.completed)).toBe(true);
    expect(mockServer.photos).toEqual(["https://x/a", "https://x/b", "https://x/c"]);
  });

  it("changes nothing on the server when a photo fails, then only uploads what's left", async () => {
    mockServer.offlineUris.add("b");
    const progress = createDebriefProgress();
    await expect(sendMissionDebrief(input, progress)).rejects.toEqual(new PhotosNotUploadedError(1));
    expect(mockServer.progress).toEqual([]);
    expect(mockServer.points).toEqual([]);

    mockServer.offlineUris.clear();
    uploadUserActivityPhoto.mockClear();
    await sendMissionDebrief(input, progress);
    expect(uploadUserActivityPhoto).toHaveBeenCalledTimes(1);
    expect(mockServer.photos).toHaveLength(3);
  });

  it("can leave failed photos behind once everyone has one", async () => {
    mockServer.offlineUris.add("b");
    const progress = createDebriefProgress();
    await sendMissionDebrief(input, progress).catch(() => undefined);
    expect(canSkipFailedPhotos(input.entries, progress)).toBe(true);
    await sendMissionDebrief(input, progress, { skipFailedPhotos: true });
    expect(mockServer.photos).toEqual(["https://x/a", "https://x/c"]);
  });

  it("won't skip an explorer's only photo", async () => {
    mockServer.offlineUris.add("c");
    const progress = createDebriefProgress();
    await sendMissionDebrief(input, progress).catch(() => undefined);
    expect(canSkipFailedPhotos(input.entries, progress)).toBe(false);
  });

  it.each(["ensure", "answers", "points-reply", "complete", "rewards", "photos-reply"])(
    "gives every reward exactly once when it's interrupted at: %s",
    async (step) => {
      mockServer.failNext = step;
      const progress = createDebriefProgress();
      await expect(sendMissionDebrief(input, progress)).rejects.toThrow(step);

      // Through JSON, as if the app had been closed and the draft read back.
      const result = await sendMissionDebrief(input, JSON.parse(JSON.stringify(progress)));
      expect(result.firstTimers).toEqual([1, 2]);
      expect(result.unlockedBadges).toHaveLength(2);
      expect(mockServer.points.map((p) => p.profile_id)).toEqual([1, 2]);
      expect(mockServer.rewards).toEqual([1, 2]);
      expect(mockServer.photos).toHaveLength(3);
      expect(mockServer.progress.every((r) => r.completed)).toBe(true);
    }
  );

  it("doesn't reward a replay", async () => {
    await sendMissionDebrief(input, createDebriefProgress());
    const replay = await sendMissionDebrief({ ...input, entries: [entry(1, "d")] }, createDebriefProgress());
    expect(replay.firstTimers).toEqual([]);
    expect(replay.unlockedBadges).toEqual([]);
    expect(mockServer.points).toHaveLength(2);
    expect(mockServer.rewards).toEqual([1, 2]);
  });
});
