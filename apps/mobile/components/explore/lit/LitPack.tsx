/**
 * An Explore pack in foil. Sealed, it is one lit surface; with `tear` its top
 * strip peels off left to right as a ribbon.
 */
import React from "react";
import { StyleSheet, View } from "react-native";
import {
  BlurMask,
  Canvas,
  FilterMode,
  Group,
  ImageShader,
  LinearGradient,
  MipmapMode,
  Path,
  Rect,
  RoundedRect,
  Shader,
  Skia,
  Vertices,
  useImage,
  vec,
  type SkImage,
} from "@shopify/react-native-skia";
import { useDerivedValue, useSharedValue, type SharedValue } from "react-native-reanimated";
import type { SceneLight } from "@/components/lit/useSceneLight";
import { packFoilEffect } from "@/components/explore/lit/materials";
import { EXPLORE_PACK_ASPECT } from "@/constants/exploreBinder";
import { packRibbon, ribbonBend } from "@/utils/packRibbon";

/** The tear runs just under the crimped seal, so the whole seal comes away. */
export const PACK_SPLIT = 117 / 1024;
/** Canvas margins. The torn strip stands up to a pack's width tall before it flies off. */
const SHADOW_PAD = { top: 26, side: 26, bottom: 26 };
const TEAR_PAD = { top: 310, side: 170, bottom: 40 };
const SAMPLING = { filter: FilterMode.Linear, mipmap: MipmapMode.Linear };

export type PackTear = {
  /** 0 sealed, 1 torn right across. */
  progress: SharedValue<number>;
  /** 0–1, the loose strip flying off. */
  away: SharedValue<number>;
};

type Props = {
  width: number;
  source: number;
  light: SceneLight;
  tear?: PackTear;
  /** Run a glint along the seal to show where to pull. */
  invite?: boolean;
};

export function LitPack({ width, source, light, tear, invite = false }: Props) {
  const art = useImage(source);
  const height = width / EXPLORE_PACK_ASPECT;
  const pad = tear ? TEAR_PAD : SHADOW_PAD;
  const sealed = useSharedValue(0);
  const progress = tear?.progress ?? sealed;

  const uniforms = useDerivedValue(() => ({
    size: [width, height],
    light: [light.x.value, light.y.value],
    time: light.time.value,
    split: height * PACK_SPLIT,
    front: progress.value * width,
    keep: 0,
    curl: 0,
    bend: 1,
    invite: invite ? Math.max(0, 1 - progress.value * 12) : 0,
  }));

  return (
    <View style={{ width, height }} pointerEvents="none">
      {art ? (
        <Canvas style={[styles.canvas, { left: -pad.side, top: -pad.top, right: -pad.side, bottom: -pad.bottom }]}>
          <Group transform={[{ translateX: pad.side }, { translateY: pad.top }]}>
            <RoundedRect
              x={width * 0.06}
              y={height * 0.14}
              width={width * 0.88}
              height={height * 0.86}
              r={14}
              color="rgba(0,0,0,0.38)"
            >
              <BlurMask blur={12} style="normal" />
            </RoundedRect>
            <Rect x={0} y={0} width={width} height={height}>
              <Shader source={packFoilEffect} uniforms={uniforms}>
                <ImageShader
                  image={art}
                  fit="fill"
                  rect={{ x: 0, y: 0, width, height }}
                  sampling={SAMPLING}
                  tx="decal"
                  ty="decal"
                />
              </Shader>
            </Rect>
            {tear ? (
              <Ribbon art={art} width={width} height={height} light={light} tear={tear} />
            ) : null}
          </Group>
        </Canvas>
      ) : null}
    </View>
  );
}

function Ribbon({
  art,
  width,
  height,
  light,
  tear,
}: {
  art: SkImage;
  width: number;
  height: number;
  light: SceneLight;
  tear: PackTear;
}) {
  // A little deeper than the split, so the jagged edge isn't cropped.
  const stripH = height * PACK_SPLIT + 6;
  const shape = useDerivedValue(() => packRibbon(tear.progress.value * width, width, stripH));
  const vertices = useDerivedValue(() => shape.value.vertices);
  const textures = useDerivedValue(() => shape.value.textures);
  const uniforms = useDerivedValue(() => ({
    size: [width, height],
    light: [light.x.value + tear.progress.value * 0.5, light.y.value],
    time: light.time.value,
    split: height * PACK_SPLIT,
    front: tear.progress.value * width,
    keep: 1,
    ...ribbonBend(tear.progress.value * width, width, stripH),
    invite: 0,
  }));
  const transform = useDerivedValue(() => {
    const t = tear.away.value;
    return [
      { translateX: width * 0.55 * t },
      { translateY: -260 * t + 330 * t * t },
      { rotate: t * 1.5 },
    ];
  });
  const opacity = useDerivedValue(() =>
    tear.progress.value <= 0.002 ? 0 : 1 - Math.max(0, (tear.away.value - 0.45) / 0.55)
  );
  return (
    <Group opacity={opacity} transform={transform} origin={vec(width * 0.9, 0)}>
      <Vertices
        vertices={vertices}
        textures={textures}
        mode="triangleStrip"
      >
        <Shader source={packFoilEffect} uniforms={uniforms}>
          <ImageShader
            image={art}
            fit="fill"
            rect={{ x: 0, y: 0, width, height }}
            sampling={SAMPLING}
            tx="decal"
            ty="decal"
          />
        </Shader>
      </Vertices>
    </Group>
  );
}

/** Inside of the opened pack: the far wall, seen just above the torn edge. */
export function PackMouth({ width }: { width: number }) {
  const height = width / EXPLORE_PACK_ASPECT;
  const y = height * PACK_SPLIT;
  const path = React.useMemo(() => {
    const p = Skia.Path.Make();
    const left = width * 0.035;
    const right = width * 0.965;
    p.moveTo(left, 40);
    for (let i = 0; i <= 40; i++) {
      p.lineTo(left + ((right - left) * i) / 40, 5 + (i % 2) * 2.2 + Math.sin(i * 1.7) * 1.4);
    }
    p.lineTo(right, 40);
    p.close();
    return p;
  }, [width]);
  return (
    <Canvas style={{ position: "absolute", left: 0, top: y - 14, width, height: 40 }} pointerEvents="none">
      <Path path={path}>
        <LinearGradient start={vec(0, 4)} end={vec(0, 26)} colors={["#C9CED2", "#5B6166", "#24282B"]} />
      </Path>
    </Canvas>
  );
}

const styles = StyleSheet.create({ canvas: { position: "absolute" } });
