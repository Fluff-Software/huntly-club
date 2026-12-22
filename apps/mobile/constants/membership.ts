/** Look and copy for the Explorers' Club membership wallet and card, per team. */
import { hexToRgb, type Rgb } from "@/utils/rgb";

export type MembershipTheme = {
  teamTitle: string;
  /** From the "Choose your team" screen, so the card repeats the promise the player picked. */
  traits: string;
  badge: number;
  /** Full-screen backdrop, dark to light. */
  stageDark: string;
  stageGlow: string;
  suedeDark: Rgb;
  suedeLight: Rgb;
  cardTop: Rgb;
  cardBottom: Rgb;
  /** Letterpress ink. */
  ink: Rgb;
  /** Tints for text that sits on the backdrop. */
  text: string;
  textSoft: string;
};

const THEMES: Record<"bears" | "foxes" | "otters", MembershipTheme> = {
  bears: {
    teamTitle: "Bears",
    traits: "Brave, kind and curious",
    badge: require("@/assets/images/bears-badge.png"),
    stageDark: "#190C09",
    stageGlow: "#63301B",
    suedeDark: hexToRgb("#8F4A22"),
    suedeLight: hexToRgb("#C4763C"),
    cardTop: hexToRgb("#FFE9CF"),
    cardBottom: hexToRgb("#EDA765"),
    ink: hexToRgb("#8A3E14"),
    text: "#FFF3E6",
    textSoft: "#EBC7A8",
    },
  foxes: {
    teamTitle: "Foxes",
    traits: "Quick, creative and clever",
    badge: require("@/assets/images/foxes-badge.png"),
    stageDark: "#060E1C",
    stageGlow: "#1C4276",
    suedeDark: hexToRgb("#27548C"),
    suedeLight: hexToRgb("#5088C2"),
    cardTop: hexToRgb("#E6F3FF"),
    cardBottom: hexToRgb("#84B7E6"),
    ink: hexToRgb("#1B4684"),
    text: "#F0F7FF",
    textSoft: "#B4D1EE",
    },
  otters: {
    teamTitle: "Otters",
    traits: "Playful, observant and adventurous",
    badge: require("@/assets/images/otters-badge.png"),
    stageDark: "#0B1208",
    stageGlow: "#3A5321",
    suedeDark: hexToRgb("#506526"),
    suedeLight: hexToRgb("#859A45"),
    cardTop: hexToRgb("#F6F6D6"),
    cardBottom: hexToRgb("#BCC668"),
    ink: hexToRgb("#3F5A1E"),
    text: "#F8FAE9",
    textSoft: "#CDD9A8",
    },
};

export function getMembershipTheme(teamName: string | null | undefined): MembershipTheme {
  const key = teamName?.trim().toLowerCase();
  return key === "foxes" || key === "otters" ? THEMES[key] : THEMES.bears;
}
