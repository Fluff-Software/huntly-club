/** Outlines for the Me tab's pocket tiles, in points. */
import { Skia, type SkPath } from "@shopify/react-native-skia";
import { RADIUS } from "@/constants/fieldKit";

export type PocketCut = "notch" | "scoop" | "sweep" | "slant";
export type TileSize = { width: number; height: number };

const bump = (t: number, at: number, spread: number) => Math.exp(-(((t - at) / spread) ** 2));
const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

/** Height of the pocket's opening as a fraction of the tile, left (0) to right (1). */
const OPENING: Record<PocketCut, (t: number) => number> = {
  notch: (t) => 0.54 + 0.075 * bump(t, 0.5, 0.13),
  scoop: (t) => 0.5 + 0.09 * Math.sin(Math.PI * t),
  // Climbs the right-hand side, over the cropped edge of the journal art.
  sweep: (t) => 0.57 - 0.5 * smooth((t - 0.7) / 0.27),
  slant: (t) => 0.61 - 0.11 * smooth(t),
};

export function tilePath({ width, height }: TileSize, inset = 0): SkPath {
  const radius = RADIUS.lg - inset * 0.8;
  const path = Skia.Path.Make();
  path.addRRect(
    Skia.RRectXY(Skia.XYWHRect(inset, inset, width - inset * 2, height - inset * 2), radius, radius)
  );
  return path;
}

export function tilePocketPath(size: TileSize, cut: PocketCut, inset = 0): SkPath {
  const { width: w, height: h } = size;
  const radius = RADIUS.lg - inset * 0.8;
  const steps = 64;
  const path = Skia.Path.Make();
  for (let i = 0; i <= steps; i++) {
    const x = inset + ((w - inset * 2) * i) / steps;
    const y = OPENING[cut](x / w) * h + inset;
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
