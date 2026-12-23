/** Shape of the foil strip as it is torn off the top of an Explore pack. */

export const RIBBON_STEPS = 30;
/** How far the free end has turned once the strip is fully torn (radians). */
const FULL_CURL = 2.3;

export type RibbonPoint = { x: number; y: number };

export type Ribbon = {
  /** Top and bottom edge pairs, free end first, for a triangle strip. */
  vertices: RibbonPoint[];
  /** Where each vertex sits on the flat pack. */
  textures: RibbonPoint[];
};

/** Bend of the torn part: it has turned curl * (1 - exp(-distance / bend)) radians. */
export function ribbonBend(front: number, width: number, stripH: number): { curl: number; bend: number } {
  "worklet";
  return {
    curl: FULL_CURL * Math.min(1, (Math.max(0, front) / width) * 1.5),
    // Wider than the strip, so the inner edge never folds over itself.
    bend: Math.max(width * 0.32, stripH * 0.62 * FULL_CURL),
  };
}

/**
 * The torn part (left of `front`) lifts off the pack and curls over towards
 * the finger; at the tear itself it is still flat and attached.
 */
export function packRibbon(front: number, width: number, stripH: number): Ribbon {
  "worklet";
  const torn = Math.max(0.001, front);
  const { curl, bend } = ribbonBend(torn, width, stripH);
  const step = torn / RIBBON_STEPS;

  const vertices: RibbonPoint[] = new Array((RIBBON_STEPS + 1) * 2);
  const textures: RibbonPoint[] = new Array(vertices.length);
  let x = torn;
  let y = stripH / 2;
  for (let i = RIBBON_STEPS; i >= 0; i--) {
    const s = step * i;
    const angle = curl * (1 - Math.exp(-(torn - s) / bend));
    const half = (stripH / 2) * (1 - 0.22 * Math.sin(angle));
    vertices[i * 2] = { x: x + Math.sin(angle) * half, y: y - Math.cos(angle) * half };
    vertices[i * 2 + 1] = { x: x - Math.sin(angle) * half, y: y + Math.cos(angle) * half };
    textures[i * 2] = { x: s, y: 0 };
    textures[i * 2 + 1] = { x: s, y: stripH };
    x -= Math.cos(angle) * step;
    y -= Math.sin(angle) * step;
  }
  return { vertices, textures };
}
