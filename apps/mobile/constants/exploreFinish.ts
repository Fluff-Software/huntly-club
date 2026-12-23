/** How each rarity is printed (foil, sparkle) and how loudly its reveal plays. */
import type { ParticleKind } from "@/components/lit/ParticleBurst";
import { FK } from "@/constants/fieldKit";
import { hexToRgb, type Rgb } from "@/utils/rgb";

export type ExploreFinish = {
  /** 0–1 strength of the foil in the card's border and background. */
  foil: number;
  /** 0 is a full rainbow, 1 is foil in `tint` only. */
  tinting: number;
  tint: Rgb;
  /** 0–1 density and brightness of glitter that catches the light. */
  spark: number;
  /** 0–1 light rays behind the card as it turns over. */
  rays: number;
  /** Face-down pause before the card turns itself over. */
  holdMs: number;
  /** Impacts as it turns; more for rarer cards. */
  beats: number;
  particles: ParticleKind | null;
  particleColors: string[];
};

/** The app's own dark surface, ink into forest, the same for every pack and card. */
export const EXPLORE_STAGE = {
  dark: hexToRgb(FK.ink),
  glow: hexToRgb(FK.forestSoft),
  /** Brighter, once a card is out. */
  lit: hexToRgb("#3A5F4B"),
} as const;

const FINISHES: Record<string, ExploreFinish> = {
  common: {
    foil: 0,
    tinting: 1,
    tint: [1, 1, 1],
    spark: 0,
    rays: 0,
    holdMs: 700,
    beats: 1,
    particles: null,
    particleColors: [],
  },
  uncommon: {
    foil: 0.4,
    tinting: 0.85,
    tint: [0.72, 1, 0.78],
    spark: 0,
    rays: 0.25,
    holdMs: 1000,
    beats: 1,
    particles: "leaf",
    particleColors: ["#8FB573", "#5E9468", FK.sunbeam],
  },
  rare: {
    foil: 0.6,
    tinting: 0.55,
    tint: [0.9, 0.82, 1],
    spark: 0.3,
    rays: 0.6,
    holdMs: 1600,
    beats: 2,
    particles: "spark",
    particleColors: [FK.sunbeam, "#C9B4EE", FK.white],
  },
  very_rare: {
    foil: 0.8,
    tinting: 0.65,
    tint: [1, 0.87, 0.58],
    spark: 0.7,
    rays: 0.8,
    holdMs: 2200,
    beats: 3,
    particles: "spark",
    particleColors: [FK.sunbeam, "#E9B44C", FK.white],
  },
  halloween: {
    foil: 0.6,
    tinting: 0.6,
    tint: [1, 0.62, 0.25],
    spark: 0.4,
    rays: 0.6,
    holdMs: 1400,
    beats: 2,
    particles: "spark",
    particleColors: [FK.sunbeam, FK.ember, "#E9B44C"],
  },
  christmas: {
    foil: 0.5,
    tinting: 0.8,
    tint: [1, 0.87, 0.6],
    spark: 0.8,
    rays: 0.6,
    holdMs: 1400,
    beats: 2,
    particles: "snow",
    particleColors: [FK.white, FK.sky, FK.sunbeam],
  },
};

export function exploreFinish(rarity: string): ExploreFinish {
  return FINISHES[rarity] ?? FINISHES.common!;
}
