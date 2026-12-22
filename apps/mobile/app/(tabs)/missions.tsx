import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, type FlatList } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { setStatusBarStyle } from "expo-status-bar";
import { MissionBoardView } from "@/components/missions/MissionBoardView";
import type { MissionPosterData } from "@/components/missions/MissionPosters";
import { FK } from "@/constants/fieldKit";
import { useNavigationReturn } from "@/contexts/NavigationReturnContext";
import { usePlayer } from "@/contexts/PlayerContext";
import { useCountdownToUtcDate } from "@/hooks/useCountdownToUtcDate";
import { useLatestMissions, type MissionActivityCard } from "@/hooks/useLatestMissions";
import { useNextMissionReleaseDate } from "@/hooks/useNextMissionReleaseDate";
import { useRefreshWhenTutorialEnds } from "@/hooks/useRefreshWhenTutorialEnds";
import { useTutorialActive } from "@/hooks/useTutorialActive";
import { getCategories } from "@/services/categoriesService";
import { parseMissionLength } from "@/utils/missionBoard";

/** Every released mission stays playable, so load them all (a couple are added each week). */
const MISSION_LIMIT = 300;

function placeFor(mission: MissionActivityCard, outdoorCategoryId: number | null): string | null {
  if (mission.missionType === "indoor") return "Indoors";
  if (mission.missionType === "outdoor") return "Outdoors";
  if (mission.missionType) return null;
  return outdoorCategoryId != null && mission.categories.includes(outdoorCategoryId) ? "Outdoors" : null;
}

/** Pick a mission by the time you have. Everything released stays playable. */
export default function MissionsScreen() {
  const { pushWithReturn } = useNavigationReturn();
  const { profiles, loading: profilesLoading } = usePlayer();
  const allProfileIds = useMemo(() => profiles.map((p) => p.id), [profiles]);
  const { missions, completedByAnyProfileActivityIds, loading, error, refetch } = useLatestMissions(null, {
    limit: MISSION_LIMIT,
    allProfileIds,
    // Without profiles we can't tell what's done, and finished missions would flash up as to do.
    enabled: !profilesLoading,
  });
  const { nextReleaseDate, refetch: refetchNextRelease } = useNextMissionReleaseDate();
  const refresh = useCallback(async () => {
    await Promise.all([refetch(), refetchNextRelease()]);
  }, [refetch, refetchNextRelease]);
  const { label: countdownLabel } = useCountdownToUtcDate(nextReleaseDate, { onComplete: refresh });
  const isTutorialActive = useTutorialActive();
  const listRef = useRef<FlatList>(null);

  const [loadedOnce, setLoadedOnce] = useState(false);
  useEffect(() => {
    if (!loading) setLoadedOnce(true);
  }, [loading]);

  const [outdoorCategoryId, setOutdoorCategoryId] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    void getCategories().then((categories) => {
      if (!cancelled) setOutdoorCategoryId(categories.find((c) => c.name?.toLowerCase() === "outdoor")?.id ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle("dark");
      if (!isTutorialActive) void refresh();
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
    }, [isTutorialActive, refresh])
  );
  useRefreshWhenTutorialEnds(refresh);

  const posters = useMemo<MissionPosterData[]>(() => {
    const latestRelease = missions[0]?.releaseDate ?? null;
    return missions.map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      image: m.image,
      length: parseMissionLength(m.estimatedDuration),
      place: placeFor(m, outdoorCategoryId),
      isNew: latestRelease != null && m.releaseDate === latestRelease,
    }));
  }, [missions, outdoorCategoryId]);

  return (
    <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
      <MissionBoardView
        missions={posters}
        completedIds={completedByAnyProfileActivityIds}
        loading={!loadedOnce}
        // Missions we already have beat an error screen when a refresh fails.
        error={posters.length === 0 ? error : null}
        countdownLabel={countdownLabel}
        onOpen={(id) => pushWithReturn({ pathname: "/(tabs)/activity/mission", params: { id } })}
        onRefresh={refresh}
        listRef={listRef}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: FK.moss },
});
