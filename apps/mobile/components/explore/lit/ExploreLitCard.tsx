/** An Explore card you can turn in your hands: foil, relief and photo all answer the light. */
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
import type { SceneLight } from "@/components/lit/useSceneLight";
import type { CardFace } from "@/components/explore/lit/cardFace";
import { cardFaceEffect } from "@/components/explore/lit/materials";
import type { ExploreCardFaces } from "@/components/explore/lit/useExploreCardFaces";
import {
  EXPLORE_CARD_ART_ASPECT,
  EXPLORE_CARD_DESIGN_WIDTH,
  EXPLORE_CARD_RADIUS,
} from "@/constants/exploreBinder";
import type { ExploreFinish } from "@/constants/exploreFinish";

const SAMPLING = { filter: FilterMode.Linear, mipmap: MipmapMode.None };
const SMOOTH = { filter: FilterMode.Linear, mipmap: MipmapMode.Linear };

type Motion = {
  light: SceneLight;
  /** Degrees; 0 shows the front, 180 the back. */
  spin: SharedValue<number>;
  pitch: SharedValue<number>;
  /** One bright band crossing the card, about -0.4 to 1.7. */
  sweep: SharedValue<number>;
};

type Props = Motion & {
  width: number;
  faces: ExploreCardFaces;
  finish: ExploreFinish;
  /** 0–1, how far the card is off the surface; drives its shadow. */
  lift: SharedValue<number>;
  /** Drawn in place of a face that isn't baked yet. */
  frontFallback?: React.ReactNode;
  backFallback?: React.ReactNode;
};

export function ExploreLitCard({ width, faces, finish, lift, frontFallback, backFallback, ...motion }: Props) {
  const height = width / EXPLORE_CARD_ART_ASPECT;
  const radius = (EXPLORE_CARD_RADIUS * width) / EXPLORE_CARD_DESIGN_WIDTH;
  const face = (baked: CardFace, photo: SkImage | null) => (
    <Face
      {...motion}
      width={width}
      height={height}
      radius={radius}
      baked={baked}
      photo={photo}
      finish={finish}
    />
  );
  return (
    <TurningCard
      width={width}
      height={height}
      radius={radius}
      front={faces.front && faces.ready ? face(faces.front, faces.photo) : frontFallback}
      back={faces.back ? face(faces.back, null) : backFallback}
      spin={motion.spin}
      pitch={motion.pitch}
      lift={lift}
    />
  );
}

function Face({
  width,
  height,
  radius,
  baked,
  photo,
  finish,
  light,
  spin,
  pitch,
  sweep,
}: Motion & {
  width: number;
  height: number;
  radius: number;
  baked: CardFace;
  photo: SkImage | null;
  finish: ExploreFinish;
}) {
  const k = width / EXPLORE_CARD_DESIGN_WIDTH;
  const pane = baked.window;
  const window = pane ? [pane.x * k, pane.y * k, pane.width * k, pane.height * k] : [0, 0, 1, 1];
  const windowRadius = (pane?.radius ?? 0) * k;
  const photoIn = pane && photo ? 1 : 0;

  const uniforms = useDerivedValue(() => {
    const turn = (spin.value * Math.PI) / 180;
    return {
      size: [width, height],
      light: [light.x.value - Math.sin(turn) * 0.9, light.y.value + pitch.value / 22],
      time: light.time.value,
      window,
      windowRadius,
      photoIn,
      radius,
      foil: finish.foil,
      tinting: finish.tinting,
      tint: finish.tint,
      spark: finish.spark,
      sweep: sweep.value,
    };
  }, [width, height, window, windowRadius, photoIn, radius, finish]);

  const full = { x: 0, y: 0, width, height };
  return (
    <Canvas style={{ width, height }}>
      <RoundedRect x={0} y={0} width={width} height={height} r={radius}>
        <Shader source={cardFaceEffect} uniforms={uniforms}>
          <ImageShader image={baked.printed} fit="fill" rect={full} sampling={SAMPLING} />
          <ImageShader image={baked.relief} fit="fill" rect={full} sampling={SAMPLING} />
          <ImageShader
            image={photo ?? baked.printed}
            fit="cover"
            rect={{ x: window[0]!, y: window[1]!, width: window[2]!, height: window[3]! }}
            sampling={SMOOTH}
            tx="clamp"
            ty="clamp"
          />
        </Shader>
      </RoundedRect>
    </Canvas>
  );
}
