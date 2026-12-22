import React from "react";
import {
  Canvas,
  FilterMode,
  ImageShader,
  MipmapMode,
  RoundedRect,
  Shader,
  type SkImage,
} from "@shopify/react-native-skia";
import { useDerivedValue, type SharedValue } from "react-native-reanimated";
import { TurningCard } from "@/components/lit/TurningCard";
import type { MembershipTheme } from "@/constants/membership";
import { CARD_RADIUS, type MembershipLayout } from "@/components/membership/layout";
import { cardEffect } from "@/components/membership/materials";
import type { SceneLight } from "@/components/lit/useSceneLight";

const SAMPLING = { filter: FilterMode.Linear, mipmap: MipmapMode.None };

type Props = {
  front: SkImage;
  back: SkImage;
  theme: MembershipTheme;
  layout: MembershipLayout;
  light: SceneLight;
  /** Degrees; 0 shows the front, 180 the back. */
  spin: SharedValue<number>;
  /** Degrees around the horizontal axis. */
  pitch: SharedValue<number>;
  /** 0–1, how much of the name has been pressed in. */
  nameIn: SharedValue<number>;
  sweep: SharedValue<number>;
  /** 0–1, how far the card is off the surface; drives its shadow. */
  lift: SharedValue<number>;
};

export function MembershipCard({
  front,
  back,
  theme,
  layout,
  light,
  spin,
  pitch,
  nameIn,
  sweep,
  lift,
}: Props) {
  const { cardW, cardH } = layout;

  const uniforms = useDerivedValue(() => {
    const turn = (spin.value * Math.PI) / 180;
    return {
      size: [cardW, cardH],
      light: [light.x.value - Math.sin(turn) * 0.9, light.y.value + pitch.value / 22],
      top: theme.cardTop,
      bottom: theme.cardBottom,
      ink: theme.ink,
      nameIn: nameIn.value,
      sweep: sweep.value,
    };
  });

  const face = (relief: SkImage) => (
    <Canvas style={{ width: cardW, height: cardH }}>
      <RoundedRect x={0} y={0} width={cardW} height={cardH} r={CARD_RADIUS}>
        <Shader source={cardEffect} uniforms={uniforms}>
          <ImageShader
            image={relief}
            fit="fill"
            rect={{ x: 0, y: 0, width: cardW, height: cardH }}
            sampling={SAMPLING}
          />
        </Shader>
      </RoundedRect>
    </Canvas>
  );

  return (
    <TurningCard
      width={cardW}
      height={cardH}
      radius={CARD_RADIUS}
      front={face(front)}
      back={face(back)}
      spin={spin}
      pitch={pitch}
      lift={lift}
    />
  );
}
