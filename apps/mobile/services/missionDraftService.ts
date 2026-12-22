import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import type { DebriefProgress } from "./missionDebriefService";

/** A mission debrief that hasn't been sent yet, kept on this phone. */
export interface MissionDraft {
  selectedIds: number[];
  photos: Record<number, string[]>;
  answers: Record<number, { answer1: string; answer2: string }>;
  progress: DebriefProgress;
}

// Per family, so signing in as someone else on this phone never shows another family's photos.
const keyFor = (userId: string, activityId: number) => `huntly.missionDraft.v1.${userId}.${activityId}`;

const photoExists = async (uri: string): Promise<boolean> => {
  try {
    return (await FileSystem.getInfoAsync(uri)).exists;
  } catch {
    return false;
  }
};

/** The saved draft, minus any photos the phone has since cleared away. */
export async function loadMissionDraft(userId: string, activityId: number): Promise<MissionDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId, activityId));
    if (!raw) return null;
    const draft = JSON.parse(raw) as MissionDraft;
    const photos: Record<number, string[]> = {};
    for (const [explorerId, uris] of Object.entries(draft.photos)) {
      const kept = await Promise.all(uris.map(photoExists));
      photos[Number(explorerId)] = uris.filter((_, i) => kept[i]);
    }
    return { ...draft, photos };
  } catch (e) {
    console.warn("Couldn't read the mission draft", e);
    return null;
  }
}

export async function saveMissionDraft(userId: string, activityId: number, draft: MissionDraft): Promise<void> {
  try {
    await AsyncStorage.setItem(keyFor(userId, activityId), JSON.stringify(draft));
  } catch (e) {
    console.warn("Couldn't keep the mission draft", e);
  }
}

export async function clearMissionDraft(userId: string, activityId: number): Promise<void> {
  try {
    await AsyncStorage.removeItem(keyFor(userId, activityId));
  } catch (e) {
    console.warn("Couldn't clear the mission draft", e);
  }
}
