import React, { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Image } from "expo-image";
import { useEvent, useEventListener } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { Ionicons } from "@expo/vector-icons";
import Animated, { FadeIn } from "react-native-reanimated";
import { FKButton } from "@/components/fieldkit";
import { FK, FONT, RADIUS } from "@/constants/fieldKit";
import type { IntroVideo } from "@/services/introVideoService";

const KEEP_AWAKE_TAG = "intro-video";

export type IntroVideoAction = { label: string; onPress: () => void };

type Props = {
  video: IntroVideo;
  /** First run says "Skip"; a replay from Settings says "Close". */
  firstRun: boolean;
  /** The end card's main button, e.g. "Start our first mission". Defaults to closing. */
  primaryAction?: IntroVideoAction;
  onClose: () => void;
};

/**
 * Full-screen player for the Huntly World tour. Tap to pause, a progress bar,
 * a way out at every moment, and an end card that points at the next step.
 */
export function IntroVideoPlayer({ video, firstRun, primaryAction, onClose }: Props) {
  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose} statusBarTranslucent>
      <IntroVideoStage video={video} firstRun={firstRun} primaryAction={primaryAction} onClose={onClose} />
    </Modal>
  );
}

function IntroVideoStage({ video, firstRun, primaryAction, onClose }: Props) {
  const player = useVideoPlayer(video.source, (p) => {
    p.timeUpdateEventInterval = 0.25;
    p.loop = false;
    p.play();
  });
  const { status } = useEvent(player, "statusChange", { status: player.status });
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });
  const [progress, setProgress] = useState(0);
  const [ended, setEnded] = useState(false);

  useEventListener(player, "timeUpdate", ({ currentTime }) => {
    const duration = player.duration;
    if (duration > 0) setProgress(Math.min(1, currentTime / duration));
  });
  useEventListener(player, "playToEnd", () => {
    setProgress(1);
    setEnded(true);
  });

  useEffect(() => {
    void activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    };
  }, []);

  const togglePlay = () => {
    if (ended || status === "error") return;
    if (player.playing) player.pause();
    else player.play();
  };

  const replay = () => {
    setEnded(false);
    setProgress(0);
    player.currentTime = 0;
    player.play();
  };

  const loading = status === "loading" || (status === "idle" && !isPlaying);
  const pausedByUser = !isPlaying && !ended && !loading && status !== "error";

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={togglePlay}
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? "Pause the tour" : "Play the tour"}
      >
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          nativeControls={false}
          allowsPictureInPicture={false}
          allowsVideoFrameAnalysis={false}
          pointerEvents="none"
        />
      </Pressable>

      {video.posterUrl && progress === 0 && !isPlaying && !ended ? (
        <Image source={{ uri: video.posterUrl }} style={StyleSheet.absoluteFill} contentFit="contain" pointerEvents="none" />
      ) : null}

      {loading && !ended ? (
        <View style={styles.center} pointerEvents="none">
          <ActivityIndicator size="large" color={FK.sunbeam} />
        </View>
      ) : null}

      {pausedByUser ? (
        <View style={styles.center} pointerEvents="none">
          <View style={styles.bigPlay}>
            <Ionicons name="play" size={44} color={FK.ink} style={{ marginLeft: 5 }} />
          </View>
        </View>
      ) : null}

      <SafeAreaView style={styles.overlay} edges={["top", "bottom", "left", "right"]} pointerEvents="box-none">
        <View style={styles.topBar} pointerEvents="box-none">
          {video.isPlaceholder ? (
            <View style={styles.devChip}>
              <Text style={styles.devChipText}>DEV PLACEHOLDER</Text>
            </View>
          ) : (
            <View />
          )}
          <Pressable
            onPress={onClose}
            style={styles.closePill}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={firstRun ? "Skip the tour" : "Close the tour"}
            testID="intro-video-close"
          >
            <Text style={styles.closeText}>{firstRun && !ended ? "Skip" : "Close"}</Text>
            <Ionicons name={firstRun && !ended ? "play-skip-forward" : "close"} size={16} color={FK.white} />
          </Pressable>
        </View>

        <View style={{ flex: 1 }} pointerEvents="box-none" />

        {status === "error" ? (
          <Animated.View entering={FadeIn.duration(250)} style={styles.card}>
            <Text style={styles.cardTitle}>We couldn't play the tour</Text>
            <Text style={styles.cardBody}>
              Check your connection. You can watch it any time from Settings.
            </Text>
            <FKButton onDark label="Back to the Clubhouse" onPress={onClose} style={{ marginTop: 16 }} />
          </Animated.View>
        ) : ended ? (
          <Animated.View entering={FadeIn.duration(300)} style={styles.card}>
            <Text style={styles.cardTitle}>Ready, explorers?</Text>
            <FKButton
              onDark
              label={primaryAction?.label ?? "Back to the Clubhouse"}
              onPress={primaryAction?.onPress ?? onClose}
              style={{ marginTop: 16 }}
              testID="intro-video-primary"
            />
            <FKButton onDark variant="link" icon="refresh" label="Watch again" onPress={replay} />
          </Animated.View>
        ) : (
          <View style={styles.progressTrack} pointerEvents="none">
            <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000" },
  center: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  bigPlay: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: FK.sunbeam,
    alignItems: "center",
    justifyContent: "center",
  },
  overlay: { ...StyleSheet.absoluteFillObject, paddingHorizontal: 16 },
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 8 },
  closePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(16,37,27,0.72)",
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  closeText: { fontFamily: FONT.bodyBold, fontSize: 16, color: FK.white },
  devChip: { backgroundColor: FK.ember, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 5 },
  devChipText: { fontFamily: FONT.bodyBold, fontSize: 11, letterSpacing: 1, color: FK.white },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.25)",
    overflow: "hidden",
    marginBottom: 12,
  },
  progressFill: { height: "100%", backgroundColor: FK.sunbeam },
  card: {
    backgroundColor: "rgba(16,37,27,0.92)",
    borderRadius: RADIUS.lg,
    padding: 20,
    marginBottom: 12,
  },
  cardTitle: { fontFamily: FONT.display, fontSize: 26, lineHeight: 29, color: FK.white, textAlign: "center" },
  cardBody: { fontFamily: FONT.body, fontSize: 16, lineHeight: 22, color: FK.mutedOnDark, textAlign: "center", marginTop: 8 },
});
