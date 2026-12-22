import { useCallback, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useUser } from "@/contexts/UserContext";
import {
  type AdventureJournalInput,
  createAdventureSaveProgress,
  saveAdventureToJournal,
} from "@/services/adventureJournalService";
import { getUserData } from "@/services/profileService";
import { PhotosNotUploadedError } from "@/utils/photosNotUploadedError";

export interface SaveProblem {
  kind: "photos" | "save";
  message: string;
}

type AdventureDetails = Omit<AdventureJournalInput, "userId" | "teamId">;

/** Saves a finished walk or cycle, and holds on to what's done so "Try again" only does the rest. */
export function useSaveAdventure() {
  const { user } = useAuth();
  const { teamId } = useUser();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<SaveProblem | null>(null);
  const savingRef = useRef(false);
  const progressRef = useRef({ startedAt: "", progress: createAdventureSaveProgress() });

  /** Resolves to true once everything is saved. Otherwise `problem` says what to tell the family. */
  const save = useCallback(
    async (details: AdventureDetails, options?: { skipFailedPhotos?: boolean }): Promise<boolean> => {
      if (savingRef.current) return false;
      savingRef.current = true;
      setSaving(true);
      setProblem(null);
      // The screen can outlive one adventure, so never carry progress over to the next.
      if (progressRef.current.startedAt !== details.startedAt) {
        progressRef.current = { startedAt: details.startedAt, progress: createAdventureSaveProgress() };
      }
      try {
        if (!user?.id) throw new Error("Not signed in");
        const team = teamId ?? (await getUserData(user.id))?.team;
        if (team == null) throw new Error("No team");
        await saveAdventureToJournal({ ...details, userId: user.id, teamId: team }, progressRef.current.progress, options);
        return true;
      } catch (e) {
        console.warn(`Couldn't save the ${details.type}`, e);
        if (e instanceof PhotosNotUploadedError) {
          setProblem({
            kind: "photos",
            message: `${e.count === 1 ? "1 photo" : `${e.count} photos`} didn't upload. Check your signal and try again.`,
          });
        } else {
          setProblem({
            kind: "save",
            message: `Your ${details.type} isn't in your journal yet. Check your signal and try again.`,
          });
        }
        return false;
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [user?.id, teamId]
  );

  return { save, saving, problem };
}
