/**
 * The "Welcome to Huntly World" tour video.
 *
 * Which file plays is data: the active `intro` row in `app_videos` (see the
 * 20261220120000_app_videos migration). With no active row the tour simply
 * doesn't exist yet: no autoplay, no Settings row. Dev builds fall back to a
 * bundled script animatic so the flow can be tried before the real cut exists.
 *
 * It plays once, by itself, for families who have just signed up; everyone can
 * replay it from Settings.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { VideoSource } from "expo-video";
import { INTRO_VIDEO_PLACEHOLDER } from "@/constants/introVideoPlaceholder";
import { supabase } from "@/services/supabase";

export type IntroVideo = {
  source: VideoSource;
  posterUrl: string | null;
  /** True for the bundled dev-only animatic. */
  isPlaceholder: boolean;
};

const SLUG = "intro";
const FIRST_RUN_KEY = "huntly.introVideo.firstRun.v1";
/** A family that hasn't reached the Clubhouse within this long doesn't get the autoplay. */
export const FIRST_RUN_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

type FirstRunState = { userId: string; queuedAt: string };

export async function fetchIntroVideo(): Promise<IntroVideo | null> {
  try {
    const { data, error } = await supabase
      .from("app_videos")
      .select("video_url, poster_url")
      .eq("slug", SLUG)
      .eq("is_active", true)
      .maybeSingle();
    const row = data as { video_url: string | null; poster_url: string | null } | null;
    if (!error && row?.video_url) {
      return { source: { uri: row.video_url }, posterUrl: row.poster_url ?? null, isPlaceholder: false };
    }
  } catch {
    // Offline, or the table isn't there yet: fall through.
  }
  return INTRO_VIDEO_PLACEHOLDER != null
    ? { source: INTRO_VIDEO_PLACEHOLDER, posterUrl: null, isPlaceholder: true }
    : null;
}

/** Called when sign-up finishes: this family should see the tour on their first Clubhouse visit. */
export async function queueFirstRunIntro(userId: string, now = new Date()): Promise<void> {
  const state: FirstRunState = { userId, queuedAt: now.toISOString() };
  try {
    await AsyncStorage.setItem(FIRST_RUN_KEY, JSON.stringify(state));
  } catch {
    // Non-critical: they can still find it in Settings.
  }
}

export function isFirstRunPending(raw: string | null, userId: string, now = new Date()): boolean {
  if (!raw) return false;
  try {
    const state = JSON.parse(raw) as Partial<FirstRunState>;
    if (state.userId !== userId || !state.queuedAt) return false;
    const age = now.getTime() - new Date(state.queuedAt).getTime();
    return Number.isFinite(age) && age >= 0 && age < FIRST_RUN_WINDOW_MS;
  } catch {
    return false;
  }
}

export async function getFirstRunIntroPending(userId: string, now = new Date()): Promise<boolean> {
  try {
    return isFirstRunPending(await AsyncStorage.getItem(FIRST_RUN_KEY), userId, now);
  } catch {
    return false;
  }
}

export async function clearFirstRunIntro(): Promise<void> {
  try {
    await AsyncStorage.removeItem(FIRST_RUN_KEY);
  } catch {
    // Non-critical.
  }
}
