import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { usePlayer } from "@/contexts/PlayerContext";
import { useUser } from "@/contexts/UserContext";
import {
  canSkipFailedPhotos,
  createDebriefProgress,
  type DebriefEntry,
  type DebriefProgress,
  sendMissionDebrief,
} from "@/services/missionDebriefService";
import { clearMissionDraft, loadMissionDraft, saveMissionDraft } from "@/services/missionDraftService";
import { getUserData } from "@/services/profileService";
import { PhotosNotUploadedError } from "@/utils/photosNotUploadedError";

const NO_ANSWERS = { answer1: "", answer2: "" };
const NO_PHOTOS: string[] = [];

export interface SendProblem {
  message: string;
  /** Everyone has at least one photo safely sent, so the rest can be left out. */
  canSkipPhotos: boolean;
}

/**
 * Who did the mission, their photos and answers, and sending it all. Everything is kept on
 * the phone until it's sent, so a family with no signal can finish off later.
 */
export function useMissionDebrief(activityId: number | null) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { profiles, refreshProfiles } = usePlayer();
  const { teamId } = useUser();

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [photos, setPhotos] = useState<Record<number, string[]>>({});
  const [answers, setAnswers] = useState<Record<number, typeof NO_ANSWERS>>({});
  const [draftReady, setDraftReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState<{ current: number; total: number } | null>(null);
  const [problem, setProblem] = useState<SendProblem | null>(null);
  const progressRef = useRef<DebriefProgress>(createDebriefProgress());
  const sendingRef = useRef(false);
  const sentRef = useRef(false);
  const [visit, setVisit] = useState(0);

  useEffect(() => {
    if (activityId == null || !userId) return;
    let cancelled = false;
    setDraftReady(false);
    void loadMissionDraft(userId, activityId).then((draft) => {
      if (cancelled) return;
      sentRef.current = false;
      progressRef.current = draft?.progress ?? createDebriefProgress();
      setSelectedIds(draft?.selectedIds ?? []);
      setPhotos(draft?.photos ?? {});
      setAnswers(draft?.answers ?? {});
      setProblem(null);
      setDraftReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, activityId, visit]);

  // This screen can stay open behind the reward. Playing again starts a new debrief.
  useFocusEffect(
    useCallback(() => {
      if (sentRef.current) setVisit((n) => n + 1);
    }, [])
  );

  // With only one explorer there's nothing to choose.
  const onlyExplorerId = profiles.length === 1 ? profiles[0].id : null;
  useEffect(() => {
    if (draftReady && onlyExplorerId != null) setSelectedIds((prev) => (prev.length > 0 ? prev : [onlyExplorerId]));
  }, [draftReady, onlyExplorerId]);

  const keepDraft = useCallback(async () => {
    if (activityId == null || !userId || !draftReady || sentRef.current) return;
    await saveMissionDraft(userId, activityId, { selectedIds, photos, answers, progress: progressRef.current });
  }, [userId, activityId, draftReady, selectedIds, photos, answers]);

  useEffect(() => {
    // Typing changes this on every letter, so wait for a pause.
    const timer = setTimeout(() => void keepDraft(), 400);
    return () => clearTimeout(timer);
  }, [keepDraft]);

  // Leaving within that pause still counts.
  const keepDraftRef = useRef(keepDraft);
  keepDraftRef.current = keepDraft;
  useEffect(() => () => void keepDraftRef.current(), []);

  const toggleExplorer = useCallback((id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const addPhotos = useCallback((id: number, uris: string[]) => {
    setPhotos((prev) => {
      const current = prev[id] ?? [];
      return { ...prev, [id]: [...current, ...uris.filter((uri) => !current.includes(uri))] };
    });
  }, []);

  const removePhoto = useCallback((id: number, uri: string) => {
    setPhotos((prev) => ({ ...prev, [id]: (prev[id] ?? []).filter((x) => x !== uri) }));
  }, []);

  const setAnswer = useCallback((id: number, field: keyof typeof NO_ANSWERS, value: string) => {
    setAnswers((prev) => ({ ...prev, [id]: { ...(prev[id] ?? NO_ANSWERS), [field]: value } }));
  }, []);

  const entries = useMemo<DebriefEntry[]>(
    () =>
      profiles
        .filter((p) => selectedIds.includes(p.id))
        .map((p) => ({ profileId: p.id, photoUris: photos[p.id] ?? NO_PHOTOS, ...(answers[p.id] ?? NO_ANSWERS) })),
    [profiles, selectedIds, photos, answers]
  );
  // The message was about what they last tried to send.
  useEffect(() => setProblem(null), [entries]);

  const missingPhotoIds = entries.filter((entry) => entry.photoUris.length === 0).map((entry) => entry.profileId);
  const canSend = entries.length > 0 && missingPhotoIds.length === 0;

  /** Resolves to what was earned, or null if it didn't all send (`problem` then says why). */
  const send = useCallback(
    async (activity: { id: number; xp: number | null }, options?: { skipFailedPhotos?: boolean }) => {
      if (sendingRef.current) return null;
      sendingRef.current = true;
      setSending(true);
      setProblem(null);
      try {
        if (!userId) throw new Error("Not signed in");
        const team = teamId ?? (await getUserData(userId))?.team ?? null;
        const result = await sendMissionDebrief({ activity, teamId: team, entries }, progressRef.current, {
          ...options,
          onProgress: () => void keepDraft(),
          onUploading: (current, total) => setUploading({ current, total }),
        });
        sentRef.current = true;
        await clearMissionDraft(userId, activity.id);
        // Only brings the points on screen up to date; the mission is already safely sent.
        void refreshProfiles();
        return result;
      } catch (e) {
        console.warn("Couldn't send the mission", e);
        await keepDraft();
        const missed = e instanceof PhotosNotUploadedError ? e.count : 0;
        setProblem({
          message: missed
            ? `${missed === 1 ? "1 photo" : `${missed} photos`} didn't send. Everything is safe on this phone, so you can try again or come back later.`
            : "That didn't send. Everything is safe on this phone, so you can try again or come back later.",
          canSkipPhotos: missed > 0 && canSkipFailedPhotos(entries, progressRef.current),
        });
        return null;
      } finally {
        sendingRef.current = false;
        setUploading(null);
        setSending(false);
      }
    },
    [userId, teamId, entries, keepDraft, refreshProfiles]
  );

  return {
    profiles,
    ready: draftReady,
    selectedIds,
    photos,
    answers,
    toggleExplorer,
    addPhotos,
    removePhoto,
    setAnswer,
    canSend,
    missingPhotoIds,
    send,
    sending,
    uploading,
    problem,
  };
}
