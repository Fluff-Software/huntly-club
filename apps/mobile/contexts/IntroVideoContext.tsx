import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { IntroVideoPlayer, type IntroVideoAction } from "@/components/IntroVideoPlayer";
import {
  clearFirstRunIntro,
  fetchIntroVideo,
  getFirstRunIntroPending,
  queueFirstRunIntro,
  type IntroVideo,
} from "@/services/introVideoService";

type OpenOptions = { primaryAction?: IntroVideoAction };

type IntroVideoContextValue = {
  /** The tour exists (an active video, or the dev placeholder). Gates the Settings row. */
  available: boolean;
  /** Replay from anywhere, e.g. Settings. */
  open: (options?: OpenOptions) => Promise<void>;
  /**
   * The Clubhouse calls this once it has settled. Plays the tour if this family
   * has just signed up; otherwise does nothing.
   */
  playFirstRunIfPending: (options?: OpenOptions) => Promise<void>;
  /** Sign-up has just finished: play the tour on this family's first Clubhouse visit. */
  queueFirstRun: () => Promise<void>;
  /**
   * True while the tour is showing or may be about to (first run not settled),
   * so nothing else (e.g. the notifications prompt) pops up over it.
   */
  blocking: boolean;
  refresh: () => Promise<void>;
};

const IntroVideoContext = createContext<IntroVideoContextValue | null>(null);

type Showing = { video: IntroVideo; firstRun: boolean; primaryAction?: IntroVideoAction };

export function IntroVideoProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [video, setVideo] = useState<IntroVideo | null>(null);
  /** null while reading storage for this user. */
  const [firstRunPending, setFirstRunPending] = useState<boolean | null>(null);
  const [showing, setShowing] = useState<Showing | null>(null);
  const startingRef = useRef(false);

  const refresh = useCallback(async () => {
    const next = await fetchIntroVideo();
    setVideo(next);
  }, []);

  useEffect(() => {
    if (!userId) {
      setFirstRunPending(null);
      setVideo(null);
      return;
    }
    let cancelled = false;
    setFirstRunPending(null);
    void getFirstRunIntroPending(userId).then((pending) => {
      // A queueFirstRun() that landed while this read was in flight wins.
      if (!cancelled) setFirstRunPending((prev) => (prev === true ? true : pending));
    });
    void fetchIntroVideo().then((next) => {
      if (!cancelled) setVideo(next);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const close = useCallback(() => setShowing(null), []);

  const wrapAction = useCallback(
    (action?: IntroVideoAction): IntroVideoAction | undefined =>
      action
        ? {
            label: action.label,
            onPress: () => {
              setShowing(null);
              // Let the modal fade before navigating underneath it.
              setTimeout(action.onPress, 250);
            },
          }
        : undefined,
    []
  );

  const open = useCallback(
    async (options?: OpenOptions) => {
      const current = video ?? (await fetchIntroVideo());
      if (!current) return;
      setVideo(current);
      setShowing({ video: current, firstRun: false, primaryAction: wrapAction(options?.primaryAction) });
    },
    [video, wrapAction]
  );

  const playFirstRunIfPending = useCallback(
    async (options?: OpenOptions) => {
      if (!userId || firstRunPending !== true || startingRef.current || showing) return;
      startingRef.current = true;
      try {
        const current = video ?? (await fetchIntroVideo());
        if (current) {
          // Once only, even if the app is closed halfway: Settings has it after that.
          await clearFirstRunIntro();
          setVideo(current);
          setShowing({ video: current, firstRun: true, primaryAction: wrapAction(options?.primaryAction) });
        }
        // No video yet (or offline): stay queued for the next launch, but stop blocking now.
        setFirstRunPending(false);
      } finally {
        startingRef.current = false;
      }
    },
    [userId, firstRunPending, showing, video, wrapAction]
  );

  const queueFirstRun = useCallback(async () => {
    if (!userId) return;
    await queueFirstRunIntro(userId);
    setFirstRunPending(true);
  }, [userId]);

  const value = useMemo<IntroVideoContextValue>(
    () => ({
      available: video != null,
      open,
      playFirstRunIfPending,
      queueFirstRun,
      blocking: showing != null || (userId != null && firstRunPending !== false),
      refresh,
    }),
    [video, open, playFirstRunIfPending, queueFirstRun, showing, userId, firstRunPending, refresh]
  );

  return (
    <IntroVideoContext.Provider value={value}>
      {children}
      {showing ? (
        <IntroVideoPlayer
          video={showing.video}
          firstRun={showing.firstRun}
          primaryAction={showing.primaryAction}
          onClose={close}
        />
      ) : null}
    </IntroVideoContext.Provider>
  );
}

export function useIntroVideo() {
  const ctx = useContext(IntroVideoContext);
  if (!ctx) throw new Error("useIntroVideo must be used within IntroVideoProvider");
  return ctx;
}
