/** Shared geometry: every size is in points and derives from the card width. */
import { Skia, type SkPath } from "@shopify/react-native-skia";

const CARD_RATIO = 1.586;
export const CARD_RADIUS = 13;

export type MembershipLayout = {
  cardW: number;
  cardH: number;
  walletW: number;
  walletH: number;
  /** Card position while tucked in, relative to the wallet's top-left. */
  cardInsetX: number;
  cardInsetY: number;
};

export function membershipLayout(maxCardWidth: number): MembershipLayout {
  const cardW = Math.round(maxCardWidth);
  const cardH = Math.round(cardW / CARD_RATIO);
  return {
    cardW,
    cardH,
    walletW: cardW + 32,
    walletH: cardH + 34,
    cardInsetX: 16,
    cardInsetY: 14,
  };
}

/** Pocket edge: two soft hills, so the card rises out of them like a sun. */
export function pocketEdgeY(x: number, layout: MembershipLayout): number {
  const t = x / layout.walletW;
  const left = Math.exp(-Math.pow((t - 0.2) / 0.2, 2)) * 0.115;
  const right = Math.exp(-Math.pow((t - 0.82) / 0.27, 2)) * 0.075;
  return layout.walletH * (0.475 - left - right);
}

/** Pocket outline, optionally inset (used for the stitch line). */
export function pocketPath(layout: MembershipLayout, inset = 0): SkPath {
  const { walletW: w, walletH: h } = layout;
  const radius = 24 - inset * 0.7;
  const path = Skia.Path.Make();
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const x = inset + ((w - inset * 2) * i) / steps;
    const y = pocketEdgeY(x, layout) + inset;
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.lineTo(w - inset, h - inset - radius);
  path.quadTo(w - inset, h - inset, w - inset - radius, h - inset);
  path.lineTo(inset + radius, h - inset);
  path.quadTo(inset, h - inset, inset, h - inset - radius);
  path.close();
  return path;
}

export function backPanelPath(layout: MembershipLayout, inset = 0): SkPath {
  const radius = 24 - inset * 0.7;
  const path = Skia.Path.Make();
  path.addRRect(
    Skia.RRectXY(
      Skia.XYWHRect(inset, inset, layout.walletW - inset * 2, layout.walletH - inset * 2),
      radius,
      radius
    )
  );
  return path;
}
