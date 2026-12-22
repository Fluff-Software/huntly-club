/**
 * One member's wallet and card: pull the card out, watch the name being
 * pressed in, play with it, tuck it away again.
 *
 * The card always sits between the wallet's back and pocket. It only ever
 * leaves upwards while the wallet drops, so the layering never has to change.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  Extrapolation,
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ThemedText } from "@/components/ThemedText";
import { FKButton } from "@/components/fieldkit";
import { BURST_S, ParticleBurst } from "@/components/lit/ParticleBurst";
import { useTurning } from "@/components/lit/useTurning";
import { MembershipCard } from "@/components/membership/MembershipCard";
import {
  MembershipWalletBack,
  MembershipWalletPocket,
} from "@/components/membership/MembershipWallet";
import { membershipLayout } from "@/components/membership/layout";
import { useMembershipArt } from "@/components/membership/useMembershipArt";
import type { SceneLight } from "@/components/lit/useSceneLight";
import { FONT } from "@/constants/fieldKit";
import type { MembershipTheme } from "@/constants/membership";
import { useLayoutScale } from "@/hooks/useLayoutScale";
import type { MembershipMember } from "@/utils/membership";

/** Haptic notch spacing while the card slides, in points of travel. */
const NOTCH = 13;
const SWEEP_OFF = -0.4;
const SWEEP_END = 1.7;
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);

type Phase = "tucked" | "out" | "tucking";

type Props = {
  member: MembershipMember;
  theme: MembershipTheme;
  light: SceneLight;
  /**
   * first: the player pulls the card out themselves and their name is pressed in.
   * revisit: the wallet opens on its own and the card is already finished.
   */
  occasion: "first" | "revisit";
  actionLabel: string;
  /** Called once the card is back in the wallet. */
  onTucked: () => void;
  /** Extra controls under the details (player switcher). */
  footer?: React.ReactNode;
};

export function MembershipCeremony({
  member,
  theme,
  light,
  occasion,
  actionLabel,
  onTucked,
  footer,
}: Props) {
  const { scaleW, width, height } = useLayoutScale();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const first = occasion === "first";

  const layout = useMemo(
    () => membershipLayout(Math.min(width - 56, height * 0.42, 460)),
    [width, height]
  );
  const art = useMembershipArt(member, theme, layout);

  const walletX = (width - layout.walletW) / 2;
  const walletY = height * 0.52 - layout.walletH / 2;
  const cardRestY = walletY + layout.cardInsetY;
  const cardStageY = insets.top + scaleW(76);
  const stageTravel = cardStageY - cardRestY;
  const freeAt = layout.cardH * 0.6;

  const [phase, setPhase] = useState<Phase>("tucked");
  const phaseRef = useRef<Phase>("tucked");
  const [leavesOn, setLeavesOn] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const enter = useSharedValue(0);
  /** Points the card has been pulled up out of the pocket. */
  const pull = useSharedValue(0);
  const nudge = useSharedValue(0);
  /** 0 in the wallet, 1 on stage. */
  const stage = useSharedValue(0);
  const spin = useSharedValue(0);
  const pitch = useSharedValue(0);
  const nameIn = useSharedValue(first ? 0 : 1);
  const sweep = useSharedValue(SWEEP_OFF);
  const details = useSharedValue(0);
  const leaves = useSharedValue(0);
  const notch = useSharedValue(0);
  const freed = useSharedValue(false);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);
  useEffect(() => clearTimers, [clearTimers]);

  const tick = useCallback(() => {
    void Haptics.selectionAsync();
  }, []);

  const goTo = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  /** The card is clear of the pocket: wallet falls away, card takes the stage. */
  const release = useCallback(() => {
    if (phaseRef.current !== "tucked") return;
    goTo("out");
    cancelAnimation(nudge);
    nudge.value = withTiming(0, { duration: 120 });
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

    if (reduceMotion) {
      stage.value = withTiming(1, { duration: 260 });
      nameIn.value = 1;
      details.value = withDelay(200, withTiming(1, { duration: 300 }));
      return;
    }

    stage.value = withTiming(1, { duration: first ? 1050 : 760, easing: OUT });
    const shineFrom = first ? 2350 : 700;
    sweep.value = withDelay(
      shineFrom,
      withRepeat(
        withSequence(
          withTiming(SWEEP_END, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
          withDelay(4800, withTiming(SWEEP_OFF, { duration: 0 }))
        ),
        -1
      )
    );
    if (!first) {
      details.value = withDelay(260, withTiming(1, { duration: 700, easing: OUT }));
      return;
    }

    setLeavesOn(true);
    leaves.value = 0;
    leaves.value = withTiming(1, { duration: BURST_S * 1000, easing: Easing.linear });
    later(() => setLeavesOn(false), BURST_S * 1000 + 100);

    // One full turn shows both faces; it lands as the name starts to press in.
    spin.value = withDelay(90, withTiming(360, { duration: 1350, easing: OUT }));
    nameIn.value = withDelay(1150, withTiming(1, { duration: 1150, easing: IN_OUT }));
    for (let i = 0; i < 5; i++) {
      later(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), 1340 + i * 150);
    }
    later(
      () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
      2250
    );
    details.value = withDelay(1900, withTiming(1, { duration: 900, easing: OUT }));
  }, [details, first, goTo, later, leaves, nameIn, nudge, reduceMotion, spin, stage, sweep]);

  /** Tap, screen reader or revisit: the card slides out by itself. */
  const pullForThem = useCallback(() => {
    if (phaseRef.current !== "tucked" || freed.value) return;
    freed.value = true;
    cancelAnimation(nudge);
    nudge.value = withTiming(0, { duration: 120 });
    if (reduceMotion) {
      release();
      return;
    }
    pull.value = withTiming(
      freeAt,
      { duration: first ? 520 : 300, easing: Easing.in(Easing.quad) },
      (finished) => {
        if (finished) runOnJS(release)();
      }
    );
  }, [first, freeAt, freed, nudge, pull, reduceMotion, release]);

  const ready = art != null;
  useEffect(() => {
    if (!ready) return;
    enter.value = reduceMotion
      ? withTiming(1, { duration: 200 })
      : withSpring(1, { damping: 17, stiffness: 120, mass: 0.9 });
    if (!first) {
      later(pullForThem, 420);
      return;
    }
    if (reduceMotion) return;
    // The card keeps offering itself until it's touched.
    nudge.value = withDelay(
      1300,
      withRepeat(
        withSequence(
          withTiming(13, { duration: 420, easing: OUT }),
          withSpring(0, { damping: 9, stiffness: 170 }),
          withDelay(1500, withTiming(0, { duration: 0 }))
        ),
        -1
      )
    );
    // Runs once per member: the ceremony is keyed by profile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const tuckAway = useCallback(() => {
    if (phaseRef.current !== "out") return;
    goTo("tucking");
    clearTimers();
    setLeavesOn(false);
    cancelAnimation(sweep);
    sweep.value = SWEEP_OFF;
    nameIn.value = withTiming(1, { duration: 150 });
    details.value = withTiming(0, { duration: 200 });
    if (reduceMotion) {
      later(onTucked, 220);
      return;
    }
    // Come back round to the front by the shortest way before sliding in.
    const front = Math.round(spin.value / 360) * 360;
    spin.value = withTiming(front, { duration: 420, easing: IN_OUT });
    pitch.value = withTiming(0, { duration: 300 });
    pull.value = 0;
    stage.value = withDelay(120, withTiming(0, { duration: 760, easing: IN_OUT }));
    later(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), 850);
    enter.value = withDelay(1080, withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }));
    later(onTucked, 1360);
  }, [
    clearTimers,
    details,
    enter,
    goTo,
    later,
    nameIn,
    onTucked,
    pitch,
    pull,
    reduceMotion,
    spin,
    stage,
    sweep,
  ]);

  const walletGesture = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(ready && first && phase === "tucked")
      .activeOffsetY([-6, 6])
      .onStart(() => {
        if (freed.value) return;
        cancelAnimation(nudge);
        nudge.value = withTiming(0, { duration: 100 });
        notch.value = 0;
      })
      .onUpdate((e) => {
        if (freed.value) return;
        const raw = Math.max(0, -e.translationY);
        // Snug at first, then it gives.
        const travel = raw < 20 ? raw * 0.4 : 8 + (raw - 20) * 0.94;
        pull.value = travel;
        const step = Math.floor(travel / NOTCH);
        if (step !== notch.value) {
          notch.value = step;
          runOnJS(tick)();
        }
        if (travel >= freeAt) {
          freed.value = true;
          runOnJS(release)();
        }
      })
      .onEnd((e) => {
        if (freed.value) return;
        const flicked = e.velocityY < -650 && pull.value > 16;
        if (flicked || pull.value > freeAt * 0.4) {
          freed.value = true;
          pull.value = withTiming(freeAt, { duration: 180 }, (finished) => {
            if (finished) runOnJS(release)();
          });
          return;
        }
        pull.value = withSpring(0, { damping: 20, stiffness: 190 });
      });
    const tap = Gesture.Tap()
      .enabled(ready && first && phase === "tucked")
      .onEnd((e, success) => {
        const onWallet = e.y > walletY - 40 && e.y < walletY + layout.walletH + 20;
        if (success && onWallet) runOnJS(pullForThem)();
      });
    return Gesture.Exclusive(pan, tap);
  }, [
    first,
    freeAt,
    freed,
    layout.walletH,
    notch,
    nudge,
    phase,
    pull,
    pullForThem,
    ready,
    release,
    tick,
    walletY,
  ]);

  const { gesture: cardGesture, turnOver } = useTurning({ spin, pitch, enabled: phase === "out" });

  /** Wallet and card fade as one, or the card would show through the pocket. */
  const groupStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, enter.value * 1.6) }));
  const walletStyle = useAnimatedStyle(() => {
    const away = stage.value;
    return {
      opacity: interpolate(away, [0.35, 0.8], [1, 0], Extrapolation.CLAMP),
      transform: [
        { translateY: (1 - enter.value) * 90 + away * height * 0.42 },
        { scale: 0.94 + 0.06 * enter.value },
      ],
    };
  });
  const cardStyle = useAnimatedStyle(() => {
    const s = stage.value;
    const inWallet = (1 - enter.value) * 90 - pull.value - nudge.value;
    return {
      transform: [
        { translateY: inWallet * (1 - s) + stageTravel * s },
        { scale: 0.94 + 0.06 * enter.value },
      ],
    };
  });
  const promptStyle = useAnimatedStyle(() => ({
    opacity: enter.value * interpolate(pull.value, [0, 50], [1, 0], Extrapolation.CLAMP) * (1 - stage.value),
    transform: [{ translateY: (1 - enter.value) * 20 - pull.value * 0.25 }],
  }));
  const headingStyle = useAnimatedStyle(() => {
    const p = interpolate(details.value, [0, 0.6], [0, 1], Extrapolation.CLAMP);
    return { opacity: p, transform: [{ translateY: (1 - p) * 18 }] };
  });
  const bodyStyle = useAnimatedStyle(() => {
    const p = interpolate(details.value, [0.2, 0.8], [0, 1], Extrapolation.CLAMP);
    return { opacity: p, transform: [{ translateY: (1 - p) * 18 }] };
  });
  const actionStyle = useAnimatedStyle(() => {
    const p = interpolate(details.value, [0.4, 1], [0, 1], Extrapolation.CLAMP);
    return { opacity: p, transform: [{ translateY: (1 - p) * 18 }] };
  });

  const leafColors = useMemo(
    () => [member.colour, theme.text, theme.textSoft, "#8FB573", "#E9B44C"],
    [member.colour, theme]
  );

  if (!art) return null;

  const walletFrame = {
    left: walletX,
    top: walletY,
    width: layout.walletW,
    height: layout.walletH,
  };
  const cardLabel = [
    `${member.name}'s Huntly World membership card`,
    member.nickname,
    `Team ${theme.teamTitle}`,
    member.memberSince ? `Exploring since ${member.memberSince}` : null,
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {first && phase === "tucked" ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.prompt,
            { bottom: height - walletY + scaleW(34), paddingHorizontal: scaleW(32) },
            promptStyle,
          ]}
        >
          <ThemedText
            type="heading"
            lightColor={theme.text}
            darkColor={theme.text}
            style={[styles.centered, styles.display, { fontSize: scaleW(30), lineHeight: scaleW(38) }]}
          >
            {member.name}, this is yours
          </ThemedText>
          <ThemedText
            lightColor={theme.textSoft}
            darkColor={theme.textSoft}
            style={[styles.centered, styles.bold, { fontSize: scaleW(18), marginTop: scaleW(8) }]}
          >
            Slide your card up out of the wallet
          </ThemedText>
        </Animated.View>
      ) : null}

      <Animated.View
        style={[StyleSheet.absoluteFill, groupStyle]}
        pointerEvents="box-none"
        needsOffscreenAlphaCompositing
      >
        <Animated.View style={[styles.layer, walletFrame, walletStyle]} pointerEvents="none">
          <MembershipWalletBack
            relief={art.panel}
            theme={theme}
            layout={layout}
            light={light}
            threadColour={member.colour}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.layer,
            {
              left: walletX + layout.cardInsetX,
              top: cardRestY,
              width: layout.cardW,
              height: layout.cardH,
            },
            cardStyle,
          ]}
          pointerEvents={phase === "out" ? "auto" : "none"}
        >
          <GestureDetector gesture={cardGesture}>
            <View
              collapsable={false}
              accessible={phase === "out"}
              accessibilityRole="button"
              accessibilityLabel={cardLabel}
              accessibilityHint="Turns the card over"
              accessibilityActions={[{ name: "activate" }]}
              onAccessibilityAction={turnOver}
            >
              <MembershipCard
                front={art.front}
                back={art.back}
                theme={theme}
                layout={layout}
                light={light}
                spin={spin}
                pitch={pitch}
                nameIn={nameIn}
                sweep={sweep}
                lift={stage}
              />
            </View>
          </GestureDetector>
        </Animated.View>

        <Animated.View style={[styles.layer, walletFrame, walletStyle]} pointerEvents="none">
          <MembershipWalletPocket
            relief={art.pocket}
            theme={theme}
            layout={layout}
            light={light}
            threadColour={member.colour}
          />
        </Animated.View>
      </Animated.View>

      {/* The whole screen pulls the card: small hands overshoot the wallet. */}
      {first && phase === "tucked" ? (
        <GestureDetector gesture={walletGesture}>
          <View
            collapsable={false}
            style={StyleSheet.absoluteFill}
            accessible
            accessibilityRole="button"
            accessibilityLabel={`Open ${member.name}'s membership wallet`}
            accessibilityActions={[{ name: "activate" }]}
            onAccessibilityAction={pullForThem}
          />
        </GestureDetector>
      ) : null}

      {leavesOn ? (
        <ParticleBurst
          progress={leaves}
          originX={width / 2}
          originY={walletY + layout.walletH * 0.3}
          colors={leafColors}
        />
      ) : null}

      <View
        style={[
          styles.details,
          {
            top: cardStageY + layout.cardH + scaleW(44),
            paddingHorizontal: scaleW(32),
            paddingBottom: insets.bottom + scaleW(24),
          },
        ]}
        pointerEvents={phase === "out" ? "box-none" : "none"}
        accessibilityElementsHidden={phase !== "out"}
        importantForAccessibility={phase === "out" ? "auto" : "no-hide-descendants"}
      >
        <View>
          <Animated.View style={headingStyle}>
            <ThemedText
              type="heading"
              lightColor={theme.text}
              darkColor={theme.text}
              style={[styles.centered, styles.display, { fontSize: scaleW(28), lineHeight: scaleW(36) }]}
            >
              {first ? `Welcome to the ${theme.teamTitle}, ${member.name}!` : member.name}
            </ThemedText>
          </Animated.View>
          <Animated.View style={bodyStyle}>
            <ThemedText
              lightColor={theme.textSoft}
              darkColor={theme.textSoft}
              style={[
                styles.centered,
                styles.bold,
                { fontSize: scaleW(18), lineHeight: scaleW(26), marginTop: scaleW(10) },
              ]}
            >
              {`${theme.traits}.\nTap ${first ? "your" : "the"} card to turn it over.`}
            </ThemedText>
          </Animated.View>
        </View>
        <Animated.View style={[styles.action, actionStyle]}>
          {footer}
          <FKButton
            onDark
            label={actionLabel}
            icon={null}
            onPress={tuckAway}
            style={{ minWidth: scaleW(260) }}
            testID="membership-tuck"
          />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: "absolute" },
  centered: { textAlign: "center" },
  display: { fontFamily: FONT.display, letterSpacing: -0.6 },
  bold: { fontFamily: FONT.bodyBold },
  prompt: { position: "absolute", left: 0, right: 0 },
  details: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "space-between",
  },
  action: { alignItems: "center" },
});
