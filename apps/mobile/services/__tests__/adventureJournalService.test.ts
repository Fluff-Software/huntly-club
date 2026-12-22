import {
  type AdventureJournalInput,
  createAdventureSaveProgress,
  saveAdventureToJournal,
} from "@/services/adventureJournalService";

type Row = Record<string, unknown>;
const mockDb: Record<string, Row[]> = { journal_entries: [], user_achievements: [] };
let mockLoseReplyFrom: string | null = null;
const mockOffline = new Set<string>();

jest.mock("@/services/journalService", () => ({
  JOURNAL_XP_PER_ENTRY: 5,
  uploadJournalPhoto: jest.fn(async (uri: string) => {
    if (mockOffline.has(uri)) throw new Error("offline");
    return `https://x/${uri}`;
  }),
}));

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: (table: string) => ({
      select: () => {
        const filters: [string, unknown][] = [];
        const run = () => ({ data: mockDb[table].filter((r) => filters.every(([k, v]) => r[k] === v)), error: null });
        const query = {
          eq: (k: string, v: unknown) => (filters.push([k, v]), query),
          limit: async () => run(),
          then: (resolve: (v: unknown) => void) => resolve(run()),
        };
        return query;
      },
      insert: (row: Row) => {
        const saved: Row = { id: mockDb[table].length + 1, ...row };
        mockDb[table].push(saved);
        const lost = mockLoseReplyFrom === table;
        if (lost) mockLoseReplyFrom = null;
        const reply = lost ? { data: null, error: { message: "network" } } : { data: saved, error: null };
        return { select: () => ({ single: async () => reply }), then: (resolve: (v: unknown) => void) => resolve(reply) };
      },
    }),
  },
}));

const walk: AdventureJournalInput = {
  type: "walk",
  userId: "u1",
  teamId: 1,
  profileId: 9,
  entryDate: "2026-12-22",
  startedAt: "2026-12-22T10:00:00.000Z",
  endedAt: "2026-12-22T11:00:00.000Z",
  steps: 1200,
  distanceMeters: 900,
  route: [],
  selectedProfiles: [{ id: 9, nickname: "Robin" }],
  photoLocalUris: ["a", "b"],
};

beforeEach(() => {
  mockDb.journal_entries = [];
  mockDb.user_achievements = [];
  mockLoseReplyFrom = null;
  mockOffline.clear();
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("saveAdventureToJournal", () => {
  it("saves the entry with its photos and points", async () => {
    await saveAdventureToJournal(walk, createAdventureSaveProgress());
    expect(mockDb.journal_entries).toHaveLength(1);
    expect(JSON.parse(mockDb.journal_entries[0].notes as string)).toMatchObject({
      type: "walk",
      steps: 1200,
      photoUrls: ["https://x/a", "https://x/b"],
    });
    expect(mockDb.user_achievements).toHaveLength(1);
  });

  it("writes nothing until every photo is up, or they choose to skip", async () => {
    mockOffline.add("b");
    const progress = createAdventureSaveProgress();
    await expect(saveAdventureToJournal(walk, progress)).rejects.toMatchObject({ name: "PhotosNotUploadedError", count: 1 });
    expect(mockDb.journal_entries).toHaveLength(0);
    await saveAdventureToJournal(walk, progress, { skipFailedPhotos: true });
    expect(mockDb.journal_entries[0].photo_url).toBe("https://x/a");
  });

  it.each(["journal_entries", "user_achievements"])("never saves twice when the reply is lost from %s", async (table) => {
    mockLoseReplyFrom = table;
    const progress = createAdventureSaveProgress();
    await expect(saveAdventureToJournal(walk, progress)).rejects.toThrow("network");
    await saveAdventureToJournal(walk, progress);
    expect(mockDb.journal_entries).toHaveLength(1);
    expect(mockDb.user_achievements).toHaveLength(1);
  });
});
