/** Full-screen backdrop: a pool of light that drifts and follows the scene light. */
import React from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import { Canvas, Fill, Shader } from "@shopify/react-native-skia";
import { useDerivedValue, type SharedValue } from "react-native-reanimated";
import { NOISE, compile } from "@/components/lit/shaders";
import type { SceneLight } from "@/components/lit/useSceneLight";
import type { Rgb } from "@/utils/rgb";

/** Slow-moving pool of light behind everything. */
const stageEffect = compile(`
uniform float2 size;
uniform float time;
uniform float2 focus;
uniform float3 dark;
uniform float3 glow;
${NOISE}
half4 main(float2 p) {
  float2 q = (p - focus) / size.y;
  float drift = noise(p / size.y * 2.2 + float2(time * 0.05, -time * 0.03));
  float pool = exp(-dot(q, q) * (4.2 - drift * 1.6));
  float haze = noise(p / size.y * 1.4 - float2(time * 0.02, time * 0.04)) * 0.22;
  float dither = (hash(p) - 0.5) / 160.0;
  return half4(half3(mix(dark, glow, clamp(pool * 0.85 + haze, 0.0, 1.0)) + dither), 1.0);
}
`);

type Props = {
  light: SceneLight;
  dark: Rgb;
  glow: Rgb;
  /** Second pair of colours to cross-fade to as `mix` goes 0–1. */
  toDark?: Rgb;
  toGlow?: Rgb;
  mix?: SharedValue<number>;
};

function blend(a: Rgb, b: Rgb, t: number): Rgb {
  "worklet";
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function LitBackdrop({ light, dark, glow, toDark = dark, toGlow = glow, mix }: Props) {
  const { width, height } = useWindowDimensions();
  const uniforms = useDerivedValue(() => {
    const t = mix ? mix.value : 0;
    return {
      size: [width, height],
      time: light.time.value,
      focus: [width * (0.5 + light.x.value * 0.12), height * 0.36],
      dark: blend(dark, toDark, t),
      glow: blend(glow, toGlow, t),
    };
  });
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Fill>
        <Shader source={stageEffect} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}
