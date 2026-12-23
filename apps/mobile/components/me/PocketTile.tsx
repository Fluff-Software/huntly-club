/** A stitched pocket with something tucked inside it: one link on the Me tab. */
import React, { useMemo } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import {
  BlendMode,
  BlurMask,
  Canvas,
  FilterMode,
  Group,
  Image as SkiaImage,
  ImageShader,
  LinearGradient,
  MipmapMode,
  Path,
  Shader,
  Skia,
  TileMode,
  useImage,
  type SkImage,
  type SkPath,
} from "@shopify/react-native-skia";
import Animated, { useAnimatedStyle, useDerivedValue } from "react-native-reanimated";
import { bake, channelPaint, soften } from "@/components/lit/bake";
import { PressableScale } from "@/components/lit/PressableScale";
import type { SceneLight } from "@/components/lit/useSceneLight";
import { tilePath, tilePocketPath, type PocketCut, type TileSize } from "@/components/me/pocketShape";
import { suedeEffect } from "@/components/membership/materials";
import { stitch } from "@/components/membership/relief";
import { FK, FONT, RADIUS } from "@/constants/fieldKit";
import type { Rgb } from "@/utils/rgb";

const SAMPLING = { filter: FilterMode.Linear, mipmap: MipmapMode.None };
/** Room around the tile for its drop shadow. */
const PAD = 24;
/** Room around the art for the blur of its shadow. */
const SHADOW_PAD = 14;

export type PocketLook = {
  cut: PocketCut;
  dark: Rgb;
  pale: Rgb;
  thread: Rgb;
  /** Plain tile colour, for if the material can't be drawn. */
  flat: string;
  /** 0 suede, 1 canvas. */
  weave: number;
  art: number;
  /** Art box as fractions of the tile's height; `right` is measured from the tile's right edge. */
  artBox: { width: number; height: number; top: number; right: number };
  /** Resting angle, in degrees. */
  lean: number;
};

type Props = {
  title: string;
  sub: string;
  look: PocketLook;
  light: SceneLight;
  size: TileSize;
  onPress: () => void;
  testID: string;
};

function bakeRelief(size: TileSize, edge: SkPath, seam: SkPath): SkImage | null {
  return bake(size.width, size.height, (canvas) => {
    canvas.drawPath(edge, soften(channelPaint("raised", 1), 2.6));
    stitch(canvas, seam);
  });
}

/** The art's silhouette, blurred once at low resolution: far cheaper than blurring every frame. */
function bakeShadow(art: SkImage, width: number, height: number): SkImage | null {
  const surface = Skia.Surface.Make(Math.ceil(width + SHADOW_PAD * 2), Math.ceil(height + SHADOW_PAD * 2));
  if (!surface) return null;
  const k = Math.min(width / art.width(), height / art.height());
  const w = art.width() * k;
  const h = art.height() * k;
  const paint = Skia.Paint();
  paint.setColorFilter(Skia.ColorFilter.MakeBlend(Skia.Color("black"), BlendMode.SrcIn));
  paint.setImageFilter(Skia.ImageFilter.MakeBlur(4, 4, TileMode.Decal, null));
  surface
    .getCanvas()
    .drawImageRectOptions(
      art,
      Skia.XYWHRect(0, 0, art.width(), art.height()),
      Skia.XYWHRect(SHADOW_PAD + (width - w) / 2, SHADOW_PAD + (height - h) / 2, w, h),
      FilterMode.Linear,
      MipmapMode.None,
      paint
    );
  surface.flush();
  return surface.makeImageSnapshot();
}

export function PocketTile({ title, sub, look, light, onPress, testID, size }: Props) {
  const { width, height } = size;
  const { back, pocket, backRelief, pocketRelief } = useMemo(() => {
    const cut = look.cut;
    return {
      back: tilePath(size),
      pocket: tilePocketPath(size, cut),
      backRelief: bakeRelief(size, tilePath(size, 2.5), tilePath(size, 7)),
      pocketRelief: bakeRelief(size, tilePocketPath(size, cut, 2.5), tilePocketPath(size, cut, 8)),
    };
  }, [size, look.cut]);

  const uniforms = useDerivedValue(() => ({
    size: [width, height],
    light: [light.x.value, light.y.value],
    dark: look.dark,
    pale: look.pale,
    thread: look.thread,
    weave: look.weave,
  }));

  const box = {
    position: "absolute" as const,
    width: look.artBox.width * height,
    height: look.artBox.height * height,
    top: look.artBox.top * height,
    left: width - (look.artBox.right + look.artBox.width) * height,
  };
  const art = useImage(look.art);
  const shadow = useMemo(
    () => (art ? bakeShadow(art, box.width, box.height) : null),
    [art, box.width, box.height]
  );
  const { lean } = look;
  // The art stands proud of the tile, so it slides against it as the phone tilts.
  // No rotateY: iOS would sort it in depth with the pocket and cut it in half.
  const artStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: light.x.value * 4.5 },
      { translateY: light.y.value * 2.5 },
      { rotateZ: `${lean + light.x.value * 2}deg` },
    ],
  }));
  const shadowTransform = useDerivedValue(() => [
    { translateX: 4 - light.x.value * 5 },
    { translateY: 7 - light.y.value * 4 },
    { rotate: ((lean + light.x.value * 2) * Math.PI) / 180 },
  ]);

  const suede = (relief: SkImage) => (
    <Shader source={suedeEffect} uniforms={uniforms}>
      <ImageShader image={relief} fit="fill" rect={{ x: 0, y: 0, width, height }} sampling={SAMPLING} />
    </Shader>
  );
  const lit = backRelief && pocketRelief;
  // Sized to the pocket, so the words stay clear of the seam on small phones.
  const titleSize = Math.min(26, height * 0.106);
  const subSize = Math.max(12, titleSize * 0.69);

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      testID={testID}
      style={{ width, height, borderRadius: RADIUS.lg, backgroundColor: lit ? undefined : look.flat }}
    >
      {backRelief ? (
        <Canvas style={canvasStyle(size)} pointerEvents="none">
          <Group transform={[{ translateX: PAD }, { translateY: PAD }]}>
            <Group transform={[{ translateY: 7 }]}>
              <Path path={back} color="rgba(16,37,27,0.38)">
                <BlurMask blur={8} style="normal" />
              </Path>
            </Group>
            <Path path={back}>{suede(backRelief)}</Path>
            {/* The lining falls into shade towards the pocket. */}
            <Path path={back}>
              <LinearGradient
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: height * 0.6 }}
                colors={["rgba(0,0,0,0.16)", "rgba(0,0,0,0.5)"]}
              />
            </Path>
            {shadow ? (
              <Group clip={back}>
                <Group
                  transform={shadowTransform}
                  origin={{ x: box.left + box.width / 2, y: box.top + box.height / 2 }}
                  opacity={0.6}
                >
                  <SkiaImage
                    image={shadow}
                    x={box.left - SHADOW_PAD}
                    y={box.top - SHADOW_PAD}
                    width={shadow.width()}
                    height={shadow.height()}
                  />
                </Group>
              </Group>
            ) : null}
          </Group>
        </Canvas>
      ) : null}

      <Animated.View style={[box, artStyle]} pointerEvents="none">
        <Image source={look.art} style={styles.art} resizeMode="contain" />
      </Animated.View>

      {pocketRelief ? (
        <Canvas style={canvasStyle(size)} pointerEvents="none">
          <Group transform={[{ translateX: PAD }, { translateY: PAD }]}>
            {/* Shadow the pocket casts on whatever is inside it. */}
            <Group clip={back}>
              <Group transform={[{ translateY: -3 }]}>
                <Path path={pocket} color="rgba(0,0,0,0.5)">
                  <BlurMask blur={4.5} style="normal" />
                </Path>
              </Group>
            </Group>
            <Group clip={back}>
              <Path path={pocket}>{suede(pocketRelief)}</Path>
            </Group>
          </Group>
        </Canvas>
      ) : null}

      <View style={styles.text} pointerEvents="none">
        <Text
          style={[styles.title, { fontSize: titleSize, lineHeight: titleSize * 1.18 }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.1}
        >
          {title}
        </Text>
        <Text
          style={[styles.sub, { fontSize: subSize, lineHeight: subSize * 1.25 }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.1}
        >
          {sub}
        </Text>
      </View>
    </PressableScale>
  );
}

const canvasStyle = ({ width, height }: TileSize) => ({
  position: "absolute" as const,
  left: -PAD,
  top: -PAD,
  width: width + PAD * 2,
  height: height + PAD * 2,
});

const styles = StyleSheet.create({
  art: { width: "100%", height: "100%" },
  text: { position: "absolute", left: 18, right: 14, bottom: 16 },
  title: {
    fontFamily: FONT.display,
    color: FK.white,
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  sub: {
    fontFamily: FONT.displayBold,
    color: "rgba(255,255,255,0.92)",
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});
