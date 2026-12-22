import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Modal, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useNavigationReturn } from "@/contexts/NavigationReturnContext";
import { setStatusBarStyle } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, { FadeInDown } from "react-native-reanimated";
import { CampfireTile } from "@/components/CampfireTile";
import {
  AdventureHeroCard,
  ClubhouseHeader,
  GuideMessageCard,
  PlanBanner,
  type PlanBannerState,
  SecretMessageCard,
  TeamRaceCard,
  ThingsToDoCard,
  YourWeekCard,
} from "@/components/clubhouse/ClubhouseCards";
import { ClubPhotos } from "@/components/clubhouse/ClubPhotos";
import { FKButton, FKLoading } from "@/components/fieldkit";
import { getAvailableActivityTypes } from "@/constants/activityTypes";
import { SecretMessage } from "@/components/onboarding/SecretMessage";
import { FK, TYPE } from "@/constants/fieldKit";
import { GUIDES } from "@/constants/guides";
import { useAuth } from "@/contexts/AuthContext";
import { useHomeBootstrap } from "@/contexts/HomeBootstrapContext";
import { usePlayer } from "@/contexts/PlayerContext";
import { useProfileDashboard } from "@/contexts/ProfileDashboardContext";
import { useUser } from "@/contexts/UserContext";
import { useAdventurePlan } from "@/hooks/useAdventurePlan";
import { useClubhouseStats } from "@/hooks/useClubhouseStats";
import { useTeamGuide } from "@/hooks/useTeamGuide";
import { useTeamRace } from "@/hooks/useTeamRace";
import { useExploreRegionSupport } from "@/hooks/useExploreRegionSupport";
import { useLatestMissions, type MissionActivityCard } from "@/hooks/useLatestMissions";
import { useTutorialActive } from "@/hooks/useTutorialActive";
import {
  type AdventurePlan,
  friendlyWhen,
  isFirstSlotMissed,
  markReschedulePrompted,
  nextWeekdayAt,
  weeklyLabel,
} from "@/services/adventurePlanService";
import { shortDuration } from "@/services/firstMissionService";
import { getLocationPermissionStatus } from "@/services/locationService";
import { getSecretMessagePending, setSecretMessagePending } from "@/services/secretMessageService";
import { supabase } from "@/services/supabase";
import { familyHeading } from "@/utils/familyNames";

const MISSIONS_PER_WEEK = 2;

const TODO_BLURBS: Record<string, string> = {
  walk: "Map your route",
  cycle: "See how far you go",
  hunt: "Follow the clues",
};

type NextMission = { id: number; title: string; image: string | null; xp: number | null; completed: boolean };

function imageUrl(card: MissionActivityCard): string | null {
  const img = card.image as { uri?: string } | number;
  return typeof img === "object" && img?.uri ? img.uri : null;
}

/** Oldest uncompleted mission among the latest releases; falls back to the newest once everything is done. */
function pickNextMission(missions: MissionActivityCard[], completed: Set<string>): NextMission | null {
  if (missions.length === 0) return null;
  for (let i = missions.length - 1; i >= 0; i -= 1) {
    const card = missions[i];
    if (!completed.has(card.id)) {
      return { id: parseInt(card.id, 10), title: card.title, image: imageUrl(card), xp: card.xp, completed: false };
    }
  }
  const newest = missions[0];
  return { id: parseInt(newest.id, 10), title: newest.title, image: imageUrl(newest), xp: newest.xp, completed: true };
}

/** Upcoming slot for the plan banner: the booked first slot, else the next weekly one. */
function upcomingSlot(plan: AdventurePlan | null, now = new Date()): Date | null {
  if (!plan) return null;
  if (plan.firstAt && plan.choice !== "skipped") {
    const first = new Date(plan.firstAt);
    if (first.getTime() > now.getTime() - 3 * 60 * 60 * 1000) return first;
  }
  if (plan.weeklyDays.length && plan.weeklyTime) {
    const candidates = plan.weeklyDays.map((d) => nextWeekdayAt(now, d, plan.weeklyTime!));
    return candidates.sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
  }
  return null;
}

function isAdventureTime(slot: Date | null, now = new Date()): boolean {
  if (!slot) return false;
  const diff = now.getTime() - slot.getTime();
  return diff > -45 * 60 * 1000 && diff < 3 * 60 * 60 * 1000;
}

export default function ClubhouseScreen() {
  const { pushWithReturn } = useNavigationReturn();
  const { clubhouseActivityReady, requireClubhouseActivityReady, markClubhouseActivityReady } = useHomeBootstrap();
  const { profiles, loading: profilesLoading, refreshProfiles } = usePlayer();
  const { preload: preloadProfileDashboard } = useProfileDashboard();
  const { team, teamId, loadFailed: teamLoadFailed, refreshUserData } = useUser();
  const { user } = useAuth();
  const isTutorialActive = useTutorialActive();
  const { guide: teamGuide } = useTeamGuide();
  // Only used once `teamGuide` is known; the screen shows a neutral loader until then.
  const guide = teamGuide ?? GUIDES[0];
  const allProfileIds = useMemo(() => profiles.map((p) => p.id), [profiles]);
  const firstProfileId = profiles[0]?.id ?? null;
  const names = profiles.map((p) => p.name);
  const displayName = familyHeading(names);

  const { missions, completedByAnyProfileActivityIds, loading: missionsLoading, error: missionsError, refetch: refetchMissions } =
    useLatestMissions(firstProfileId, { allProfileIds });
  const latestMissions = useMemo(
    () =>
      missions.slice(0, MISSIONS_PER_WEEK).map((m) => ({
        id: parseInt(m.id, 10),
        title: m.title,
        image: imageUrl(m),
        completed: completedByAnyProfileActivityIds.has(m.id),
      })),
    [missions, completedByAnyProfileActivityIds]
  );
  const latestAllDone = latestMissions.length === MISSIONS_PER_WEEK && latestMissions.every((m) => m.completed);
  const next = useMemo(
    () => pickNextMission(missions, completedByAnyProfileActivityIds),
    [missions, completedByAnyProfileActivityIds]
  );
  const { stats, loading: statsLoading, loaded: statsLoaded, refetch: refetchStats } = useClubhouseStats(allProfileIds);
  const { plan, refetch: refetchPlan, setPlan } = useAdventurePlan(team?.name);
  const [locationPermission, setLocationPermission] = useState<"loading" | "granted" | "denied" | "undetermined">("loading");
  const { isSupported: exploreSupported } = useExploreRegionSupport(locationPermission);
  const [secretPending, setSecretPendingState] = useState(false);
  const [secretOpen, setSecretOpen] = useState(false);
  const [missionMeta, setMissionMeta] = useState<{ duration: string | null; type: string | null } | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (!profilesLoading && profiles.length > 0) preloadProfileDashboard();
  }, [profilesLoading, profiles.length, preloadProfileDashboard]);

  useEffect(() => {
    void getLocationPermissionStatus().then(setLocationPermission);
    void getSecretMessagePending().then(setSecretPendingState);
  }, []);

  // Duration / indoors chips for the hero card. (The mission's narrator can differ from
  // the family's guide, so it isn't shown here.)
  useEffect(() => {
    if (!next) return;
    let cancelled = false;
    supabase
      .from("activities")
      .select("estimated_duration, mission_type")
      .eq("id", next.id)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled || !data) return;
        const row = data as { estimated_duration: string | null; mission_type: string | null };
        setMissionMeta({ duration: row.estimated_duration, type: row.mission_type });
      });
    return () => {
      cancelled = true;
    };
  }, [next?.id]);

  const { race, load: loadRaceData } = useTeamRace(team?.name, teamId, allProfileIds);
  const loadRace = useCallback(async () => {
    if (!user?.id) return;
    await loadRaceData();
  }, [user?.id, loadRaceData]);

  /** Opened without signal: there's a guide to show, but no missions yet. */
  const cantReach = missionsError != null && missions.length === 0;
  const isNewFamily = statsLoaded && stats.missionsTotal === 0;

  const tryAgain = () => {
    void refreshProfiles();
    void refreshUserData();
    void refetchMissions();
    void refetchStats();
    void refetchPlan();
    void loadRace();
  };

  /** The team has never loaded on this phone, so there's nothing to show but a way to try again. */
  const unreachable = !teamGuide && teamLoadFailed;
  const ready = unreachable || (!missionsLoading && !statsLoading && teamGuide != null);

  useLayoutEffect(() => {
    requireClubhouseActivityReady();
  }, [requireClubhouseActivityReady]);

  useEffect(() => {
    if (ready) markClubhouseActivityReady();
  }, [ready, markClubhouseActivityReady]);

  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle("dark");
      if (!isTutorialActive) {
        void refetchMissions();
        void refetchStats();
        void refetchPlan();
      }
      void loadRace();
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [isTutorialActive, refetchMissions, refetchStats, refetchPlan, loadRace])
  );

  const now = new Date();
  const slot = upcomingSlot(plan, now);
  const adventureTime = isAdventureTime(slot, now);
  const missed = isFirstSlotMissed(plan, stats.lastMissionAt, now);

  const planState: PlanBannerState = missed
    ? { kind: "missed", headline: "We missed our adventure slot" }
    : slot
      ? {
          kind: "booked",
          headline: `${guide.teamName} head out ${friendlyWhen(slot, now)}`,
          sub:
            plan?.weeklyDays.length && plan.weeklyTime
              ? `Then every ${weeklyLabel(plan.weeklyDays, plan.weeklyTime)}`
              : "We'll send one reminder on the day.",
        }
      : { kind: "none" };

  const guideLine = (() => {
    if (cantReach) return "I can't reach Huntly World just now. Shall we try again?";
    if (adventureTime) return `It's adventure time! I'm ready when you are.`;
    if (isNewFamily) return `Your first mission is ready. I picked it just for you!`;
    if (latestAllDone && exploreSupported) return `Latest missions done! Psst: cards are hiding near you.`;
    if (latestAllDone) return `Both latest missions done. You're a legend!`;
    if (exploreSupported && stats.cardsThisWeek === 0) return `Psst! A card is hiding somewhere near you today.`;
    return `A new mission is waiting. Shall we?`;
  })();

  const heroEyebrow = adventureTime
    ? "IT'S ADVENTURE TIME"
    : next?.completed
      ? "ALL CAUGHT UP"
      : isNewFamily
        ? "YOUR FIRST MISSION"
        : "NEXT MISSION";

  const chips = [
    shortDuration(missionMeta?.duration),
    missionMeta?.type === "indoor" ? "Indoors" : missionMeta?.type === "outdoor" ? "Outdoors" : null,
  ].filter(Boolean) as string[];

  // Extras for the "Things to do" row. Missions and Explore have their own tabs.
  const todoItems = getAvailableActivityTypes(Platform.OS, user?.email)
    .filter((t) => t.key !== "mission" && t.key !== "explore")
    .map((t) => ({ key: t.key, label: t.label, blurb: TODO_BLURBS[t.key] ?? t.description, icon: t.icon, colour: t.color, tint: t.tint, route: t.route }));

  const openMission = () => {
    if (!next) return;
    pushWithReturn({ pathname: "/(tabs)/activity/mission", params: { id: String(next.id) } });
  };

  const openPlan = () => {
    if (missed && plan && user?.id) {
      void markReschedulePrompted(user.id).catch(() => undefined);
      setPlan({ ...plan, reschedulePromptedAt: new Date().toISOString() });
    }
    router.push("/(tabs)/reminders" as Parameters<typeof router.push>[0]);
  };

  if (unreachable) {
    return (
      <SafeAreaView style={[styles.root, styles.unreachable]}>
        <Text style={[TYPE.body, { textAlign: "center" }]}>
          We can't reach Huntly World just now. Check your signal and try again.
        </Text>
        <FKButton label="Try again" icon="refresh" onPress={tryAgain} style={{ marginTop: 20 }} />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.root}>
      {!clubhouseActivityReady || !teamGuide ? <FKLoading /> : null}
      <SafeAreaView
        edges={["top", "left", "right"]}
        style={[{ flex: 1 }, (!clubhouseActivityReady || !teamGuide) && { opacity: 0 }]}
      >
        <View style={styles.blob} pointerEvents="none" />
        <ScrollView ref={scrollRef} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <ClubhouseHeader
            guide={guide}
            name={displayName}
            streakWeeks={stats.streakWeeks}
            onPressProfile={() => router.push("/(tabs)/profile")}
          />

          {secretPending ? (
            <Animated.View entering={FadeInDown.duration(350)}>
              <SecretMessageCard guide={guide} onOpen={() => setSecretOpen(true)} />
            </Animated.View>
          ) : (
            <Animated.View entering={FadeInDown.duration(350)}>
              <GuideMessageCard guide={guide} line={guideLine} onPress={next ? openMission : undefined} />
            </Animated.View>
          )}

          {cantReach ? (
            <FKButton label="Try again" icon="refresh" onPress={tryAgain} loading={missionsLoading} style={{ marginBottom: 14 }} />
          ) : null}

          {next ? (
            <Animated.View entering={FadeInDown.duration(350).delay(60)}>
              <AdventureHeroCard
                eyebrow={heroEyebrow}
                title={next.title}
                image={next.image}
                chips={chips}
                points={null}
                onPress={openMission}
                completed={next.completed}
              />
            </Animated.View>
          ) : null}

          {/* The only way into the campfire; it hides itself when there's no scheduled, live or replay session. */}
          <CampfireTile style={{ marginBottom: 14 }} />

          <ClubPhotos />

          {race.rows.length ? (
            <Animated.View entering={FadeInDown.duration(350).delay(100)}>
              <TeamRaceCard race={race} onPress={() => router.push("/(tabs)/social")} />
            </Animated.View>
          ) : null}

          {/* Both describe what a family has or hasn't done, so they wait until we know. */}
          {cantReach ? null : (
          <Animated.View entering={FadeInDown.duration(350).delay(120)}>
            <PlanBanner state={planState} onPress={openPlan} />
          </Animated.View>
          )}

          {cantReach ? null : (
          <Animated.View entering={FadeInDown.duration(350).delay(160)}>
            <YourWeekCard
              latestMissions={latestMissions}
              slots={MISSIONS_PER_WEEK}
              cardsThisWeek={stats.cardsThisWeek}
              exploreAvailable={exploreSupported}
              onMissions={() => router.push("/(tabs)/missions")}
              onOpenMission={(id) =>
                pushWithReturn({ pathname: "/(tabs)/activity/mission", params: { id: String(id) } })
              }
              onExplore={() => router.push("/(tabs)/activity/explore" as Parameters<typeof router.push>[0])}
            />
          </Animated.View>
          )}

          <Animated.View entering={FadeInDown.duration(350).delay(200)}>
            <ThingsToDoCard
              items={todoItems.slice(0, 2)}
              moreCount={Math.max(0, todoItems.length - 2)}
              onPick={(key) => {
                const route = todoItems.find((t) => t.key === key)?.route;
                if (route) router.push(route as Parameters<typeof router.push>[0]);
              }}
              onSeeAll={() => router.push("/(tabs)/activity/pick-activity" as Parameters<typeof router.push>[0])}
            />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>

      <Modal visible={secretOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setSecretOpen(false)}>
        <SecretMessage
          guide={guide}
          names={profiles.map((p) => p.name)}
          onSaveForLater={() => setSecretOpen(false)}
          onDone={() => {
            setSecretOpen(false);
            setSecretPendingState(false);
            void setSecretMessagePending(false);
          }}
        />
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: FK.moss },
  unreachable: { justifyContent: "center", paddingHorizontal: 22 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  blob: {
    position: "absolute",
    top: -160,
    right: -140,
    width: 420,
    height: 420,
    borderRadius: 210,
    backgroundColor: "#DDE8CC",
  },
});
