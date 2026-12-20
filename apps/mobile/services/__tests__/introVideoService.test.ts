const mockMaybeSingle = jest.fn();
let mockPlaceholder: number | null = null;

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ eq: () => ({ maybeSingle: mockMaybeSingle }) }),
      }),
    }),
  },
}));

jest.mock("@/constants/introVideoPlaceholder", () => ({
  get INTRO_VIDEO_PLACEHOLDER() {
    return mockPlaceholder;
  },
}));

jest.mock("@react-native-async-storage/async-storage", () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => void store.set(k, v)),
      removeItem: jest.fn(async (k: string) => void store.delete(k)),
    },
  };
});

import {
  FIRST_RUN_WINDOW_MS,
  clearFirstRunIntro,
  fetchIntroVideo,
  getFirstRunIntroPending,
  isFirstRunPending,
  queueFirstRunIntro,
} from "@/services/introVideoService";

const NOW = new Date("2027-01-10T10:00:00Z");

describe("isFirstRunPending", () => {
  const queued = (userId: string, at: Date) => JSON.stringify({ userId, queuedAt: at.toISOString() });

  it("is pending for the family that just signed up", () => {
    expect(isFirstRunPending(queued("u1", NOW), "u1", NOW)).toBe(true);
  });

  it("is not pending for someone else signing in on the same phone", () => {
    expect(isFirstRunPending(queued("u1", NOW), "u2", NOW)).toBe(false);
  });

  it("lapses once the first-run window has passed", () => {
    const old = new Date(NOW.getTime() - FIRST_RUN_WINDOW_MS - 1000);
    expect(isFirstRunPending(queued("u1", old), "u1", NOW)).toBe(false);
  });

  it("ignores missing or broken state", () => {
    expect(isFirstRunPending(null, "u1", NOW)).toBe(false);
    expect(isFirstRunPending("not json", "u1", NOW)).toBe(false);
    expect(isFirstRunPending(JSON.stringify({ userId: "u1" }), "u1", NOW)).toBe(false);
  });
});

describe("first-run queue", () => {
  it("plays once: queued at sign-up, cleared when it plays", async () => {
    expect(await getFirstRunIntroPending("u1", NOW)).toBe(false);
    await queueFirstRunIntro("u1", NOW);
    expect(await getFirstRunIntroPending("u1", NOW)).toBe(true);
    await clearFirstRunIntro();
    expect(await getFirstRunIntroPending("u1", NOW)).toBe(false);
  });
});

describe("fetchIntroVideo", () => {
  beforeEach(() => {
    mockMaybeSingle.mockReset();
    mockPlaceholder = null;
  });

  it("uses the active video row", async () => {
    mockMaybeSingle.mockResolvedValue({
      data: { video_url: "https://cdn.example/intro.mp4", poster_url: "https://cdn.example/intro.jpg" },
      error: null,
    });
    expect(await fetchIntroVideo()).toEqual({
      source: { uri: "https://cdn.example/intro.mp4" },
      posterUrl: "https://cdn.example/intro.jpg",
      isPlaceholder: false,
    });
  });

  it("has no tour in a release build until a video is live", async () => {
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await fetchIntroVideo()).toBeNull();
  });

  it("falls back to the dev placeholder when there's no live video", async () => {
    mockPlaceholder = 42;
    mockMaybeSingle.mockResolvedValue({ data: null, error: { message: "relation does not exist" } });
    expect(await fetchIntroVideo()).toEqual({ source: 42, posterUrl: null, isPlaceholder: true });
  });
});
