import React from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import { Canvas, Fill, Shader } from "@shopify/react-native-skia";
import { useDerivedValue, type SharedValue } from "react-native-reanimated";
import { raysEffect } from "@/components/explore/lit/materials";
import type { SceneLight } from "@/components/lit/useSceneLight";
import type { Rgb } from "@/utils/rgb";

export function RevealRays({
  light,
  centreY,
  amount,
  colour,
}: {
  light: SceneLight;
  centreY: number;
  /** 0–1 */
  amount: SharedValue<number>;
  colour: Rgb;
}) {
  const { width } = useWindowDimensions();
  const uniforms = useDerivedValue(() => ({
    centre: [width / 2, centreY],
    reach: width * 1.05,
    time: light.time.value,
    amount: amount.value,
    colour,
  }));
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Fill>
        <Shader source={raysEffect} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}
