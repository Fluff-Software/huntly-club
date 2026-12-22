/**
 * Bakes height/ink maps that the lit shaders read. Shapes are drawn in pure
 * red, green or blue and added together, so each channel is its own mask.
 */
import {
  BlendMode,
  BlurStyle,
  Skia,
  TextAlign,
  type SkCanvas,
  type SkColor,
  type SkImage,
  type SkPaint,
  type SkParagraph,
  type SkTypefaceFontProvider,
} from "@shopify/react-native-skia";

export const LIT_DISPLAY_FONT = "LitDisplay";
export const LIT_TEXT_FONT = "LitText";

export const LIT_FONT_SOURCES = {
  [LIT_DISPLAY_FONT]: [
    require("@expo-google-fonts/bricolage-grotesque/800ExtraBold/BricolageGrotesque_800ExtraBold.ttf"),
  ],
  [LIT_TEXT_FONT]: [
    require("@expo-google-fonts/atkinson-hyperlegible-next/700Bold/AtkinsonHyperlegibleNext_700Bold.ttf"),
  ],
};

/** 2.5x is indistinguishable from 3x once blurred, and bakes a third faster. */
const BAKE_SCALE = 2.5;

export type Channel = "raised" | "pressed" | "accent";

export function channelPaint(channel: Channel, strength = 1): SkPaint {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setBlendMode(BlendMode.Plus);
  paint.setColor(
    Float32Array.of(
      channel === "raised" ? strength : 0,
      channel === "pressed" ? strength : 0,
      channel === "accent" ? strength : 0,
      1
    )
  );
  return paint;
}

export function soften(paint: SkPaint, sigma: number): SkPaint {
  paint.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, sigma, true));
  return paint;
}

export function bake(width: number, height: number, draw: (canvas: SkCanvas) => void): SkImage | null {
  const surface = Skia.Surface.Make(
    Math.ceil(width * BAKE_SCALE),
    Math.ceil(height * BAKE_SCALE)
  );
  if (!surface) return null;
  const canvas = surface.getCanvas();
  canvas.clear(Skia.Color("black"));
  canvas.scale(BAKE_SCALE, BAKE_SCALE);
  draw(canvas);
  surface.flush();
  return surface.makeImageSnapshot();
}

export type TextOptions = {
  x: number;
  /** Baseline-ish bottom of the text box. */
  bottom: number;
  size: number;
  minSize?: number;
  maxWidth: number;
  font?: string;
  channel?: Channel;
  strength?: number;
  /** Prints in this colour instead of marking a relief channel. */
  ink?: SkColor;
  spacing?: number;
  align?: "left" | "center" | "right";
  /** More than one line keeps `size` and wraps; `bottom` is still the bottom of the block. */
  maxLines?: number;
  lineHeight?: number;
};

const ALIGN = { left: TextAlign.Left, center: TextAlign.Center, right: TextAlign.Right };

/**
 * Paragraphs rather than plain glyph runs, so names in scripts the brand font
 * doesn't cover fall back to a system font instead of printing empty boxes.
 */
export function layoutText(
  fonts: SkTypefaceFontProvider,
  text: string,
  options: Omit<TextOptions, "x" | "bottom">
): SkParagraph {
  const {
    size,
    minSize = size,
    maxWidth,
    font = LIT_DISPLAY_FONT,
    channel = "pressed",
    strength = 1,
    ink,
    spacing = 0,
    align = "left",
    maxLines = 1,
    lineHeight,
  } = options;

  const color =
    ink ??
    Float32Array.of(
      channel === "raised" ? strength : 0,
      channel === "pressed" ? strength : 0,
      channel === "accent" ? strength : 0,
      1
    );
  const build = (fontSize: number) => {
    const paragraph = Skia.ParagraphBuilder.Make(
      { maxLines, ellipsis: "…", textAlign: ALIGN[align] },
      fonts
    )
      .pushStyle({
        fontFamilies: [font],
        fontSize,
        letterSpacing: spacing,
        color,
        ...(lineHeight ? { heightMultiplier: lineHeight } : null),
      })
      .addText(text)
      .build();
    paragraph.layout(maxWidth);
    return paragraph;
  };

  const paragraph = build(size);
  if (maxLines > 1) return paragraph;
  // Measure unconstrained: once laid out at maxWidth the text is already cut.
  paragraph.layout(10_000);
  const natural = paragraph.getLongestLine();
  return build(natural > maxWidth ? Math.max(minSize, (size * maxWidth * 0.98) / natural) : size);
}

export function pressText(
  canvas: SkCanvas,
  fonts: SkTypefaceFontProvider,
  text: string,
  options: TextOptions
): number {
  const paragraph = layoutText(fonts, text, options);
  const layer = Skia.Paint();
  if (!options.ink) layer.setBlendMode(BlendMode.Plus);
  canvas.saveLayer(layer);
  paragraph.paint(canvas, options.x, options.bottom - paragraph.getHeight());
  canvas.restore();
  return paragraph.getHeight();
}
