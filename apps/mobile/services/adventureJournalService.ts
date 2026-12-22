import { PhotosNotUploadedError } from "@/utils/photosNotUploadedError";
import { supabase } from "./supabase";
import {
  type CycleJournalMeta,
  JOURNAL_XP_PER_ENTRY,
  uploadJournalPhoto,
  type WalkJournalMeta,
} from "./journalService";

export interface AdventureJournalInput {
  type: "walk" | "cycle";
  userId: string;
  teamId: number;
  profileId: number;
  /** 'YYYY-MM-DD' */
  entryDate: string;
  startedAt: string;
  endedAt: string;
  /** Walks only. */
  steps: number | null;
  distanceMeters: number;
  route: { latitude: number; longitude: number }[];
  selectedProfiles: { id: number; nickname: string }[];
  photoLocalUris: string[];
}

/**
 * What has already been saved for one adventure. Keep the same object between attempts
 * so that trying again carries on from where it stopped.
 */
export interface AdventureSaveProgress {
  photoUrlByUri: Map<string, string>;
  entryId: number | null;
  /** We asked for the entry to be saved but may never have heard back. */
  entryAttempted: boolean;
  pointsAttempted: boolean;
  pointsAwarded: boolean;
}

export function createAdventureSaveProgress(): AdventureSaveProgress {
  return {
    photoUrlByUri: new Map(),
    entryId: null,
    entryAttempted: false,
    pointsAttempted: false,
    pointsAwarded: false,
  };
}

const LABEL = {
  walk: { title: "Walk", message: "logged a walk" },
  cycle: { title: "Cycle", message: "logged a cycle" },
} as const;

/** An entry for this adventure saved by an earlier attempt whose reply never reached us. */
async function findSavedEntryId(input: AdventureJournalInput): Promise<number | null> {
  const { data, error } = await supabase
    .from("journal_entries")
    .select("id, notes")
    .eq("user_id", input.userId)
    .eq("activity_tag", LABEL[input.type].title)
    .eq("entry_date", input.entryDate);
  if (error) throw new Error(error.message);
  const match = ((data ?? []) as { id: number; notes: string | null }[]).find((row) => {
    try {
      return (JSON.parse(row.notes ?? "") as { startedAt?: string }).startedAt === input.startedAt;
    } catch {
      return false;
    }
  });
  return match?.id ?? null;
}

async function insertEntry(input: AdventureJournalInput, photoUrls: string[]): Promise<number> {
  const shared = {
    startedAt: input.startedAt,
    endedAt: input.endedAt,
    distanceMeters: input.distanceMeters,
    route: input.route,
    selectedProfiles: input.selectedProfiles,
    photoUrls,
  };
  const meta: WalkJournalMeta | CycleJournalMeta =
    input.type === "walk" ? { type: "walk", steps: input.steps, ...shared } : { type: "cycle", ...shared };
  const { data, error } = await supabase
    .from("journal_entries")
    .insert({
      user_id: input.userId,
      profile_id: input.profileId,
      title: LABEL[input.type].title,
      notes: JSON.stringify(meta),
      photo_url: photoUrls[0] ?? null,
      activity_tag: LABEL[input.type].title,
      entry_date: input.entryDate,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return (data as { id: number }).id;
}

async function pointsAlreadyAwarded(input: AdventureJournalInput, entryId: number): Promise<boolean> {
  const { data, error } = await supabase
    .from("user_achievements")
    .select("id")
    .eq("profile_id", input.profileId)
    .eq("source", "journal")
    .eq("source_id", entryId)
    .limit(1);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/**
 * Saves a finished walk or cycle to the journal: photos first, then the entry, then points.
 * Throws if anything didn't save. Calling it again with the same `progress` only does
 * what's left, so a family never ends up with the same walk twice.
 */
export async function saveAdventureToJournal(
  input: AdventureJournalInput,
  progress: AdventureSaveProgress,
  { skipFailedPhotos = false }: { skipFailedPhotos?: boolean } = {}
): Promise<void> {
  if (progress.entryId == null && !skipFailedPhotos) {
    let failed = 0;
    for (const uri of input.photoLocalUris) {
      if (progress.photoUrlByUri.has(uri)) continue;
      try {
        progress.photoUrlByUri.set(uri, await uploadJournalPhoto(uri, input.userId));
      } catch (e) {
        console.warn(`Couldn't upload a ${input.type} photo`, e);
        failed += 1;
      }
    }
    if (failed > 0) throw new PhotosNotUploadedError(failed);
  }

  if (progress.entryId == null && progress.entryAttempted) {
    progress.entryId = await findSavedEntryId(input);
  }
  if (progress.entryId == null) {
    const photoUrls = input.photoLocalUris.flatMap((uri) => progress.photoUrlByUri.get(uri) ?? []);
    progress.entryAttempted = true;
    progress.entryId = await insertEntry(input, photoUrls);
  }

  if (!progress.pointsAwarded) {
    if (!progress.pointsAttempted || !(await pointsAlreadyAwarded(input, progress.entryId))) {
      progress.pointsAttempted = true;
      const { error } = await supabase.from("user_achievements").insert({
        profile_id: input.profileId,
        team_id: input.teamId,
        source: "journal",
        source_id: progress.entryId,
        message: LABEL[input.type].message,
        xp: JOURNAL_XP_PER_ENTRY,
      });
      if (error) throw new Error(error.message);
    }
    progress.pointsAwarded = true;
  }
}
