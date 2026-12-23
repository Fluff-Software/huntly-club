/** The wallet's two halves. The card is drawn between them by the caller. */
import React, { useMemo } from "react";
import {
  BlurMask,
  Canvas,
  FilterMode,
  Group,
  ImageShader,
  LinearGradient,
  MipmapMode,
  Path,
  Shader,
  type SkImage,
} from "@shopify/react-native-skia";
import { useDerivedValue } from "react-native-reanimated";
import type { MembershipTheme } from "@/constants/membership";
import { hexToRgb } from "@/utils/rgb";
import {
  backPanelPath,
  pocketPath,
  type MembershipLayout,
} from "@/components/membership/layout";
import { suedeEffect } from "@/components/membership/materials";
import type { SceneLight } from "@/components/lit/useSceneLight";

const SAMPLING = { filter: FilterMode.Linear, mipmap: MipmapMode.None };
/** Room around the wallet for its drop shadow. */
const PAD = 40;

type HalfProps = {
  relief: SkImage;
  theme: MembershipTheme;
  layout: MembershipLayout;
  light: SceneLight;
  threadColour: string;
};

function useSuedeUniforms({ theme, layout, light, threadColour }: Omit<HalfProps, "relief">) {
  const thread = useMemo(() => {
    // Lift the player's colour towards white a little so it reads as thread on any suede.
    const [r, g, b] = hexToRgb(threadColour);
    return [r * 0.72 + 0.28, g * 0.72 + 0.28, b * 0.72 + 0.28];
  }, [threadColour]);
  return useDerivedValue(() => ({
    size: [layout.walletW, layout.walletH],
    light: [light.x.value, light.y.value],
    dark: theme.suedeDark,
    pale: theme.suedeLight,
    thread,
    weave: 0,
  }));
}

function Suede({ relief, layout, uniforms }: {
  relief: SkImage;
  layout: MembershipLayout;
  uniforms: ReturnType<typeof useSuedeUniforms>;
}) {
  return (
    <Shader source={suedeEffect} uniforms={uniforms}>
      <ImageShader
        image={relief}
        fit="fill"
        rect={{ x: 0, y: 0, width: layout.walletW, height: layout.walletH }}
        sampling={SAMPLING}
      />
    </Shader>
  );
}

function canvasStyle(layout: MembershipLayout) {
  return {
    position: "absolute" as const,
    left: -PAD,
    top: -PAD,
    width: layout.walletW + PAD * 2,
    height: layout.walletH + PAD * 2,
  };
}

export function MembershipWalletBack(props: HalfProps) {
  const { relief, layout } = props;
  const uniforms = useSuedeUniforms(props);
  const path = useMemo(() => backPanelPath(layout), [layout]);
  return (
    <Canvas style={canvasStyle(layout)} pointerEvents="none">
      <Group transform={[{ translateX: PAD }, { translateY: PAD }]}>
        <Group transform={[{ translateY: 12 }]}>
          <Path path={path} color="rgba(0,0,0,0.42)">
            <BlurMask blur={13} style="normal" />
          </Path>
        </Group>
        <Path path={path}>
          <Suede relief={relief} layout={layout} uniforms={uniforms} />
        </Path>
        {/* The lining falls into shade towards the pocket. */}
        <Path path={path}>
          <LinearGradient
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: layout.walletH * 0.5 }}
            colors={["rgba(0,0,0,0.12)", "rgba(0,0,0,0.55)"]}
          />
        </Path>
      </Group>
    </Canvas>
  );
}

export function MembershipWalletPocket(props: HalfProps) {
  const { relief, layout } = props;
  const uniforms = useSuedeUniforms(props);
  const path = useMemo(() => pocketPath(layout), [layout]);
  const panel = useMemo(() => backPanelPath(layout), [layout]);
  return (
    <Canvas style={canvasStyle(layout)} pointerEvents="none">
      <Group transform={[{ translateX: PAD }, { translateY: PAD }]}>
        {/* Contact shadow the pocket lip casts on the card behind it. */}
        <Group clip={panel}>
          <Group transform={[{ translateY: -3 }]}>
            <Path path={path} color="rgba(0,0,0,0.5)">
              <BlurMask blur={4.5} style="normal" />
            </Path>
          </Group>
        </Group>
        <Path path={path}>
          <Suede relief={relief} layout={layout} uniforms={uniforms} />
        </Path>
      </Group>
    </Canvas>
  );
}
