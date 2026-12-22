import type { Badge } from "./badgeService";
import { compressImageAsync } from "@/utils/imageCompression";
import { PhotosNotUploadedError } from "@/utils/photosNotUploadedError";
import {
  completeProgressRows,
  ensureProgressRows,
  getMissionAchievementProgressIds,
  getSavedActivityPhotoUrls,
  insertUserAchievementsForMission,
  insertUserActivityPhotos,
  updateProgressDebrief,
} from "./activityProgressService";
import { completeActivity } from "./activityService";
import { uploadUserActivityPhoto } from "./storageService";

export interface DebriefEntry {
  profileId: number;
  photoUris: string[];
  answer1: string;
  answer2: string;
}

export interface UnlockedBadge {
  badge_id: number;
  badge_name: string;
  profile_id: number;
}

/**
 * What has already been sent for one debrief. Plain data, so it can be kept on the phone
 * with the draft: sending again, even after a restart, carries on from where it stopped.
 */
export interface DebriefProgress {
  /** Uploaded photo URLs, keyed by explorer and local URI. */
  photoUrls: Record<string, string>;
  /** Explorers completing this mission for the first time. */
  firstTimers: number[];
  /** First-timers whose XP and badges are done. */
  rewarded: number[];
  unlockedBadges: UnlockedBadge[];
  /** We asked for the photos to be saved but may never have heard back. */
  photoRowsAttempted: boolean;
}

export function createDebriefProgress(): DebriefProgress {
  return { photoUrls: {}, firstTimers: [], rewarded: [], unlockedBadges: [], photoRowsAttempted: false };
}

export interface SendDebriefInput {
  activity: { id: number; xp: number | null };
  teamId: number | null;
  entries: DebriefEntry[];
}

export interface SendDebriefOptions {
  /** Send what uploaded and leave the rest behind. */
  skipFailedPhotos?: boolean;
  /** Called whenever there's something new worth remembering. */
  onProgress?: (progress: DebriefProgress) => void;
  onUploading?: (current: number, total: number) => void;
}

const photoKey = (profileId: number, uri: string) => `${profileId}|${uri}`;

/** True when every explorer has at least one photo on the server, so the rest can be skipped. */
export function canSkipFailedPhotos(entries: DebriefEntry[], progress: DebriefProgress): boolean {
  return entries.every((entry) => entry.photoUris.some((uri) => progress.photoUrls[photoKey(entry.profileId, uri)]));
}

async function uploadPhoto(activityId: number, profileId: number, uri: string, index: number): Promise<string> {
  // Falls back to the original photo if it can't be compressed.
  const compressed = await compressImageAsync(uri);
  const name = `mission_${activityId}_${profileId}_${Date.now()}_${index}.jpg`;
  const result = await uploadUserActivityPhoto(
    { uri: compressed.uri || uri, type: "image/jpeg", name },
    name,
    String(profileId)
  );
  if (!result.success || !result.url) throw new Error(result.error ?? "Upload failed");
  return result.url;
}

/**
 * Sends a finished mission: photos first, because they're what poor signal breaks, then
 * completion, points and badges, then the photo records. Throws if anything didn't save.
 * Calling it again with the same `progress` only does what's left. The one gap is
 * `completeActivity`: if its reply is lost after the server adds an explorer's XP, trying
 * again adds that XP a second time. Closing that needs a single server-side function.
 */
export async function sendMissionDebrief(
  { activity, teamId, entries }: SendDebriefInput,
  progress: DebriefProgress,
  { skipFailedPhotos = false, onProgress, onUploading }: SendDebriefOptions = {}
): Promise<{ firstTimers: number[]; unlockedBadges: UnlockedBadge[] }> {
  const remember = () => onProgress?.(progress);
  const profileIds = entries.map((entry) => entry.profileId);

  if (!skipFailedPhotos) {
    const waiting = entries.flatMap((entry) =>
      entry.photoUris
        .filter((uri) => !progress.photoUrls[photoKey(entry.profileId, uri)])
        .map((uri) => ({ profileId: entry.profileId, uri }))
    );
    let failed = 0;
    for (const [index, { profileId, uri }] of waiting.entries()) {
      onUploading?.(index + 1, waiting.length);
      try {
        progress.photoUrls[photoKey(profileId, uri)] = await uploadPhoto(activity.id, profileId, uri, index);
        remember();
      } catch (e) {
        console.warn("Couldn't upload a mission photo", e);
        failed += 1;
      }
    }
    if (failed > 0) throw new PhotosNotUploadedError(failed);
  }

  const { progressIdByProfile, inserted, existingIncomplete } = await ensureProgressRows(profileIds, activity.id);
  // Once a row is marked complete it no longer looks like a first time, so remember who was.
  progress.firstTimers = [
    ...new Set([...progress.firstTimers, ...[...inserted, ...existingIncomplete].map((row) => row.profile_id)]),
  ];
  remember();
  const firstTimers = progress.firstTimers.filter((id) => profileIds.includes(id));

  for (const entry of entries) {
    await updateProgressDebrief(
      [progressIdByProfile[entry.profileId]],
      entry.answer1.trim() || null,
      entry.answer2.trim() || null
    );
  }

  if (firstTimers.length > 0 && teamId != null) {
    const awarded = await getMissionAchievementProgressIds(firstTimers.map((id) => progressIdByProfile[id]));
    await insertUserAchievementsForMission(
      firstTimers
        .filter((id) => !awarded.has(progressIdByProfile[id]))
        .map((id) => ({
          profile_id: id,
          team_id: teamId,
          source_id: progressIdByProfile[id],
          xp: activity.xp ?? 0,
        }))
    );
  }

  await completeProgressRows(profileIds.map((id) => progressIdByProfile[id]));

  for (const profileId of firstTimers) {
    if (progress.rewarded.includes(profileId)) continue;
    const { newBadges } = await completeActivity(activity.id, profileId);
    progress.rewarded.push(profileId);
    progress.unlockedBadges.push(
      ...((newBadges ?? []) as Badge[]).map((badge) => ({
        badge_id: badge.id,
        badge_name: badge.name,
        profile_id: profileId,
      }))
    );
    remember();
  }

  const photoRows = entries.flatMap((entry) =>
    entry.photoUris.flatMap((uri) => {
      const url = progress.photoUrls[photoKey(entry.profileId, uri)];
      return url
        ? [
            {
              profile_id: entry.profileId,
              user_activity_id: progressIdByProfile[entry.profileId],
              activity_id: activity.id,
              photo_url: url,
            },
          ]
        : [];
    })
  );
  const alreadySaved = progress.photoRowsAttempted
    ? await getSavedActivityPhotoUrls(photoRows.map((row) => row.photo_url))
    : new Set<string>();
  progress.photoRowsAttempted = true;
  remember();
  await insertUserActivityPhotos(photoRows.filter((row) => !alreadySaved.has(row.photo_url)));

  return {
    firstTimers,
    unlockedBadges: progress.unlockedBadges.filter((badge) => profileIds.includes(badge.profile_id)),
  };
}
