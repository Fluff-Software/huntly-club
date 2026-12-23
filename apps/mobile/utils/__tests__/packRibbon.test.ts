import { RIBBON_STEPS, packRibbon } from "@/utils/packRibbon";

const WIDTH = 280;
const STRIP = 68;

describe("packRibbon", () => {
  it("stays attached to the pack at the tear", () => {
    const { vertices } = packRibbon(120, WIDTH, STRIP);
    expect(vertices[RIBBON_STEPS * 2]!.x).toBeCloseTo(120);
    expect(vertices[RIBBON_STEPS * 2]!.y).toBeCloseTo(0);
    expect(vertices[RIBBON_STEPS * 2 + 1]!.y).toBeCloseTo(STRIP);
  });

  it("only uses the part of the seal that has been torn", () => {
    const { textures } = packRibbon(120, WIDTH, STRIP);
    expect(Math.min(...textures.map((t) => t.x))).toBeCloseTo(0);
    expect(Math.max(...textures.map((t) => t.x))).toBeCloseTo(120);
  });

  it("lifts the free end clear of the pack", () => {
    expect(packRibbon(WIDTH, WIDTH, STRIP).vertices[1]!.y).toBeLessThan(0);
  });

  it("never folds its inner edge back over itself", () => {
    for (let front = 10; front <= WIDTH; front += 10) {
      const { vertices } = packRibbon(front, WIDTH, STRIP);
      for (let i = 0; i < RIBBON_STEPS; i++) {
        const along = (row: number) => ({
          x: vertices[i * 2 + 2 + row]!.x - vertices[i * 2 + row]!.x,
          y: vertices[i * 2 + 2 + row]!.y - vertices[i * 2 + row]!.y,
        });
        const inner = along(0);
        const outer = along(1);
        expect(inner.x * outer.x + inner.y * outer.y).toBeGreaterThan(0);
      }
    }
  });
});
