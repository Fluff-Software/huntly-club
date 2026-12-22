import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { PhotoViewer } from "@/components/PhotoViewer";
import { FK, FONT, RADIUS, TYPE } from "@/constants/fieldKit";
import { fadeIn } from "@/constants/motion";
import type { Profile } from "@/services/profileService";
import { choosePhotos, takePhoto } from "@/utils/pickPhotos";

export interface DebriefQuestion {
  field: "answer1" | "answer2";
  text: string;
  multiline?: boolean;
}

interface ExplorerDebriefCardProps {
  explorer: Profile;
  selected: boolean;
  photos: string[];
  questions: DebriefQuestion[];
  answers: { answer1: string; answer2: string } | undefined;
  disabled: boolean;
  onToggle: () => void;
  onAddPhotos: (uris: string[]) => void;
  onRemovePhoto: (uri: string) => void;
  onAnswer: (field: DebriefQuestion["field"], value: string) => void;
}

/** One explorer's part of the debrief: tick them, and their photos and questions open up. */
export function ExplorerDebriefCard({
  explorer,
  selected,
  photos,
  questions,
  answers,
  disabled,
  onToggle,
  onAddPhotos,
  onRemovePhoto,
  onAnswer,
}: ExplorerDebriefCardProps) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const name = explorer.name?.trim() || explorer.nickname?.trim() || "Explorer";

  const add = async (pick: () => Promise<string[]>) => {
    const uris = await pick();
    if (uris.length > 0) onAddPhotos(uris);
  };

  return (
    <View style={styles.card}>
      <Pressable
        onPress={onToggle}
        disabled={disabled}
        style={styles.header}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected, disabled }}
        accessibilityLabel={name}
        testID={`debrief-explorer-${explorer.id}`}
      >
        <View style={[styles.avatar, { backgroundColor: explorer.colour || FK.forest }]}>
          <Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={TYPE.heading}>{name}</Text>
          {explorer.nickname && explorer.nickname !== name ? <Text style={TYPE.bodySmall}>{explorer.nickname}</Text> : null}
        </View>
        <View style={[styles.tick, selected && styles.tickOn]}>
          {selected ? <Ionicons name="checkmark" size={20} color={FK.sunbeam} /> : null}
        </View>
      </Pressable>

      {selected ? (
        <Animated.View entering={fadeIn} style={styles.body}>
          <Text style={TYPE.label}>{photos.length ? "Photos" : "Add a photo"}</Text>
          <View style={styles.safety}>
            <Ionicons name="shield-checkmark" size={18} color={FK.skyInk} />
            <Text style={styles.safetyText}>To keep everyone safe, no faces please.</Text>
          </View>

          {photos.length ? (
            <View style={styles.photos}>
              {photos.map((uri, i) => (
                <Pressable
                  key={uri}
                  onPress={() => setViewerIndex(i)}
                  style={styles.thumb}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={`${name}'s photo ${i + 1} of ${photos.length}. Opens full screen.`}
                >
                  <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.addRow}>
            <AddButton icon="camera" label="Take a photo" onPress={() => void add(takePhoto)} disabled={disabled} />
            <AddButton icon="images" label="Choose photos" onPress={() => void add(choosePhotos)} disabled={disabled} />
          </View>

          {questions.map((question) => (
            <View key={question.field} style={styles.question}>
              <Text style={TYPE.label}>{question.text}</Text>
              <AnswerInput
                label={`${question.text} ${name}'s answer`}
                value={answers?.[question.field] ?? ""}
                onChangeText={(value) => onAnswer(question.field, value)}
                multiline={question.multiline}
                editable={!disabled}
              />
            </View>
          ))}
        </Animated.View>
      ) : null}

      <PhotoViewer
        uris={photos}
        openAt={viewerIndex}
        onClose={() => setViewerIndex(null)}
        onRemove={disabled ? undefined : onRemovePhoto}
      />
    </View>
  );
}

interface AddButtonProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled: boolean;
}

function AddButton({ icon, label, onPress, disabled }: AddButtonProps) {
  // NativeWind's Pressable drops function styles, so press state is tracked by hand.
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      disabled={disabled}
      style={[styles.add, pressed && styles.addPressed]}
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={24} color={FK.forest} />
      <Text style={styles.addText}>{label}</Text>
    </Pressable>
  );
}

interface AnswerInputProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  multiline?: boolean;
  editable: boolean;
}

function AnswerInput({ label, value, onChangeText, multiline, editable }: AnswerInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      multiline={multiline}
      editable={editable}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      placeholder={multiline ? "Write a few words" : "Write your answer"}
      placeholderTextColor={FK.muted}
      accessibilityLabel={label}
      style={[styles.input, multiline && styles.inputTall, focused && styles.inputFocused]}
    />
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: FK.paper, borderRadius: RADIUS.lg, marginBottom: 12 },
  header: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, minHeight: 80 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: FONT.display, fontSize: 20, color: FK.white },
  tick: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: FK.muted,
    alignItems: "center",
    justifyContent: "center",
  },
  tickOn: { backgroundColor: FK.forest, borderColor: FK.forest },
  body: { paddingHorizontal: 16, paddingBottom: 18 },
  safety: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: FK.sky,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 10,
  },
  safetyText: { flex: 1, fontFamily: FONT.body, fontSize: 15, lineHeight: 20, color: FK.skyInk },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  thumb: { width: "31%", aspectRatio: 1, borderRadius: RADIUS.sm, overflow: "hidden", backgroundColor: FK.line },
  addRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  add: {
    flex: 1,
    minHeight: 84,
    borderRadius: RADIUS.md,
    backgroundColor: FK.moss,
    borderWidth: 1.5,
    borderColor: FK.line,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: 10,
  },
  addPressed: { backgroundColor: FK.line },
  addText: { fontFamily: FONT.displayBold, fontSize: 16, color: FK.ink, textAlign: "center" },
  question: { marginTop: 20, gap: 8 },
  input: {
    minHeight: 54,
    borderRadius: RADIUS.sm,
    borderWidth: 1.5,
    borderColor: FK.line,
    backgroundColor: FK.white,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontFamily: FONT.body,
    fontSize: 17,
    color: FK.ink,
  },
  inputTall: { minHeight: 110, textAlignVertical: "top" },
  inputFocused: { borderColor: FK.forest },
});
