/**
 * Flat Explore card face for the binder grid: name, rarity, art window, then
 * description and found footer. components/explore/lit/cardFace.ts draws the
 * same layout for the lit card, so change the two together.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Image,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { ThemedText } from "@/components/ThemedText";
import {
  EXPLORE_CARD_BG,
  EXPLORE_CARD_BG_BY_RARITY,
  EXPLORE_CARD_ART_ASPECT,
  EXPLORE_CARD_DESIGN_WIDTH,
  EXPLORE_CARD_INK,
  EXPLORE_RARITY_COLORS,
} from "@/constants/exploreBinder";
import { FK } from "@/constants/fieldKit";
import { exploreCardFaceText } from "@/utils/exploreCardFace";

/** Retries before an image load gives up and shows "Artwork coming soon". */
const MAX_IMAGE_RETRIES = 2;
const IMAGE_RETRY_DELAY_MS = 700;

const PANEL_FILL_LOCKED = "rgba(18, 28, 22, 0.78)";
const PANEL_BORDER_LOCKED = "rgba(255,255,255,0.16)";

type Props = {
  imageUrl: string | null;
  name: string;
  rarity: string;
  description?: string;
  count?: number;
  firstCollectedAt?: string | null;
  /** Household players who own this card (All-players binder only). */
  collectedBy?: string[];
  /** When true, never show a lock — card is owned / unlocked. */
  collected: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** The card at any size with its proportions kept, for when the lit one isn't available. */
export function ExploreCardArtScaled({ width, ...card }: Props & { width: number }) {
  return (
    <View style={{ width, height: width / EXPLORE_CARD_ART_ASPECT }}>
      <View style={[styles.fullSize, { transform: [{ scale: width / EXPLORE_CARD_DESIGN_WIDTH }] }]}>
        <ExploreCardArt {...card} />
      </View>
    </View>
  );
}

export function ExploreCardArt({
  imageUrl,
  name,
  rarity,
  description = "",
  count = 0,
  firstCollectedAt = null,
  collectedBy = [],
  collected,
  compact = false,
  style,
}: Props) {
  const [failed, setFailed] = useState(false);
  /** Bumped on each retry to force the Image to remount and re-request. */
  const [retryKey, setRetryKey] = useState(0);
  const retryCountRef = useRef(0);
  const showCatalogueImage = Boolean(imageUrl?.startsWith("http")) && !failed;
  const rarityColor = EXPLORE_RARITY_COLORS[rarity] ?? "#3B82F6";
  const cardBg = collected ? (EXPLORE_CARD_BG_BY_RARITY[rarity] ?? EXPLORE_CARD_BG) : EXPLORE_CARD_BG;
  const words = exploreCardFaceText({
    name,
    rarity,
    description,
    count,
    firstCollectedAt,
    collectedBy,
    collected,
  });

  useEffect(() => {
    setFailed(false);
    setRetryKey(0);
    retryCountRef.current = 0;
  }, [imageUrl]);

  // Filtering/sorting the binder can suddenly mount dozens of these at once
  // (the grid isn't virtualized), which can burst past the device's
  // concurrent-connection limit and fail a handful of loads transiently.
  // Retry a couple of times with backoff before settling on the permanent
  // "coming soon" placeholder. Remounting via `key` is required -- simply
  // re-rendering with the same source uri won't retrigger a fresh request.
  const handleImageError = useCallback(() => {
    if (retryCountRef.current < MAX_IMAGE_RETRIES) {
      retryCountRef.current += 1;
      const attempt = retryCountRef.current;
      setTimeout(() => {
        setRetryKey((k) => k + 1);
      }, IMAGE_RETRY_DELAY_MS * attempt);
      return;
    }
    setFailed(true);
  }, []);

  return (
    <View style={[styles.frame, style]}>
      {/* stretch so the full textured bg fills the card (no corner crop) */}
      <Image
        source={cardBg}
        style={[styles.bg, !collected && styles.bgLocked]}
        resizeMode="stretch"
        fadeDuration={0}
        accessibilityIgnoresInvertColors
      />
      {/* Soft lift so the green texture reads through the chrome */}
      {collected ? <View style={styles.bgLift} pointerEvents="none" /> : null}
      {!collected ? <View style={styles.lockedScrim} pointerEvents="none" /> : null}

      <View style={styles.outerStroke} pointerEvents="none" />

      <View
        style={[
          styles.innerPad,
          compact ? styles.innerPadCompact : styles.innerPadFull,
        ]}
        pointerEvents="none"
      >
        <View
          style={[
            styles.nameBar,
            compact && styles.nameBarCompact,
            !collected && styles.nameBarLocked,
          ]}
        >
          <ThemedText
            type="heading"
            lightColor={collected ? EXPLORE_CARD_INK.text : "rgba(235,240,230,0.9)"}
            darkColor={collected ? EXPLORE_CARD_INK.text : "rgba(235,240,230,0.9)"}
            numberOfLines={1}
            style={[styles.name, compact && styles.nameCompact]}
          >
            {words.name}
          </ThemedText>
        </View>

        <View style={[styles.rarityRow, compact && styles.rarityRowCompact]}>
          <View
            style={[
              styles.rarityPill,
              compact && styles.rarityPillCompact,
              {
                backgroundColor: collected ? rarityColor : "rgba(80,95,88,0.85)",
              },
            ]}
          >
            <ThemedText
              lightColor="#FFF"
              darkColor="#FFF"
              numberOfLines={1}
              style={[styles.rarityText, compact && styles.rarityTextCompact]}
            >
              {words.rarity}
            </ThemedText>
          </View>
        </View>

        <View style={styles.artSlot}>
          <View style={[styles.artBevelOuter, compact && styles.artBevelOuterCompact]}>
            <View style={[styles.artBevelMid, compact && styles.artBevelMidCompact]}>
              <View style={[styles.artWindow, !collected && styles.artWindowLocked]}>
                {collected && showCatalogueImage ? (
                  <Image
                    key={retryKey}
                    source={{ uri: imageUrl! }}
                    style={styles.artImage}
                    resizeMode="cover"
                    fadeDuration={0}
                    onError={handleImageError}
                    accessibilityIgnoresInvertColors
                  />
                ) : (
                  <View style={[styles.placeholder, !collected && styles.placeholderLocked]}>
                    <MaterialIcons
                      name={collected ? "image" : "lock"}
                      size={compact ? 28 : 42}
                      color={collected ? "rgba(30,50,32,0.4)" : "rgba(255,255,255,0.75)"}
                    />
                    {collected && !compact ? (
                      <ThemedText
                        lightColor="rgba(30,50,32,0.5)"
                        darkColor="rgba(30,50,32,0.5)"
                        style={styles.placeholderLabel}
                      >
                        Artwork coming soon
                      </ThemedText>
                    ) : null}
                  </View>
                )}
              </View>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.descBox,
            compact && styles.descBoxCompact,
            !collected && styles.descBoxLocked,
          ]}
        >
          <ThemedText
            lightColor={collected ? EXPLORE_CARD_INK.text : "rgba(210,220,210,0.75)"}
            darkColor={collected ? EXPLORE_CARD_INK.text : "rgba(210,220,210,0.75)"}
            numberOfLines={compact ? 3 : 5}
            style={[styles.description, compact && styles.descriptionCompact]}
          >
            {words.body}
          </ThemedText>

          {collected ? (
            <>
              <View style={[styles.descRule, compact && styles.descRuleCompact]} />
              {words.collectedBy ? (
                <ThemedText
                  lightColor={EXPLORE_CARD_INK.text}
                  darkColor={EXPLORE_CARD_INK.text}
                  numberOfLines={compact ? 1 : 2}
                  style={[styles.collectedBy, compact && styles.collectedByCompact]}
                >
                  {words.collectedBy}
                </ThemedText>
              ) : null}
              <View style={styles.footerStats}>
                {words.copies ? (
                  <ThemedText
                    lightColor={EXPLORE_CARD_INK.text}
                    darkColor={EXPLORE_CARD_INK.text}
                    style={[styles.footerLeft, compact && styles.footerLeftCompact]}
                  >
                    {words.copies}
                  </ThemedText>
                ) : (
                  <View />
                )}
                {words.found ? (
                  <ThemedText
                    lightColor={EXPLORE_CARD_INK.text}
                    darkColor={EXPLORE_CARD_INK.text}
                    style={[styles.footerRight, compact && styles.footerRightCompact]}
                  >
                    {words.found}
                  </ThemedText>
                ) : null}
              </View>
            </>
          ) : null}
        </View>
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  fullSize: {
    position: "absolute",
    left: 0,
    top: 0,
    width: EXPLORE_CARD_DESIGN_WIDTH,
    height: EXPLORE_CARD_DESIGN_WIDTH / EXPLORE_CARD_ART_ASPECT,
    transformOrigin: "top left",
  },
  frame: {
    width: "100%",
    height: "100%",
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#3D6B42",
  },
  bg: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
  },
  bgLocked: {
    opacity: 0.4,
  },
  bgLift: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255, 250, 210, 0.14)",
  },
  lockedScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(5, 10, 8, 0.62)",
  },
  outerStroke: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 2,
    borderColor: FK.forest,
    borderRadius: 14,
  },
  innerPad: {
    flex: 1,
  },
  innerPadCompact: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 5,
  },
  innerPadFull: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 16,
    gap: 6,
  },
  nameBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: EXPLORE_CARD_INK.panel,
    borderWidth: 1.5,
    borderColor: EXPLORE_CARD_INK.panelEdge,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
    minHeight: 40,
  },
  nameBarCompact: {
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
    minHeight: 26,
  },
  nameBarLocked: {
    backgroundColor: PANEL_FILL_LOCKED,
    borderColor: PANEL_BORDER_LOCKED,
  },
  name: {
    flex: 1,
    fontSize: 19,
    lineHeight: 23,
    fontWeight: "900",
    letterSpacing: 0.35,
  },
  nameCompact: {
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 0.2,
    fontWeight: "900",
  },
  rarityRow: {
    alignItems: "flex-end",
    paddingRight: 2,
  },
  rarityRowCompact: {
    paddingRight: 1,
  },
  rarityPill: {
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
  },
  rarityPillCompact: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  rarityText: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
  },
  rarityTextCompact: {
    fontSize: 9,
    letterSpacing: 0.6,
    fontWeight: "900",
  },
  /** Fills leftover height so art can sit larger above a hugging desc box. */
  artSlot: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 0,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  artBevelOuter: {
    width: "86%",
    maxHeight: "100%",
    aspectRatio: 1,
    alignSelf: "center",
    backgroundColor: EXPLORE_CARD_INK.frame,
    borderWidth: 1,
    borderColor: EXPLORE_CARD_INK.frameInner,
    borderRadius: 12,
    padding: 3,
  },
  artBevelOuterCompact: {
    width: "86%",
    borderRadius: 9,
    padding: 2,
  },
  artBevelMid: {
    flex: 1,
    backgroundColor: EXPLORE_CARD_INK.frameEdge,
    borderRadius: 9,
    borderWidth: 1,
    borderTopColor: EXPLORE_CARD_INK.frame,
    borderLeftColor: EXPLORE_CARD_INK.frame,
    borderRightColor: EXPLORE_CARD_INK.frameInner,
    borderBottomColor: EXPLORE_CARD_INK.frameInner,
    padding: 2,
    overflow: "hidden",
  },
  artBevelMidCompact: {
    borderRadius: 7,
    padding: 1.5,
  },
  artWindow: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: FK.ink,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "#0A0E0C",
  },
  artWindowLocked: {
    backgroundColor: "#0A100E",
  },
  artImage: {
    width: "100%",
    height: "100%",
    // Bleed past the clip so rotateY / scale sampling doesn't fringe the photo edge.
    transform: [{ scale: 1.04 }],
  },
  placeholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: FK.moss,
  },
  placeholderLocked: {
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  placeholderLabel: {
    fontSize: 12,
    fontWeight: "800",
  },
  descBox: {
    flexGrow: 0,
    flexShrink: 0,
    backgroundColor: EXPLORE_CARD_INK.panel,
    borderWidth: 1.5,
    borderColor: EXPLORE_CARD_INK.panelEdge,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingTop: 8,
    paddingBottom: 9,
    gap: 4,
  },
  descBoxCompact: {
    borderRadius: 9,
    paddingHorizontal: 7,
    paddingTop: 5,
    paddingBottom: 6,
    gap: 2,
  },
  descBoxLocked: {
    backgroundColor: PANEL_FILL_LOCKED,
    borderColor: PANEL_BORDER_LOCKED,
  },
  description: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "800",
  },
  descriptionCompact: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: "800",
  },
  descRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: EXPLORE_CARD_INK.panelEdge,
    marginTop: 2,
    opacity: 0.8,
  },
  descRuleCompact: {
    marginTop: 1,
  },
  collectedBy: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.2,
    marginTop: 2,
  },
  collectedByCompact: {
    fontSize: 8,
    letterSpacing: 0.1,
    marginTop: 1,
  },
  footerStats: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
  },
  footerLeft: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.6,
  },
  footerLeftCompact: {
    fontSize: 8,
    letterSpacing: 0.4,
  },
  footerRight: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.4,
  },
  footerRightCompact: {
    fontSize: 8,
    letterSpacing: 0.3,
  },
});
