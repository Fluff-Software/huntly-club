/** A two-sided card that turns and tips in 3D over its own shadow. */
import React from "react";
import { StyleSheet, View } from "react-native";
import { BlurMask, Canvas, RoundedRect } from "@shopify/react-native-skia";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";

const SHADOW_PAD = 48;
const PERSPECTIVE = 1100;

type Props = {
  width: number;
  height: number;
  radius: number;
  front: React.ReactNode;
  back: React.ReactNode;
  /** Degrees; 0 shows the front, 180 the back. */
  spin: SharedValue<number>;
  /** Degrees around the horizontal axis. */
  pitch: SharedValue<number>;
  /** 0–1, how far the card is off the surface; drives its shadow. */
  lift: SharedValue<number>;
};

export function TurningCard({ width, height, radius, front, back, spin, pitch, lift }: Props) {
  // Faces swap by angle: backfaceVisibility is unreliable for GPU canvases on Android.
  const frontStyle = useAnimatedStyle(() => ({
    opacity: Math.cos((spin.value * Math.PI) / 180) >= 0 ? 1 : 0,
    transform: [
      { perspective: PERSPECTIVE },
      { rotateX: `${pitch.value}deg` },
      { rotateY: `${spin.value}deg` },
    ],
  }));
  const backStyle = useAnimatedStyle(() => ({
    opacity: Math.cos((spin.value * Math.PI) / 180) < 0 ? 1 : 0,
    transform: [
      { perspective: PERSPECTIVE },
      { rotateX: `${pitch.value}deg` },
      { rotateY: `${spin.value + 180}deg` },
    ],
  }));
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: 0.25 + lift.value * 0.3,
    transform: [
      { translateY: 3 + lift.value * 20 },
      { scaleX: Math.max(0.12, Math.abs(Math.cos((spin.value * Math.PI) / 180))) },
    ],
  }));

  return (
    <View style={{ width, height }} pointerEvents="none">
      <Animated.View
        style={[
          styles.shadow,
          { width: width + SHADOW_PAD * 2, height: height + SHADOW_PAD * 2 },
          shadowStyle,
        ]}
      >
        <Canvas style={StyleSheet.absoluteFill}>
          <RoundedRect
            x={SHADOW_PAD + 6}
            y={SHADOW_PAD + 6}
            width={width - 12}
            height={height - 12}
            r={radius}
            color="black"
          >
            <BlurMask blur={15} style="normal" />
          </RoundedRect>
        </Canvas>
      </Animated.View>
      {/* Own layer: as siblings, iOS would slice the turning card through the flat shadow. */}
      <View style={StyleSheet.absoluteFill} collapsable={false}>
        <Animated.View style={[StyleSheet.absoluteFill, backStyle]}>{back}</Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, frontStyle]}>{front}</Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    position: "absolute",
    left: -SHADOW_PAD,
    top: -SHADOW_PAD,
  },
});
