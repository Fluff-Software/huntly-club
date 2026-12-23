/**
 * Opening an Explore pack: tear the seal off, slide the card out face down,
 * then it turns over.
 *
 * Tearing the seal is what collects the card (onRipComplete draws it on the
 * server); closing before that leaves the pack banked. The card sits between
 * the pack's far wall and its front, and only ever leaves upwards.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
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
import { Ionicons } from "@expo/vector-icons";
import { StatusBar, setStatusBarStyle } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ExploreCardArtScaled } from "@/components/explore/ExploreCardArt";
import { ExploreLitCard } from "@/components/explore/lit/ExploreLitCard";
import { LitPack, PACK_SPLIT, PackMouth } from "@/components/explore/lit/LitPack";
import { RevealRays } from "@/components/explore/lit/RevealRays";
import { useExploreCardFaces } from "@/components/explore/lit/useExploreCardFaces";
import { FKButton } from "@/components/fieldkit";
import { LitBackdrop } from "@/components/lit/LitBackdrop";
import { BURST_S, ParticleBurst } from "@/components/lit/ParticleBurst";
import { useSceneLight } from "@/components/lit/useSceneLight";
import { useTurning } from "@/components/lit/useTurning";
import {
  EXPLORE_CARD_ART_ASPECT,
  EXPLORE_CARD_BACK,
  EXPLORE_CARD_BACK_BY_RARITY,
  EXPLORE_PACK_ASPECT,
  explorePackArt,
} from "@/constants/exploreBinder";
import { EXPLORE_STAGE, exploreFinish } from "@/constants/exploreFinish";
import { FK, FONT } from "@/constants/fieldKit";
import type { ExploreAward } from "@/types/exploreStops";
import { exploreCardFaceText } from "@/utils/exploreCardFace";

const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const SWEEP_OFF = -0.4;
/** Torn this far, the rest comes off by itself. */
const TEAR_GIVES_AT = 0.7;
/** Haptic notch spacing while the card slides, in points of travel. */
const NOTCH = 13;
/** The seal has flown clear by now. Drawing the card's faces stalls a frame or more, so it waits. */
const SEAL_CLEAR_MS = 780;
/** Longest the card waits face down for its photo to download. */
const PHOTO_WAIT_MS = 3500;
/** Longest an opened pack waits for the lit card before handing over a plain one. */
const BACK_WAIT_MS = 3000;

// iOS queues close-together impacts and Medium reads as weak on it. Android
// cancels a pulse still playing when the next lands, so its ticks are spaced out.
const IS_IOS = Platform.OS === "ios";
const TEAR_TICK = IS_IOS ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium;
const TEAR_TICK_STEP = IS_IOS ? 0.05 : 0.16;
const TEAR_TICK_GAP_MS = IS_IOS ? 45 : 140;

/**
 * sealed: waiting to be torn. claiming: torn, card being drawn.
 * peeking: the card can be slid out. facedown: out, not turned yet. shown: done.
 */
type Phase = "sealed" | "claiming" | "peeking" | "facedown" | "shown" | "error";

type Props = {
  visible: boolean;
  /** Which pack is on screen; should match the tile that was tapped. */
  pack: { source: "stop_claim" | "trade"; eventSlug?: string | null };
  /** Draws and collects the card. Called once the seal is off, and again on retry. */
  onRipComplete: () => Promise<ExploreAward>;
  onClose: () => void;
  onViewBinder: (award: ExploreAward) => void;
  /** When set with onOpenNext, the reveal offers the next pack instead of closing. */
  queueRemaining?: number;
  onOpenNext?: () => void;
  /** Labels closing a sealed pack as saving it; it is already banked either way. */
  onSaveForLater?: () => void;
};

/**
 * Memoised: re-rendering this text for unrelated state has made words go
 * missing on these buttons (intermittent, both platforms).
 */
const RevealActions = React.memo(function RevealActions({
  award,
  onViewBinder,
  onDismiss,
  queueRemaining,
  onOpenNext,
}: {
  award: ExploreAward;
  onViewBinder: (award: ExploreAward) => void;
  onDismiss: () => void;
  queueRemaining: number;
  onOpenNext?: () => void;
}) {
  const next = queueRemaining > 0 ? onOpenNext : undefined;
  const viewBinder = () => onViewBinder(award);
  return (
    <View style={styles.actions}>
      {next ? (
        <FKButton onDark label={`Open next (${queueRemaining} left)`} onPress={next} />
      ) : (
        <FKButton onDark icon={null} label="View in binder" onPress={viewBinder} />
      )}
      <View style={styles.links}>
        {next ? <FKButton onDark variant="link" label="View in binder" onPress={viewBinder} /> : null}
        <FKButton
          onDark
          variant="link"
          label={next ? "Done for now" : "Keep exploring"}
          onPress={onDismiss}
        />
      </View>
    </View>
  );
});

export function ExploreCardPackReveal(props: Props) {
  // Mounted fresh each time, so nothing has to be reset between packs.
  return props.visible ? <PackOpening {...props} /> : null;
}

function PackOpening({
  pack,
  onRipComplete,
  onClose,
  onViewBinder,
  queueRemaining = 0,
  onOpenNext,
  onSaveForLater,
}: Props) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const light = useSceneLight();

  // Pack, and the card at its two sizes: tucked inside, and on stage.
  const packW = Math.min(width * 0.72, 340, height * 0.6 * EXPLORE_PACK_ASPECT);
  const packH = packW / EXPLORE_PACK_ASPECT;
  const packX = (width - packW) / 2;
  const packY = (height - packH) / 2 - 6;
  const stageTop = insets.top + 76;
  const stageBottom = insets.bottom + 164;
  const stageH = height - stageTop - stageBottom;
  const cardW = Math.min(width * 0.82, 360, stageH * EXPLORE_CARD_ART_ASPECT);
  const cardH = cardW / EXPLORE_CARD_ART_ASPECT;
  const cardY = stageTop + (stageH - cardH) / 2;
  const tucked = (packW * 0.82) / cardW;
  const tuckedH = cardH * tucked;
  const tuckedShift = packY + packH * (PACK_SPLIT + 0.03) + tuckedH / 2 - (cardY + cardH / 2);
  const peekAt = tuckedH * 0.17;
  const freeAt = tuckedH * 0.62;

  const [phase, setPhaseState] = useState<Phase>("sealed");
  const phaseRef = useRef<Phase>("sealed");
  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);
  const [award, setAward] = useState<ExploreAward | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [packGone, setPackGone] = useState(false);
  const [burstOn, setBurstOn] = useState(false);
  const mounted = useRef(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
  }, []);

  const finish = exploreFinish(award?.card.rarity ?? "common");
  const faceInput = useMemo(
    () =>
      award
        ? {
            text: exploreCardFaceText({
              ...award.card,
              count: award.count,
              firstCollectedAt: award.isNew ? new Date().toISOString() : null,
              collected: true,
            }),
            rarity: award.card.rarity,
            imageUrl: award.card.imageUrl,
          }
        : null,
    [award]
  );
  const faces = useExploreCardFaces(faceInput, cardW);

  const enter = useSharedValue(0);
  const bob = useSharedValue(0);
  const torn = useSharedValue(0);
  const tornFrom = useSharedValue(0);
  const away = useSharedValue(0);
  const tick = useSharedValue(0);
  const tickAt = useSharedValue(0);
  /** Points the card has been slid up out of the pack. */
  const rise = useSharedValue(0);
  const riseFrom = useSharedValue(0);
  const nudge = useSharedValue(0);
  const freed = useSharedValue(false);
  /** 0 in the pack, 1 on stage. */
  const stage = useSharedValue(0);
  const spin = useSharedValue(180);
  const pitch = useSharedValue(0);
  const sweep = useSharedValue(SWEEP_OFF);
  const glow = useSharedValue(0);
  const rays = useSharedValue(0);
  const burst = useSharedValue(0);
  const details = useSharedValue(0);

  // Android's Modal has its own window and resets the status bar style, on
  // opening and again as the reveal changes, so it is put back each time.
  useEffect(() => {
    setStatusBarStyle("light");
  }, [phase]);

  useEffect(() => {
    if (reduceMotion) {
      enter.value = withTiming(1, { duration: 200 });
      return;
    }
    enter.value = withSpring(1, { damping: 15, stiffness: 130, mass: 0.9 });
    bob.value = withRepeat(
      withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [bob, enter, reduceMotion]);

  const tearTick = useCallback(() => void Haptics.impactAsync(TEAR_TICK), []);
  const slideTick = useCallback(() => void Haptics.selectionAsync(), []);

  const claim = useCallback(async (settleMs = 0) => {
    setClaimError(null);
    setPhase("claiming");
    try {
      const [drawn] = await Promise.all([
        onRipComplete(),
        new Promise((resolve) => setTimeout(resolve, settleMs)),
      ]);
      if (mounted.current) setAward(drawn);
    } catch (err: unknown) {
      if (!mounted.current) return;
      setClaimError(
        err instanceof Error ? err.message : "Couldn’t collect this card. Please try again."
      );
      setPackGone(true);
      setPhase("error");
    }
  }, [onRipComplete, setPhase]);

  /** The seal comes right off and the card is drawn. */
  const tearOpen = useCallback(() => {
    if (phaseRef.current !== "sealed") return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    cancelAnimation(bob);
    bob.value = withTiming(0, { duration: 200 });
    const rest = 260 * (1 - Math.min(1, torn.value)) + 60;
    torn.value = withTiming(1, { duration: rest, easing: Easing.out(Easing.quad) });
    away.value = withDelay(rest * 0.6, withTiming(1, { duration: 620, easing: Easing.out(Easing.quad) }));
    void claim(SEAL_CLEAR_MS);
  }, [away, bob, claim, torn]);

  /** A tap lifts the corner of the seal, to show what to do. */
  const showHow = useCallback(() => {
    if (phaseRef.current !== "sealed" || reduceMotion || torn.value > 0.02) return;
    slideTick();
    torn.value = withSequence(
      withTiming(0.2, { duration: 380, easing: OUT }),
      withDelay(160, withSpring(0, { damping: 18, stiffness: 140 }))
    );
  }, [reduceMotion, slideTick, torn]);

  const [backLate, setBackLate] = useState(false);
  useEffect(() => {
    if (!award || faces.back) return;
    const timer = setTimeout(() => setBackLate(true), BACK_WAIT_MS);
    return () => clearTimeout(timer);
  }, [award, faces.back]);

  // Card drawn and its back is ready: it pushes up out of the open pack.
  useEffect(() => {
    if (!award || !(faces.back || backLate) || phaseRef.current !== "claiming") return;
    const timer = setTimeout(
      () => {
        setPhase("peeking");
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        rise.value = withSpring(peekAt, { damping: 13, stiffness: 150 });
        glow.value = withTiming(0.45, { duration: 900 });
        if (reduceMotion) return;
        nudge.value = withDelay(
          1700,
          withRepeat(
            withSequence(
              withTiming(14, { duration: 380, easing: OUT }),
              withSpring(0, { damping: 9, stiffness: 170 }),
              withDelay(1300, withTiming(0, { duration: 0 }))
            ),
            -1
          )
        );
      },
      reduceMotion ? 150 : 200
    );
    return () => clearTimeout(timer);
  }, [award, backLate, faces.back, glow, nudge, peekAt, reduceMotion, rise, setPhase]);

  /** Clear of the pack: the pack drops away and the card comes forward, face down. */
  const release = useCallback(() => {
    if (phaseRef.current !== "peeking") return;
    setPhase("facedown");
    cancelAnimation(nudge);
    nudge.value = withTiming(0, { duration: 120 });
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    stage.value = withTiming(1, { duration: reduceMotion ? 260 : 820, easing: OUT });
    glow.value = withTiming(0.75, { duration: 900 });
    later(() => setPackGone(true), 900);
  }, [glow, later, nudge, reduceMotion, setPhase, stage]);

  const slideForThem = useCallback(() => {
    if (phaseRef.current !== "peeking" || freed.value) return;
    freed.value = true;
    cancelAnimation(nudge);
    rise.value = withTiming(
      freeAt,
      { duration: reduceMotion ? 0 : 280, easing: Easing.in(Easing.quad) },
      (finished) => {
        if (finished) runOnJS(release)();
      }
    );
  }, [freeAt, freed, nudge, reduceMotion, release, rise]);

  const turnUp = useCallback(() => {
    if (phaseRef.current !== "facedown") return;
    setPhase("shown");
    const turnMs = reduceMotion ? 0 : 950;
    spin.value = withTiming(360, { duration: turnMs, easing: Easing.bezier(0.5, 0, 0.15, 1) });
    glow.value = withTiming(1, { duration: 700 });
    for (let i = 0; i < finish.beats; i++) {
      later(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), i * 110);
    }
    later(() => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (reduceMotion || !finish.particles) return;
      setBurstOn(true);
      burst.value = 0;
      burst.value = withTiming(1, { duration: BURST_S * 1000, easing: Easing.linear });
      later(() => setBurstOn(false), BURST_S * 1000 + 100);
    }, turnMs * 0.5);
    rays.value = withDelay(
      turnMs * 0.35,
      withSequence(
        withTiming(finish.rays, { duration: 500, easing: OUT }),
        withTiming(finish.rays * 0.55, { duration: 2400 })
      )
    );
    details.value = withDelay(turnMs * 0.8, withTiming(1, { duration: 700, easing: OUT }));
    if (reduceMotion) return;
    sweep.value = withDelay(
      turnMs * 0.75,
      withRepeat(
        withSequence(
          withTiming(1.7, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
          withDelay(4800, withTiming(SWEEP_OFF, { duration: 0 }))
        ),
        -1
      )
    );
  }, [burst, details, finish, glow, later, rays, reduceMotion, setPhase, spin, sweep]);

  // Held face down a moment, longer for rarer cards, and until the photo is in.
  const [heldLongEnough, setHeldLongEnough] = useState(false);
  const [waitedEnough, setWaitedEnough] = useState(false);
  useEffect(() => {
    if (phase !== "facedown") return;
    const hold = setTimeout(() => setHeldLongEnough(true), 650 + finish.holdMs);
    const giveUp = setTimeout(() => setWaitedEnough(true), PHOTO_WAIT_MS);
    return () => {
      clearTimeout(hold);
      clearTimeout(giveUp);
    };
  }, [phase, finish.holdMs]);
  useEffect(() => {
    if (phase === "facedown" && ((heldLongEnough && faces.ready) || waitedEnough)) turnUp();
  }, [phase, heldLongEnough, waitedEnough, faces.ready, turnUp]);

  const tearGesture = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(phase === "sealed")
      .activeOffsetX([-8, 8])
      .onStart(() => {
        cancelAnimation(torn);
        tornFrom.value = torn.value;
        tick.value = Math.floor(torn.value / TEAR_TICK_STEP);
      })
      .onUpdate((e) => {
        // Foil doesn't un-tear: the front only ever moves on.
        const next = Math.min(1, tornFrom.value + Math.max(0, e.translationX) / (packW * 0.85));
        if (next <= torn.value) return;
        torn.value = next;
        const step = Math.floor(next / TEAR_TICK_STEP);
        if (step <= tick.value) return;
        tick.value = step;
        const now = Date.now();
        if (now - tickAt.value >= TEAR_TICK_GAP_MS) {
          tickAt.value = now;
          runOnJS(tearTick)();
        }
      })
      .onEnd((e) => {
        if (torn.value >= TEAR_GIVES_AT || (e.velocityX > 700 && torn.value > 0.15)) {
          runOnJS(tearOpen)();
        }
      });
    const tap = Gesture.Tap()
      .enabled(phase === "sealed")
      .onEnd((_e, success) => {
        if (success) runOnJS(showHow)();
      });
    return Gesture.Exclusive(pan, tap);
  }, [packW, phase, showHow, tearOpen, tearTick, tick, tickAt, torn, tornFrom]);

  const slideGesture = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(phase === "peeking")
      .activeOffsetY([-6, 6])
      .onStart(() => {
        if (freed.value) return;
        cancelAnimation(nudge);
        cancelAnimation(rise);
        nudge.value = withTiming(0, { duration: 100 });
        riseFrom.value = rise.value;
        tick.value = Math.floor(rise.value / NOTCH);
      })
      .onUpdate((e) => {
        if (freed.value) return;
        const travel = Math.max(peekAt * 0.5, riseFrom.value - e.translationY);
        rise.value = travel;
        const step = Math.floor(travel / NOTCH);
        if (step !== tick.value) {
          tick.value = step;
          runOnJS(slideTick)();
        }
        if (travel >= freeAt) {
          freed.value = true;
          runOnJS(release)();
        }
      })
      .onEnd((e) => {
        if (freed.value) return;
        if (e.velocityY < -600 || rise.value > (peekAt + freeAt) / 2) runOnJS(slideForThem)();
        else rise.value = withSpring(peekAt, { damping: 18, stiffness: 180 });
      });
    const tap = Gesture.Tap()
      .enabled(phase === "peeking")
      .onEnd((_e, success) => {
        if (success) runOnJS(slideForThem)();
      });
    return Gesture.Exclusive(pan, tap);
  }, [freeAt, freed, nudge, peekAt, phase, release, rise, riseFrom, slideForThem, slideTick, tick]);

  const { gesture: turnGesture, turnOver } = useTurning({ spin, pitch, enabled: phase === "shown" });
  /** Impatient fingers can turn it early, once there is a face to see. */
  const earlyTurn = useMemo(
    () =>
      Gesture.Tap()
        .enabled(phase === "facedown" && faces.ready)
        .onEnd((_e, success) => {
          if (success) runOnJS(turnUp)();
        }),
    [faces.ready, phase, turnUp]
  );
  const cardGesture = useMemo(
    () => Gesture.Exclusive(earlyTurn, turnGesture),
    [earlyTurn, turnGesture]
  );

  const groupStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, enter.value * 1.8) }));
  const packStyle = useAnimatedStyle(() => ({
    opacity: interpolate(stage.value, [0.3, 0.75], [1, 0], Extrapolation.CLAMP),
    transform: [
      { translateY: (1 - enter.value) * 130 + (bob.value - 0.5) * 8 + stage.value * height * 0.45 },
      { rotate: `${stage.value * -7}deg` },
      { scale: 0.86 + 0.14 * enter.value },
    ],
  }));
  const cardStyle = useAnimatedStyle(() => {
    const s = stage.value;
    return {
      transform: [
        { translateY: (1 - s) * (tuckedShift - rise.value - nudge.value) },
        { scale: tucked + (1 - tucked) * s },
      ],
    };
  });
  const badgeStyle = useAnimatedStyle(() => ({
    opacity: details.value,
    transform: [{ translateY: (1 - details.value) * 14 }, { scale: 0.9 + 0.1 * details.value }],
  }));
  const actionsStyle = useAnimatedStyle(() => {
    const p = interpolate(details.value, [0.3, 1], [0, 1], Extrapolation.CLAMP);
    return { opacity: p, transform: [{ translateY: (1 - p) * 18 }] };
  });

  const packFrame = { left: packX, top: packY, width: packW, height: packH };
  const showPack = !packGone;
  const shown = phase === "shown";
  const surface = phase === "sealed" ? tearGesture : slideGesture;

  return (
    <Modal visible animationType="fade" transparent statusBarTranslucent onRequestClose={onClose}>
      <StatusBar style="light" />
      <GestureHandlerRootView style={styles.root}>
        <LitBackdrop
          light={light}
          dark={EXPLORE_STAGE.dark}
          glow={EXPLORE_STAGE.glow}
          toGlow={EXPLORE_STAGE.lit}
          mix={glow}
        />
        {finish.rays > 0 ? (
          <RevealRays light={light} centreY={cardY + cardH / 2} amount={rays} colour={finish.tint} />
        ) : null}

        {phase !== "error" ? (
          <Animated.View
            style={[StyleSheet.absoluteFill, groupStyle]}
            pointerEvents="box-none"
            needsOffscreenAlphaCompositing
          >
            {showPack ? (
              <Animated.View style={[styles.layer, packFrame, packStyle]} pointerEvents="none">
                <PackMouth width={packW} />
              </Animated.View>
            ) : null}

            {award && phase !== "claiming" ? (
              <Animated.View
                style={[
                  styles.layer,
                  { left: (width - cardW) / 2, top: cardY, width: cardW, height: cardH },
                  cardStyle,
                ]}
                pointerEvents={shown || phase === "facedown" ? "auto" : "none"}
              >
                <GestureDetector gesture={cardGesture}>
                  <View
                    collapsable={false}
                    accessible={shown}
                    accessibilityRole="button"
                    accessibilityLabel={`${award.isNew ? "New card. " : ""}${award.card.name}. ${award.card.description}`}
                    accessibilityHint="Turns the card over"
                    accessibilityActions={[{ name: "activate" }]}
                    onAccessibilityAction={turnOver}
                  >
                    <ExploreLitCard
                      width={cardW}
                      faces={waitedEnough ? { ...faces, ready: faces.front != null } : faces}
                      finish={finish}
                      light={light}
                      spin={spin}
                      pitch={pitch}
                      sweep={sweep}
                      lift={stage}
                      frontFallback={
                        waitedEnough ? (
                          <ExploreCardArtScaled
                            width={cardW}
                            {...award.card}
                            count={award.count}
                            firstCollectedAt={award.isNew ? new Date().toISOString() : null}
                            collected
                          />
                        ) : null
                      }
                      backFallback={
                        <Image
                          source={EXPLORE_CARD_BACK_BY_RARITY[award.card.rarity] ?? EXPLORE_CARD_BACK}
                          style={{ width: cardW, height: cardH, borderRadius: cardW * 0.05 }}
                        />
                      }
                    />
                  </View>
                </GestureDetector>
              </Animated.View>
            ) : null}

            {showPack ? (
              <Animated.View style={[styles.layer, packFrame, packStyle]} pointerEvents="none">
                <LitPack
                  width={packW}
                  source={explorePackArt(pack.source, pack.eventSlug)}
                  light={light}
                  tear={{ progress: torn, away }}
                  invite
                />
              </Animated.View>
            ) : null}
          </Animated.View>
        ) : null}

        {/* The whole screen tears and slides: small hands miss a thin strip. */}
        {phase === "sealed" || phase === "peeking" ? (
          <GestureDetector gesture={surface}>
            <View
              key={phase}
              collapsable={false}
              style={StyleSheet.absoluteFill}
              accessible
              accessibilityRole="button"
              accessibilityLabel={phase === "sealed" ? "Tear open the pack" : "Slide your card out"}
              accessibilityActions={[{ name: "activate" }]}
              onAccessibilityAction={phase === "sealed" ? tearOpen : slideForThem}
            />
          </GestureDetector>
        ) : null}

        {burstOn && finish.particles ? (
          <ParticleBurst
            progress={burst}
            originX={width / 2}
            originY={cardY + cardH * 0.35}
            colors={finish.particleColors}
            kind={finish.particles}
          />
        ) : null}

        {shown && award?.isNew ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.badge, { top: cardY - 48 }, badgeStyle]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Text style={styles.badgeText}>New card!</Text>
          </Animated.View>
        ) : null}

        {phase === "peeking" ? (
          <Text
            style={[styles.hint, { top: packY + packH + 14 }]}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            Slide your card out
          </Text>
        ) : null}

        {/* The pack is gone once a claim fails, so a retry needs its own spinner. */}
        {phase === "claiming" && !showPack ? (
          <View style={styles.message}>
            <ActivityIndicator color={FK.white} />
          </View>
        ) : null}

        {phase === "error" ? (
          <View style={styles.message}>
            <Text style={styles.messageText}>{claimError ?? "Couldn’t collect this card."}</Text>
            <FKButton onDark icon={null} label="Try again" onPress={() => void claim()} style={styles.wide} />
            <FKButton onDark variant="link" label="Close" onPress={onClose} />
          </View>
        ) : null}

        {shown && award ? (
          <Animated.View style={[styles.footer, { paddingBottom: insets.bottom + 16 }, actionsStyle]}>
            <RevealActions
              award={award}
              onViewBinder={onViewBinder}
              onDismiss={onClose}
              queueRemaining={queueRemaining}
              onOpenNext={onOpenNext}
            />
          </Animated.View>
        ) : null}

        {onSaveForLater && phase === "sealed" ? (
          <View style={[styles.save, { bottom: insets.bottom + 20 }]} pointerEvents="box-none">
            <FKButton onDark variant="link" label="Save for later" onPress={onSaveForLater} />
          </View>
        ) : null}

        {phase !== "claiming" ? (
          <Pressable
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={[styles.close, { top: insets.top + 12 }]}
          >
            <Ionicons name="close" size={26} color={FK.white} />
          </Pressable>
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  layer: { position: "absolute" },
  hint: {
    position: "absolute",
    left: 24,
    right: 24,
    textAlign: "center",
    fontFamily: FONT.display,
    fontSize: 22,
    lineHeight: 28,
    color: FK.white,
  },
  badge: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  badgeText: {
    fontFamily: FONT.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
    color: FK.sunbeam,
  },
  footer: { position: "absolute", left: 24, right: 24, bottom: 0, alignItems: "center" },
  actions: { width: "100%", maxWidth: 340, gap: 6 },
  links: { flexDirection: "row", justifyContent: "center", gap: 20 },
  save: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  message: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    paddingHorizontal: 28,
  },
  messageText: {
    fontFamily: FONT.bodyBold,
    fontSize: 17,
    lineHeight: 25,
    textAlign: "center",
    color: FK.white,
  },
  wide: { alignSelf: "stretch", maxWidth: 340 },
  close: {
    position: "absolute",
    right: 20,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
  },
});
