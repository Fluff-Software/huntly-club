/** Explore binder rarity / category colours (Step 9). */

import { FK } from "@/constants/fieldKit";

export type ExploreCardRarity = "common" | "uncommon" | "rare" | "very_rare" | string;

export const EXPLORE_RARITY_COLORS: Record<string, string> = {
  common: "#3B82F6",
  uncommon: "#2D8A4E",
  rare: "#9B4FD1",
  very_rare: "#C4851A",
  // Limited-time event cards have no real rarity; the pill is just the event tag.
  halloween: "#E8700A",
  christmas: "#C8272D",
};

/** Native card art pixel size (explore-card-bg.png). */
export const EXPLORE_CARD_ART_WIDTH = 682;
export const EXPLORE_CARD_ART_HEIGHT = 1024;
/** width / height — keep binder + reveal frames matched to the asset. */
export const EXPLORE_CARD_ART_ASPECT = EXPLORE_CARD_ART_WIDTH / EXPLORE_CARD_ART_HEIGHT;

/** Card faces are laid out at this width and scaled to fit wherever they are shown. */
export const EXPLORE_CARD_DESIGN_WIDTH = 280;
/** Corner radius at the design width. */
export const EXPLORE_CARD_RADIUS = 14;

/** Field kit paper and cream for the card's panels and picture frame. */
export const EXPLORE_CARD_INK = {
  text: FK.ink,
  panel: "rgba(255,253,246,0.93)",
  panelEdge: "rgba(16,37,27,0.16)",
  frame: FK.sunbeam,
  frameEdge: FK.sunbeamEdge,
  frameInner: "#A8916A",
} as const;

/** width / height of the pack art. */
export const EXPLORE_PACK_ASPECT = 501 / 1024;

/** Card front by rarity; event cards have their own. */
export const EXPLORE_CARD_BG_BY_RARITY: Record<string, number> = {
  common: require("@/assets/images/explore-card-bg-common.png"),
  uncommon: require("@/assets/images/explore-card-bg-uncommon.png"),
  rare: require("@/assets/images/explore-card-bg-rare.png"),
  very_rare: require("@/assets/images/explore-card-bg-very-rare.png"),
  halloween: require("@/assets/images/explore-card-bg-halloween.png"),
  christmas: require("@/assets/images/explore-card-bg-christmas.png"),
};
/** Undiscovered cards, and any rarity without art of its own. */
export const EXPLORE_CARD_BG = require("@/assets/images/explore-card-bg.png") as number;

/** Limited-time event cards get a themed back colour. */
export const EXPLORE_CARD_BACK_BY_RARITY: Record<string, number> = {
  halloween: require("@/assets/images/explore-card-back-halloween.png"),
  christmas: require("@/assets/images/explore-card-back-christmas.png"),
};
export const EXPLORE_CARD_BACK = require("@/assets/images/explore-card-back.png") as number;
/** The wordmark, drawn on top of every back so it's identical on all of them. */
export const EXPLORE_CARD_BACK_LOGO = require("@/assets/images/explore-card-logo.png") as number;

/** Pack art by banked-pack source — keep the rip animation matched to the inventory tile. */
export const EXPLORE_PACK_ART_BY_SOURCE: Record<"stop_claim" | "trade", number> = {
  stop_claim: require("@/assets/images/explore-pack-full.png"),
  trade: require("@/assets/images/explore-pack-trade.png"),
};

/**
 * Pack art for limited-time event packs, keyed by the event slug the backend
 * sends with a banked pack. Anything not listed falls back to the source art.
 */
export const EXPLORE_PACK_ART_BY_EVENT: Record<string, number> = {
  halloween: require("@/assets/images/explore-pack-halloween.png"),
  christmas: require("@/assets/images/explore-pack-christmas.png"),
};

/** Pick the pack art for a banked pack: event art wins over source art. */
export function explorePackArt(
  source: "stop_claim" | "trade",
  eventSlug?: string | null
): number {
  return (eventSlug ? EXPLORE_PACK_ART_BY_EVENT[eventSlug] : undefined) ??
    EXPLORE_PACK_ART_BY_SOURCE[source];
}

/** Charcoal album page (half open zip-binder look). */
export const EXPLORE_BINDER_SCREEN_BG = "#0C0C0E";
export const EXPLORE_BINDER_PAGE_BG = "#161618";
export const EXPLORE_BINDER_POCKET_BG = "#1C1C1F";
export const EXPLORE_BINDER_SPINE = "#0A0A0C";
export const EXPLORE_BINDER_SEAL = "#0E0E10";
