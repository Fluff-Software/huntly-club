/** Leaves, sparks or snow thrown up as a card comes free. Ballistic, one shot, no loop. */
import React, { useMemo } from "react";
import { StyleSheet } from "react-native";
import { Canvas, Group, Path, Skia } from "@shopify/react-native-skia";
import { useDerivedValue, type SharedValue } from "react-native-reanimated";

const COUNT = 22;
/** Seconds of flight that `progress` 0–1 covers. */
export const BURST_S = 2.6;

export type ParticleKind = "leaf" | "spark" | "snow";

const path = (svg: string) => Skia.Path.MakeFromSVGString(svg)!;
const SHAPES: Record<ParticleKind, { fill?: ReturnType<typeof path>; line?: ReturnType<typeof path> }> = {
  leaf: { fill: path("M0 -9 C6 -5 6 4 0 9 C-6 4 -6 -5 0 -9 Z"), line: path("M0 -6 L0 8") },
  spark: { fill: path("M0 -9 Q1 -1 7 0 Q1 1 0 9 Q-1 1 -7 0 Q-1 -1 0 -9 Z") },
  snow: {
    line: path(
      "M0 -8 L0 8 M-6.9 -4 L6.9 4 M-6.9 4 L6.9 -4 M-2 -7 L0 -5 L2 -7 M-2 7 L0 5 L2 7 M-7.1 -1.6 L-4.4 -2.5 L-5.1 -5.2 M7.1 1.6 L4.4 2.5 L5.1 5.2 M-7.1 1.6 L-4.4 2.5 L-5.1 5.2 M7.1 -1.6 L4.4 -2.5 L5.1 -5.2"
    ),
  },
};

type LeafSpec = {
  vx: number;
  vy: number;
  turn: number;
  flutter: number;
  scale: number;
  color: string;
};

function scatter(i: number, salt: number): number {
  const v = Math.sin((i + 1) * salt) * 43758.5453;
  return v - Math.floor(v);
}

function buildLeaves(colors: string[]): LeafSpec[] {
  return Array.from({ length: COUNT }, (_, i) => {
    // Fixed scatter: the same burst every time, with no visible rows.
    const a = scatter(i, 12.9898);
    const b = scatter(i, 78.233);
    return {
      vx: (a - 0.5) * 520,
      vy: -(330 + b * 330),
      turn: (a - 0.5) * 7,
      flutter: 2.4 + b * 3,
      scale: 0.7 + scatter(i, 39.425) * 0.8,
      color: colors[i % colors.length]!,
    };
  });
}

type Props = {
  progress: SharedValue<number>;
  originX: number;
  originY: number;
  colors: string[];
  kind?: ParticleKind;
};

export function ParticleBurst({ progress, originX, originY, colors, kind = "leaf" }: Props) {
  const leaves = useMemo(() => buildLeaves(colors), [colors]);
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      {leaves.map((leaf, i) => (
        <Leaf key={i} leaf={leaf} kind={kind} progress={progress} originX={originX} originY={originY} />
      ))}
    </Canvas>
  );
}

function Leaf({
  leaf,
  kind,
  progress,
  originX,
  originY,
}: Omit<Props, "colors" | "kind"> & { leaf: LeafSpec; kind: ParticleKind }) {
  const shape = SHAPES[kind];
  const transform = useDerivedValue(() => {
    const t = progress.value * BURST_S;
    // Air drag eats the launch speed, then gravity settles to a drift.
    const drag = (1 - Math.exp(-2.1 * t)) / 2.1;
    return [
      { translateX: originX + leaf.vx * drag + Math.sin(t * leaf.flutter) * 12 * t },
      { translateY: originY + leaf.vy * drag * 1.5 + 95 * t * t },
      { rotate: leaf.turn * t + Math.sin(t * leaf.flutter) * 0.5 },
      { scaleX: leaf.scale * (0.35 + 0.65 * Math.abs(Math.cos(t * leaf.flutter))) },
      { scaleY: leaf.scale },
    ];
  });
  const opacity = useDerivedValue(() => {
    const p = progress.value;
    if (p <= 0 || p >= 1) return 0;
    return Math.min(1, p / 0.04) * Math.min(1, (1 - p) / 0.35);
  });
  return (
    <Group transform={transform} opacity={opacity}>
      {shape.fill ? <Path path={shape.fill} color={leaf.color} /> : null}
      {shape.line ? (
        <Path
          path={shape.line}
          style="stroke"
          strokeWidth={shape.fill ? 0.8 : 1.3}
          strokeCap="round"
          color={shape.fill ? "rgba(0,0,0,0.22)" : leaf.color}
        />
      ) : null}
    </Group>
  );
}
