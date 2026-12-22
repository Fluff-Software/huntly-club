import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { FK, FONT, RADIUS } from "@/constants/fieldKit";
import { isQuickMission, missionLengthLabel, type MissionLength } from "@/utils/missionBoard";

export type MissionPosterData = {
  id: string;
  title: string;
  description: string;
  image: ImageSourcePropType;
  length: MissionLength | null;
  /** "Outdoors", "Indoors", or null when we don't know. */
  place: string | null;
  isNew: boolean;
};

const MAX_FONT_SCALE = 1.3;

function tagsFor(mission: MissionPosterData): string[] {
  return [isQuickMission(mission.length) ? "Quick mission" : null, mission.place].filter((t): t is string => t != null);
}

function spokenLabel(mission: MissionPosterData, done: boolean): string {
  return [
    mission.title,
    done ? "Done" : mission.isNew ? "New" : null,
    mission.length ? `${mission.length.max} minutes` : null,
    ...tagsFor(mission),
  ]
    .filter(Boolean)
    .join(", ");
}

function Pill({
  icon,
  label,
  tone,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  label: string;
  tone: "ink" | "cream" | "paper";
}) {
  const fg = tone === "ink" ? FK.white : FK.ink;
  const bg = tone === "ink" ? "rgba(16,37,27,0.86)" : tone === "cream" ? FK.sunbeam : FK.paper;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={15} color={fg} /> : null}
      <Text style={[styles.pillText, { color: fg }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
        {label}
      </Text>
    </View>
  );
}

function LengthPill({ length }: { length: MissionLength | null }) {
  const label = missionLengthLabel(length);
  if (!label) return null;
  const quick = isQuickMission(length);
  return <Pill icon={quick ? "flash" : "time-outline"} label={label} tone={quick ? "cream" : "ink"} />;
}

function Poster({
  mission,
  done,
  onPress,
  style,
  padding,
  children,
}: {
  mission: MissionPosterData;
  done: boolean;
  onPress: () => void;
  style: StyleProp<ViewStyle>;
  padding: number;
  children: React.ReactNode;
}) {
  // Static style (NativeWind's Pressable interop drops function styles), press state tracked manually.
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel(mission, done)}
      testID={`mission-${mission.id}`}
      style={[styles.poster, style, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <Image
        source={mission.image}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        transition={180}
        recyclingKey={mission.id}
        accessible={false}
      />
      {done ? (
        <View style={styles.doneBadge}>
          <Ionicons name="checkmark" size={20} color={FK.ink} />
        </View>
      ) : null}
      <View style={styles.spacer} />
      {/* The shade is as tall as the words, so they stay readable at any text size. */}
      <View style={{ padding, paddingTop: 0 }}>
        <LinearGradient
          colors={["rgba(16,37,27,0)", "rgba(16,37,27,0.78)", "rgba(16,37,27,0.96)"]}
          locations={[0, 0.5, 1]}
          style={styles.shade}
        />
        {children}
      </View>
    </Pressable>
  );
}

/** The one mission we suggest, with everything a grown-up needs to say yes. */
export function FeaturedMission({ mission, done, onPress }: { mission: MissionPosterData; done: boolean; onPress: () => void }) {
  return (
    <Poster mission={mission} done={done} onPress={onPress} style={styles.featured} padding={18}>
      <View style={styles.pillRow}>
        <LengthPill length={mission.length} />
        {isQuickMission(mission.length) ? <Pill label="Quick mission" tone="cream" /> : null}
        {mission.place ? <Pill label={mission.place} tone="ink" /> : null}
        {mission.isNew && !done ? <Pill label="New" tone="paper" /> : null}
      </View>
      <Text style={styles.featuredTitle} maxFontSizeMultiplier={MAX_FONT_SCALE}>{mission.title}</Text>
      {mission.description ? (
        <Text style={styles.featuredText} numberOfLines={2} maxFontSizeMultiplier={MAX_FONT_SCALE}>
          {mission.description}
        </Text>
      ) : null}
      <View style={styles.go}>
        <Text style={styles.goText} maxFontSizeMultiplier={MAX_FONT_SCALE}>{done ? "Play again" : "Start mission"}</Text>
        <Ionicons name="arrow-forward" size={20} color={FK.ink} />
      </View>
    </Poster>
  );
}

export function MissionPoster({
  mission,
  done,
  onPress,
  wide,
}: {
  mission: MissionPosterData;
  done: boolean;
  onPress: () => void;
  /** On its own in a row: full width and shorter. */
  wide?: boolean;
}) {
  const tags = tagsFor(mission);
  return (
    <Poster mission={mission} done={done} onPress={onPress} style={[styles.small, { minHeight: wide ? 190 : 244 }]} padding={12}>
      <View style={styles.pillRow}>
        <LengthPill length={mission.length} />
        {mission.isNew && !done ? <Pill label="New" tone="paper" /> : null}
      </View>
      <Text style={styles.smallTitle} numberOfLines={3} maxFontSizeMultiplier={MAX_FONT_SCALE}>
        {mission.title}
      </Text>
      {tags.length ? <Text style={styles.smallTags} maxFontSizeMultiplier={MAX_FONT_SCALE}>{tags.join(" · ")}</Text> : null}
    </Poster>
  );
}

const styles = StyleSheet.create({
  poster: { borderRadius: RADIUS.lg, overflow: "hidden", backgroundColor: FK.forest },
  featured: { minHeight: 430 },
  small: { flex: 1, borderRadius: 24 },
  spacer: { flex: 1, minHeight: 84 },
  doneBadge: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: FK.sunbeam,
  },
  shade: { position: "absolute", top: -60, left: 0, right: 0, bottom: 0 },
  pillRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 30,
    paddingHorizontal: 9,
    borderRadius: RADIUS.pill,
  },
  pillText: { fontFamily: FONT.displayBold, fontSize: 14, lineHeight: 18 },
  featuredTitle: { fontFamily: FONT.display, fontSize: 32, lineHeight: 34, letterSpacing: -0.7, color: FK.white },
  featuredText: { fontFamily: FONT.body, fontSize: 16, lineHeight: 22, color: "#E4ECDF", marginTop: 6 },
  go: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 8,
    minHeight: 48,
    marginTop: 16,
    paddingHorizontal: 20,
    borderRadius: RADIUS.pill,
    backgroundColor: FK.sunbeam,
  },
  goText: { fontFamily: FONT.display, fontSize: 18, color: FK.ink },
  smallTitle: { fontFamily: FONT.display, fontSize: 19, lineHeight: 22, letterSpacing: -0.3, color: FK.white },
  smallTags: { fontFamily: FONT.bodyBold, fontSize: 14, lineHeight: 18, color: "#D5E0CF", marginTop: 4 },
});
