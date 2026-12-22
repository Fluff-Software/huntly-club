import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { FK, FONT, RADIUS } from "@/constants/fieldKit";
import { MOVE } from "@/constants/motion";
import type { MissionStatusFilter, TimeBudget } from "@/utils/missionBoard";

const BUDGETS: { value: TimeBudget; big: string; small: string; spoken: string }[] = [
  { value: 20, big: "20", small: "min", spoken: "Up to 20 minutes" },
  { value: 30, big: "30", small: "min", spoken: "Up to 30 minutes" },
  { value: 45, big: "45", small: "min", spoken: "Up to 45 minutes" },
  { value: null, big: "Any", small: "length", spoken: "Any length" },
];
const TRACK_PADDING = 6;
const MAX_FONT_SCALE = 1.3;

/** The question that matters to a busy family, with a highlight that glides like the tab bar's. */
export function MissionTimePicker({ value, onChange }: { value: TimeBudget; onChange: (value: TimeBudget) => void }) {
  const [width, setWidth] = useState(0);
  const slot = width > 0 ? (width - TRACK_PADDING * 2) / BUDGETS.length : 0;
  const index = BUDGETS.findIndex((b) => b.value === value);
  const x = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    if (!slot) return;
    x.value = placed.current ? withTiming(index * slot, MOVE) : index * slot;
    placed.current = true;
  }, [index, slot, x]);
  const highlight = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View style={styles.panel}>
      <Text style={styles.question} accessibilityRole="header">
        How long have you got?
      </Text>
      <View style={styles.track} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityRole="radiogroup">
        {slot ? <Animated.View style={[styles.highlight, { width: slot }, highlight]} /> : null}
        {BUDGETS.map((b) => {
          const selected = b.value === value;
          return (
            <Pressable
              key={b.big}
              onPress={() => {
                if (selected) return;
                void Haptics.selectionAsync().catch(() => undefined);
                onChange(b.value);
              }}
              style={styles.slot}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={b.spoken}
              testID={`mission-time-${b.big.toLowerCase()}`}
            >
              <Text style={[styles.big, selected && { color: FK.ink }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                {b.big}
              </Text>
              <Text style={[styles.small, selected && { color: FK.forestSoft }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                {b.small}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const STATUSES: { value: MissionStatusFilter; label: string }[] = [
  { value: "todo", label: "To do" },
  { value: "done", label: "Done" },
  { value: "all", label: "All" },
];

export function MissionStatusChips({
  value,
  counts,
  onChange,
}: {
  value: MissionStatusFilter;
  /** Null while missions are still loading. */
  counts: Record<MissionStatusFilter, number> | null;
  onChange: (value: MissionStatusFilter) => void;
}) {
  return (
    <View style={styles.chips} accessibilityRole="radiogroup">
      {STATUSES.map((s) => {
        const selected = s.value === value;
        return (
          <Pressable
            key={s.value}
            onPress={() => {
              if (selected) return;
              void Haptics.selectionAsync().catch(() => undefined);
              onChange(s.value);
            }}
            style={[styles.chip, selected && { backgroundColor: FK.ink }]}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={counts ? `${s.label}, ${counts[s.value]}` : s.label}
            testID={`mission-status-${s.value}`}
          >
            <Text style={[styles.chipText, selected && { color: FK.white }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
              {s.label}
            </Text>
            {counts ? (
              <Text style={[styles.chipCount, selected && { color: FK.sunbeam }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                {counts[s.value]}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: FK.forest, borderRadius: RADIUS.lg, padding: 14, paddingTop: 18 },
  question: {
    fontFamily: FONT.display,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.3,
    color: FK.white,
    marginLeft: 6,
    marginBottom: 14,
  },
  track: { flexDirection: "row", backgroundColor: FK.ink, borderRadius: RADIUS.md, padding: TRACK_PADDING },
  highlight: {
    position: "absolute",
    top: TRACK_PADDING,
    bottom: TRACK_PADDING,
    left: TRACK_PADDING,
    borderRadius: RADIUS.sm,
    backgroundColor: FK.sunbeam,
  },
  slot: { flex: 1, minHeight: 60, alignItems: "center", justifyContent: "center" },
  big: { fontFamily: FONT.display, fontSize: 24, lineHeight: 27, letterSpacing: -0.5, color: FK.white },
  small: { fontFamily: FONT.bodyBold, fontSize: 13, lineHeight: 16, color: FK.mutedOnDark },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 44,
    paddingHorizontal: 17,
    borderRadius: RADIUS.pill,
    backgroundColor: "#E3E8DA",
  },
  chipText: { fontFamily: FONT.displayBold, fontSize: 16, color: FK.ink },
  chipCount: { fontFamily: FONT.bodyBold, fontSize: 15, color: FK.muted, fontVariant: ["tabular-nums"] },
});
