/**
 * A card out of its binder pocket: it lifts from where it was tapped, can be
 * turned and tipped, and goes back to the same pocket. Spares can be swapped
 * for a new pack from here.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  Easing,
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
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { CardRect } from "@/components/explore/BinderCardPocket";
import { ExploreCardArtScaled } from "@/components/explore/ExploreCardArt";
import { ExploreLitCard } from "@/components/explore/lit/ExploreLitCard";
import { useExploreCardFaces } from "@/components/explore/lit/useExploreCardFaces";
import { FKButton } from "@/components/fieldkit";
import { LitBackdrop } from "@/components/lit/LitBackdrop";
import { useSceneLight } from "@/components/lit/useSceneLight";
import { useTurning } from "@/components/lit/useTurning";
import { EXPLORE_CARD_ART_ASPECT } from "@/constants/exploreBinder";
import { EXPLORE_STAGE, exploreFinish } from "@/constants/exploreFinish";
import { FK, FONT } from "@/constants/fieldKit";
import type { BinderCardEntry } from "@/utils/exploreBinder";
import { exploreCardFaceText } from "@/utils/exploreCardFace";

const RETURN_MS = 340;
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);

type Props = {
  card: BinderCardEntry | null;
  /** The pocket the card came from; without it the card simply rises into view. */
  from: CardRect | null;
  onClose: () => void;
  /** Provided only when trading is eligible for this card right now. */
  onTrade?: (card: BinderCardEntry) => void;
  /** Short line above the swap button, e.g. "Mia has spares of this card." */
  tradeLabel?: string;
};

export function ExploreCardDetail(props: Props) {
  return props.card ? <OpenCard {...props} card={props.card} /> : null;
}

function OpenCard({ card, from, onClose, onTrade, tradeLabel }: Props & { card: BinderCardEntry }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const light = useSceneLight();

  const collected = card.collected || card.count > 0 || Boolean(card.firstCollectedAt);
  const canTrade = Boolean(onTrade && tradeLabel);
  const top = insets.top + 72;
  const bottom = insets.bottom + (canTrade ? 150 : 40);
  const cardWidth = Math.min(width * 0.84, 360, (height - top - bottom) * EXPLORE_CARD_ART_ASPECT);
  const cardHeight = cardWidth / EXPLORE_CARD_ART_ASPECT;
  const cardX = (width - cardWidth) / 2;
  const cardY = top + (height - top - bottom - cardHeight) / 2;

  const finish = exploreFinish(card.rarity);
  const faceInput = useMemo(
    () =>
      collected
        ? {
            text: exploreCardFaceText({ ...card, collected }),
            rarity: card.rarity,
            imageUrl: card.imageUrl,
          }
        : null,
    [card, collected]
  );
  const faces = useExploreCardFaces(faceInput, cardWidth);

  /** 0 in the pocket, 1 in front of you. */
  const out = useSharedValue(0);
  const spin = useSharedValue(0);
  const pitch = useSharedValue(0);
  const sweep = useSharedValue(-0.4);
  const { gesture, turnOver } = useTurning({ spin, pitch, enabled: collected });

  useEffect(() => {
    if (reduceMotion) {
      out.value = withTiming(1, { duration: 200 });
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    out.value = withSpring(1, { damping: 18, stiffness: 130, mass: 0.9 });
    spin.value = withSequence(
      withTiming(-16, { duration: 190, easing: Easing.out(Easing.quad) }),
      withSpring(0, { damping: 11, stiffness: 90 })
    );
    pitch.value = withSequence(
      withTiming(9, { duration: 190, easing: Easing.out(Easing.quad) }),
      withSpring(0, { damping: 11, stiffness: 90 })
    );
    if (!collected) return;
    sweep.value = withDelay(
      620,
      withRepeat(
        withSequence(
          withTiming(1.7, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
          withDelay(5200, withTiming(-0.4, { duration: 0 }))
        ),
        -1
      )
    );
    // Plays once: the view is keyed by card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [leaving, setLeaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const close = useCallback(() => {
    if (leaving) return;
    setLeaving(true);
    spin.value = withTiming(Math.round(spin.value / 360) * 360, { duration: RETURN_MS, easing: OUT });
    pitch.value = withTiming(0, { duration: RETURN_MS });
    out.value = withTiming(0, { duration: reduceMotion ? 160 : RETURN_MS, easing: IN_OUT });
    timer.current = setTimeout(onClose, reduceMotion ? 170 : RETURN_MS + 10);
  }, [leaving, onClose, out, pitch, reduceMotion, spin]);

  const flying = from != null && !reduceMotion;
  const cardStyle = useAnimatedStyle(() => {
    const t = out.value;
    if (!flying) {
      return {
        opacity: Math.min(1, t * 1.4),
        transform: [{ translateY: reduceMotion ? 0 : (1 - t) * 60 }, { scale: reduceMotion ? 1 : 0.9 + 0.1 * t }],
      };
    }
    const dx = from.x + from.width / 2 - (cardX + cardWidth / 2);
    const dy = from.y + from.height / 2 - (cardY + cardHeight / 2);
    const small = from.width / cardWidth;
    return {
      opacity: 1,
      transform: [
        { translateX: dx * (1 - t) },
        { translateY: dy * (1 - t) },
        { scale: small + (1 - small) * t },
      ],
    };
  });
  const sceneStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, out.value)) }));

  const flat = (
    <ExploreCardArtScaled
      width={cardWidth}
      imageUrl={card.imageUrl}
      name={card.name}
      rarity={card.rarity}
      description={card.description}
      count={card.count}
      firstCollectedAt={card.firstCollectedAt}
      collectedBy={card.collectedBy}
      collected={collected}
    />
  );

  return (
    <Modal visible animationType="none" transparent statusBarTranslucent onRequestClose={close}>
      <StatusBar style="light" />
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, sceneStyle]}>
          <LitBackdrop light={light} dark={EXPLORE_STAGE.dark} glow={EXPLORE_STAGE.lit} />
        </Animated.View>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessible={false}
          importantForAccessibility="no"
        />

        <Animated.View
          style={[styles.card, { left: cardX, top: cardY, width: cardWidth, height: cardHeight }, cardStyle]}
        >
          <GestureDetector gesture={gesture}>
            <View
              collapsable={false}
              accessible
              accessibilityRole={collected ? "button" : "image"}
              accessibilityLabel={
                collected ? `${card.name} card. ${card.description}` : "A card you haven’t found yet"
              }
              accessibilityHint={collected ? "Turns the card over" : undefined}
              accessibilityActions={collected ? [{ name: "activate" }] : undefined}
              onAccessibilityAction={turnOver}
            >
              <ExploreLitCard
                width={cardWidth}
                faces={faces}
                finish={finish}
                light={light}
                spin={spin}
                pitch={pitch}
                sweep={sweep}
                lift={out}
                frontFallback={flat}
              />
            </View>
          </GestureDetector>
        </Animated.View>

        <Animated.View style={[styles.closeBtn, { top: insets.top + 12 }, sceneStyle]}>
          <Pressable
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Close card"
            hitSlop={8}
            style={styles.closeInner}
          >
            <Ionicons name="close" size={26} color={FK.ink} />
          </Pressable>
        </Animated.View>

        {canTrade && onTrade ? (
          <Animated.View style={[styles.trade, { bottom: insets.bottom + 24 }, sceneStyle]}>
            <Text style={styles.tradeText}>{tradeLabel}</Text>
            <FKButton
              onDark
              label="Swap 5 for a new pack"
              icon="swap-horizontal"
              onPress={() => onTrade(card)}
              style={styles.tradeButton}
            />
          </Animated.View>
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  card: { position: "absolute" },
  closeBtn: { position: "absolute", right: 20 },
  closeInner: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: FK.paper,
  },
  trade: { position: "absolute", left: 24, right: 24, alignItems: "center" },
  tradeText: {
    fontFamily: FONT.bodyBold,
    fontSize: 16,
    lineHeight: 22,
    color: FK.white,
    textAlign: "center",
    marginBottom: 12,
  },
  tradeButton: { paddingHorizontal: 28 },
});
