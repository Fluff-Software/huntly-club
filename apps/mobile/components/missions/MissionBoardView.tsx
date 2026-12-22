import React, { useCallback, useMemo, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { FKButton, FKSkeleton } from "@/components/fieldkit";
import { MissionStatusChips, MissionTimePicker } from "@/components/missions/MissionFilters";
import { FeaturedMission, MissionPoster, type MissionPosterData } from "@/components/missions/MissionPosters";
import { FK, FONT, RADIUS, TYPE } from "@/constants/fieldKit";
import { EASE_OUT } from "@/constants/motion";
import { buildMissionBoard, type MissionStatusFilter, type TimeBudget } from "@/utils/missionBoard";

type Row =
  | { kind: "heading"; key: string; title: string }
  | { kind: "featured"; key: string; mission: MissionPosterData }
  | { kind: "posters"; key: string; missions: MissionPosterData[] }
  | { kind: "empty"; key: string; title: string; text: string; action?: { label: string; onPress: () => void } };

const GAP = 12;
const TABLET_WIDTH = 700;
/** Rows on screen when a filter changes; only these fade in, so scrolling back never replays it. */
const ANIMATED_ROWS = 4;

function featuredHeading(status: MissionStatusFilter, budget: TimeBudget, count: number): string {
  if (budget == null) return status === "all" ? "Try this one" : "Up next";
  return `${count} ${count === 1 ? "mission fits" : "missions fit"} in ${budget} minutes`;
}

export function MissionBoardView({
  missions,
  completedIds,
  loading,
  error,
  countdownLabel,
  onOpen,
  onRefresh,
  listRef,
}: {
  /** Newest first. */
  missions: MissionPosterData[];
  completedIds: ReadonlySet<string>;
  /** First load only; refreshes keep the board on screen. */
  loading: boolean;
  error: string | null;
  countdownLabel: string | null;
  onOpen: (missionId: string) => void;
  onRefresh: () => Promise<void>;
  listRef?: React.Ref<FlatList>;
}) {
  const [status, setStatus] = useState<MissionStatusFilter>("todo");
  const [budget, setBudget] = useState<TimeBudget>(null);
  const [refreshing, setRefreshing] = useState(false);
  const { width } = useWindowDimensions();
  const columns = width >= TABLET_WIDTH ? 3 : 2;

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }, [onRefresh]);

  const counts = useMemo(() => {
    const done = missions.filter((m) => completedIds.has(m.id)).length;
    return { todo: missions.length - done, done, all: missions.length };
  }, [missions, completedIds]);

  const rows = useMemo<Row[]>(() => {
    if (loading) return [];
    if (error) {
      return [
        {
          kind: "empty",
          key: "error",
          title: "We couldn't load the missions",
          text: "Check your signal, then have another go.",
          action: { label: "Try again", onPress: () => void refresh() },
        },
      ];
    }
    if (missions.length === 0) {
      return [{ kind: "empty", key: "none", title: "The first mission is on its way", text: "Check back soon." }];
    }

    const board = buildMissionBoard(missions, completedIds, status, budget);
    const out: Row[] = [];
    if (board.featured) {
      out.push({ kind: "heading", key: "featured-heading", title: featuredHeading(status, budget, board.matchCount) });
      out.push({ kind: "featured", key: "featured", mission: board.featured });
    } else if (board.matchCount === 0) {
      if (status === "done" && counts.done === 0) {
        out.push({
          kind: "empty",
          key: "none-done",
          title: "No missions done yet",
          text: "Finish one and you'll find it here.",
          action: { label: "See missions to do", onPress: () => setStatus("todo") },
        });
      } else if (status === "todo" && counts.todo === 0) {
        out.push({
          kind: "empty",
          key: "all-done",
          title: "You've done every mission!",
          text: "Play a favourite again while you wait for the next one.",
          action: { label: "See done missions", onPress: () => setStatus("done") },
        });
      } else {
        out.push({
          kind: "empty",
          key: "no-fit",
          title: `Nothing ${status === "todo" ? "new " : ""}fits in ${budget} minutes`,
          text: board.sections.length ? "These are the next shortest." : "Try a bit longer.",
          action: board.sections.length ? undefined : { label: "Show any length", onPress: () => setBudget(null) },
        });
      }
    }
    for (const section of board.sections) {
      out.push({ kind: "heading", key: section.key, title: section.title });
      for (let i = 0; i < section.missions.length; i += columns) {
        const group = section.missions.slice(i, i + columns);
        out.push({ kind: "posters", key: `${section.key}-${group[0].id}`, missions: group });
      }
    }
    return out;
  }, [loading, error, missions, completedIds, status, budget, columns, counts, refresh]);

  const renderRow = ({ item, index }: { item: Row; index: number }) => {
    const content = renderContent(item);
    if (index >= ANIMATED_ROWS) return content;
    return <Animated.View entering={FadeIn.duration(220).easing(EASE_OUT)}>{content}</Animated.View>;
  };

  const renderContent = (row: Row) => {
    switch (row.kind) {
      case "heading":
        return (
          <Text style={styles.heading} accessibilityRole="header">
            {row.title}
          </Text>
        );
      case "featured":
        return (
          <FeaturedMission
            mission={row.mission}
            done={completedIds.has(row.mission.id)}
            onPress={() => onOpen(row.mission.id)}
          />
        );
      case "posters":
        return (
          <View style={styles.posterRow}>
            {row.missions.map((m) => (
              <MissionPoster
                key={m.id}
                mission={m}
                done={completedIds.has(m.id)}
                wide={row.missions.length === 1}
                onPress={() => onOpen(m.id)}
              />
            ))}
          </View>
        );
      case "empty":
        return (
          <View style={styles.empty}>
            <Text style={TYPE.heading}>{row.title}</Text>
            <Text style={[TYPE.body, { color: FK.muted, marginTop: 4 }]}>{row.text}</Text>
            {row.action ? (
              <FKButton label={row.action.label} onPress={row.action.onPress} style={{ marginTop: 18 }} />
            ) : null}
          </View>
        );
    }
  };

  return (
    <FlatList
      ref={listRef}
      data={rows}
      // Remounts the visible rows when a filter changes, so the new set fades in.
      keyExtractor={(row) => `${status}-${budget ?? "any"}-${row.key}`}
      renderItem={renderRow}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={FK.forest} />}
      ListHeaderComponent={
        <>
          <Text style={TYPE.hero} accessibilityRole="header">
            Missions
          </Text>
          <View style={styles.subtitle}>
            {countdownLabel ? <Ionicons name="hourglass-outline" size={17} color={FK.muted} /> : null}
            <Text style={styles.subtitleText}>
              {countdownLabel ? `Next mission drops in ${countdownLabel}` : "New ones drop every week."}
            </Text>
          </View>
          <MissionTimePicker value={budget} onChange={setBudget} />
          <MissionStatusChips value={status} counts={loading || error ? null : counts} onChange={setStatus} />
        </>
      }
      ListEmptyComponent={
        loading ? (
          <View style={{ gap: GAP, marginTop: 28 }} accessible accessibilityLabel="Loading missions">
            <FKSkeleton height={430} />
            <View style={styles.posterRow}>
              <FKSkeleton height={244} style={{ flex: 1 }} />
              <FKSkeleton height={244} style={{ flex: 1 }} />
            </View>
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 },
  subtitle: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6, marginBottom: 18 },
  subtitleText: { fontFamily: FONT.body, fontSize: 16, lineHeight: 22, color: FK.muted, flexShrink: 1 },
  heading: { ...TYPE.heading, marginTop: 26, marginBottom: 12 },
  posterRow: { flexDirection: "row", gap: GAP, marginBottom: GAP },
  empty: { backgroundColor: FK.paper, borderRadius: RADIUS.lg, padding: 22, marginTop: 22 },
});
