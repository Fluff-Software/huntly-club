import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BackHandler, Image, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { FKButton, FKLoading, FKPageHeader } from "@/components/fieldkit";
import { type DebriefQuestion, ExplorerDebriefCard } from "@/components/mission/ExplorerDebriefCard";
import { MissionLoadError } from "@/components/mission/MissionLoadError";
import { FK, TYPE } from "@/constants/fieldKit";
import { useMissionDebrief } from "@/hooks/useMissionDebrief";
import { useOnReconnect } from "@/hooks/useOnReconnect";
import { getActivityById, getActivityImageSource } from "@/services/packService";
import type { Activity } from "@/types/activity";
import { familySentence } from "@/utils/familyNames";
import { buildRewardCardSnapshot } from "@/utils/missionRewardParams";

/** The end of a mission: who did it, their photos, and a couple of questions. */
export default function CompletionScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const activityId = id ? Number(id) : null;
  const [activity, setActivity] = useState<Activity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const debrief = useMissionDebrief(activityId);
  const { profiles, sending, problem, uploading, canSend } = debrief;

  const loadActivity = useCallback(async () => {
    if (activityId == null) {
      setLoading(false);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      setActivity(await getActivityById(activityId));
    } catch (e) {
      console.error("Couldn't load mission", e);
      setError("We couldn't load this mission. Check your signal and try again.");
    } finally {
      setLoading(false);
    }
  }, [activityId]);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);
  useOnReconnect(() => {
    if (!activity) void loadActivity();
  });

  // Leaving halfway through sending would drop them on the reward from somewhere else.
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !sending });
  }, [navigation, sending]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => sending);
      return () => sub.remove();
    }, [sending])
  );

  const questions = useMemo<DebriefQuestion[]>(() => {
    const first = activity?.debrief_question_1?.trim();
    const second = activity?.debrief_question_2?.trim();
    return [
      ...(first ? [{ field: "answer1" as const, text: first }] : []),
      ...(second ? [{ field: "answer2" as const, text: second, multiline: true }] : []),
    ];
  }, [activity?.debrief_question_1, activity?.debrief_question_2]);

  const explorers = useMemo(
    () => [...profiles].sort((a, b) => new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime()),
    [profiles]
  );

  const goBack = () => {
    if (sending) return;
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/missions");
  };

  const handleSend = async (options?: { skipFailedPhotos?: boolean }) => {
    if (!activity) return;
    const result = await debrief.send(activity, options);
    if (!result) return;
    const image = getActivityImageSource(activity.image);
    if (image && "uri" in image && image.uri) void Image.prefetch(image.uri).catch(() => undefined);
    router.push({
      pathname: "/(tabs)/activity/mission/reward",
      params: {
        activityId: String(activity.id),
        cardSnapshot: buildRewardCardSnapshot(activity),
        achievements: JSON.stringify(
          result.firstTimers.map((profileId) => ({
            profile_name: profiles.find((p) => p.id === profileId)?.nickname ?? "Explorer",
            message: "completed a mission",
            xp: activity.xp ?? 0,
          }))
        ),
        unlockedBadges: JSON.stringify(result.unlockedBadges),
      },
    });
  };

  if (loading || !debrief.ready) return <FKLoading />;
  if (error || !activity) return <MissionLoadError message={error} onRetry={() => void loadActivity()} />;

  const missingNames = explorers.filter((p) => debrief.missingPhotoIds.includes(p.id)).map((p) => p.name);
  const hint = uploading
    ? `Sending photo ${uploading.current} of ${uploading.total}`
    : sending
      ? "Nearly there"
      : problem
        ? problem.message
        : debrief.selectedIds.length === 0
          ? "Tick who did this mission."
          : missingNames.length > 0
            ? `Add a photo for ${familySentence(missingNames)}.`
            : null;

  return (
    <SafeAreaView style={styles.root} edges={["top", "left", "right", "bottom"]}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          <FKPageHeader eyebrow="Mission debrief" title={activity.debrief_heading?.trim() || "Report back"} onBack={goBack} />
          {activity.debrief_photo_label?.trim() ? (
            <Text style={[TYPE.body, styles.intro]}>{activity.debrief_photo_label.trim()}</Text>
          ) : null}

          <Text style={TYPE.heading} accessibilityRole="header">
            Who did this mission?
          </Text>
          <Text style={[TYPE.bodySmall, styles.points]}>
            Tick everyone who should earn points. Each explorer earns them once, even if you play again.
          </Text>

          {explorers.map((explorer) => (
            <ExplorerDebriefCard
              key={explorer.id}
              explorer={explorer}
              selected={debrief.selectedIds.includes(explorer.id)}
              photos={debrief.photos[explorer.id] ?? []}
              questions={questions}
              answers={debrief.answers[explorer.id]}
              disabled={sending}
              onToggle={() => debrief.toggleExplorer(explorer.id)}
              onAddPhotos={(uris) => debrief.addPhotos(explorer.id, uris)}
              onRemovePhoto={(uri) => debrief.removePhoto(explorer.id, uri)}
              onAnswer={(field, value) => debrief.setAnswer(explorer.id, field, value)}
            />
          ))}
        </ScrollView>

        <View style={styles.footer}>
          {hint ? (
            <Text style={[TYPE.bodySmall, styles.hint]} accessibilityLiveRegion="polite">
              {hint}
            </Text>
          ) : null}
          <FKButton
            label={problem ? "Try again" : "Mission done!"}
            icon={problem ? "refresh" : "flag"}
            onPress={() => void handleSend()}
            loading={sending}
            disabled={!canSend}
            testID="debrief-send"
          />
          {problem && !sending ? (
            problem.canSkipPhotos ? (
              <FKButton label="Send without the missing photos" variant="link" onPress={() => void handleSend({ skipFailedPhotos: true })} />
            ) : (
              <FKButton label="Come back later" variant="link" onPress={() => router.replace("/(tabs)/missions")} />
            )
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: FK.moss },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  intro: { marginTop: -6, marginBottom: 24 },
  points: { marginTop: 6, marginBottom: 16 },
  footer: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10 },
  hint: { textAlign: "center", marginBottom: 10 },
});
