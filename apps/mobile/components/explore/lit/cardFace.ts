/**
 * Draws an Explore card face once: the flat print, and the relief that says
 * what is raised, pressed or foiled. Layout mirrors ExploreCardArt, which
 * draws the same card in the binder grid.
 */
import {
  FilterMode,
  MipmapMode,
  PaintStyle,
  Skia,
  BlendMode,
  type SkCanvas,
  type SkImage,
  type SkPaint,
  type SkRect,
  type SkTypefaceFontProvider,
} from "@shopify/react-native-skia";
import {
  LIT_TEXT_FONT,
  bake,
  channelPaint,
  layoutText,
  pressText,
  soften,
} from "@/components/lit/bake";
import {
  EXPLORE_CARD_ART_ASPECT,
  EXPLORE_CARD_DESIGN_WIDTH as W,
  EXPLORE_CARD_INK as INK,
  EXPLORE_CARD_RADIUS,
} from "@/constants/exploreBinder";
import { FK } from "@/constants/fieldKit";
import type { ExploreCardFaceText } from "@/utils/exploreCardFace";

const H = W / EXPLORE_CARD_ART_ASPECT;
const PAD = 16;
const GAP = 6;
const INNER = W - PAD * 2;
const NAME_H = 40;
const PILL_H = 25;

export type CardFace = {
  printed: SkImage;
  relief: SkImage;
  /** The photo window in design units; null on the back. */
  window: { x: number; y: number; width: number; height: number; radius: number } | null;
};

function fill(color: string): SkPaint {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(color));
  return paint;
}

function stroked(paint: SkPaint, width: number): SkPaint {
  paint.setStyle(PaintStyle.Stroke);
  paint.setStrokeWidth(width);
  return paint;
}

const outline = (color: string, width: number) => stroked(fill(color), width);

const round = (r: SkRect, radius: number) => Skia.RRectXY(r, radius, radius);
const inset = (r: SkRect, by: number) =>
  Skia.XYWHRect(r.x + by, r.y + by, r.width - by * 2, r.height - by * 2);

function drawFitted(canvas: SkCanvas, image: SkImage, into: SkRect, paint = Skia.Paint()) {
  canvas.drawImageRectOptions(
    image,
    Skia.XYWHRect(0, 0, image.width(), image.height()),
    into,
    FilterMode.Linear,
    MipmapMode.None,
    paint
  );
}

export function bakeFront(
  width: number,
  text: ExploreCardFaceText,
  rarityColour: string,
  background: SkImage,
  fonts: SkTypefaceFontProvider,
  /** Set once the photo is known not to be coming. */
  photoMissing: boolean
): CardFace | null {
  const k = width / W;
  const ink = Skia.Color(INK.text);

  const bodyText = {
    size: 14,
    maxWidth: INNER - 22,
    font: LIT_TEXT_FONT,
    maxLines: 5,
    lineHeight: 1.36,
    ink: ink,
  };
  const bodyH = layoutText(fonts, text.body, bodyText).getHeight();
  const ownersH = text.collectedBy ? 19 : 0;
  const descH = 8 + bodyH + 9 + ownersH + 16 + 7;
  const name = Skia.XYWHRect(PAD, PAD, INNER, NAME_H);
  const desc = Skia.XYWHRect(PAD, H - PAD - descH, INNER, descH);

  const pillText = {
    size: 12,
    maxWidth: 150,
    font: LIT_TEXT_FONT,
    spacing: 1,
  };
  const pillW = layoutText(fonts, text.rarity, pillText).getLongestLine() + 24;
  const pill = Skia.XYWHRect(W - PAD - 2 - pillW, name.y + NAME_H + GAP, pillW, PILL_H);

  const slotTop = pill.y + PILL_H + GAP;
  const side = Math.min(INNER * 0.86, desc.y - GAP - slotTop);
  const frame = Skia.XYWHRect((W - side) / 2, slotTop + (desc.y - GAP - slotTop - side) / 2, side, side);
  const pane = inset(frame, 8);
  const footerBottom = desc.y + descH - 6;
  const footer = { size: 11, font: LIT_TEXT_FONT, maxWidth: INNER - 22 };
  /** Prints the words, or with a strength presses them into the relief. */
  const write = (canvas: SkCanvas, strength: number | null) => {
    const as = (colour: Float32Array, depth = 1) =>
      strength === null ? { ink: colour } : { channel: "pressed" as const, strength: strength * depth };
    pressText(canvas, fonts, text.name, {
      x: name.x + 12,
      bottom: name.y + NAME_H - 7,
      size: 19,
      minSize: 12,
      maxWidth: INNER - 24,
      spacing: 0.2,
      ...as(ink),
    });
    pressText(canvas, fonts, text.rarity, {
      ...pillText,
      x: pill.x + 2,
      bottom: pill.y + PILL_H - 5,
      maxWidth: pillW - 4,
      align: "center",
      ...as(Skia.Color("white")),
    });
    pressText(canvas, fonts, text.body, {
      ...bodyText,
      x: desc.x + 11,
      bottom: desc.y + 8 + bodyH,
      // Small type: any deeper and the shadows blur it.
      ...as(ink, 0.35),
    });
    if (text.collectedBy) {
      pressText(canvas, fonts, text.collectedBy, {
        ...footer,
        x: desc.x + 11,
        bottom: footerBottom - 17,
        ...as(ink, 0.35),
      });
    }
    if (text.copies) {
      pressText(canvas, fonts, text.copies, { ...footer, x: desc.x + 11, bottom: footerBottom, spacing: 0.5, ...as(ink, 0.35) });
    }
    if (text.found) {
      pressText(canvas, fonts, text.found, {
        ...footer,
        x: desc.x + 11,
        bottom: footerBottom,
        spacing: 0.3,
        align: "right",
        ...as(ink, 0.35),
      });
    }
  };

  const printed = bake(width, H * k, (canvas) => {
    canvas.scale(k, k);
    const card = Skia.XYWHRect(0, 0, W, H);
    drawFitted(canvas, background, card);
    canvas.drawRect(card, fill("rgba(255,250,210,0.14)"));
    canvas.drawRRect(round(inset(card, 1), EXPLORE_CARD_RADIUS), outline(FK.forest, 2));

    canvas.drawRRect(round(name, 10), fill(INK.panel));
    canvas.drawRRect(round(inset(name, 0.75), 9.5), outline(INK.panelEdge, 1.5));
    canvas.drawRRect(round(pill, 8), fill(rarityColour));
    canvas.drawRRect(round(inset(pill, 0.5), 7.5), outline("rgba(255,255,255,0.35)", 1));

    canvas.drawRRect(round(frame, 12), fill(INK.frame));
    canvas.drawRRect(round(inset(frame, 3.5), 9), fill(INK.frameEdge));
    canvas.drawRRect(round(inset(frame, 6.5), 7.5), fill(INK.frameInner));
    canvas.drawRRect(round(pane, 7), fill(photoMissing ? FK.moss : FK.ink));
    if (photoMissing) {
      pressText(canvas, fonts, "Artwork coming soon", {
        x: pane.x,
        bottom: pane.y + pane.height / 2 + 9,
        size: 13,
        maxWidth: pane.width,
        font: LIT_TEXT_FONT,
        align: "center",
        ink: Skia.Color(FK.muted),
      });
    }

    canvas.drawRRect(round(desc, 12), fill(INK.panel));
    canvas.drawRRect(round(inset(desc, 0.75), 11.5), outline(INK.panelEdge, 1.5));
    const ruleY = desc.y + 8 + bodyH + 5;
    canvas.drawLine(desc.x + 11, ruleY, desc.x + INNER - 11, ruleY, outline(INK.panelEdge, 1));
    write(canvas, null);
  });

  const relief = bake(width, H * k, (canvas) => {
    canvas.scale(k, k);
    canvas.drawRect(Skia.XYWHRect(0, 0, W, H), channelPaint("accent"));
    const blank = fill("black");
    for (const [r, radius] of [[name, 10], [desc, 12], [pill, 8], [frame, 12]] as const) {
      canvas.drawRRect(round(r, radius), blank);
    }
    // Foil on the picture frame, but not on the photo.
    canvas.drawDRRect(round(frame, 12), round(pane, 7), channelPaint("accent", 0.55));
    canvas.drawRRect(round(inset(name, 1.5), 9), soften(channelPaint("raised", 0.55), 1.1));
    canvas.drawRRect(round(inset(desc, 1.5), 11), soften(channelPaint("raised", 0.55), 1.1));
    canvas.drawRRect(round(inset(pill, 1.5), 7), soften(channelPaint("raised", 0.8), 1.2));
    canvas.drawRRect(round(inset(frame, 3.5), 9), soften(stroked(channelPaint("raised", 1), 5), 1.3));
    canvas.drawRRect(
      round(inset(Skia.XYWHRect(0, 0, W, H), 4), EXPLORE_CARD_RADIUS - 3),
      soften(stroked(channelPaint("raised", 0.7), 3.5), 1.1)
    );
    write(canvas, 0.45);
  });

  if (!printed || !relief) return null;
  return {
    printed,
    relief,
    window: { x: pane.x, y: pane.y, width: pane.width, height: pane.height, radius: 7 },
  };
}

export function bakeBack(
  width: number,
  rarityColour: string,
  background: SkImage,
  logo: SkImage
): CardFace | null {
  const k = width / W;
  const card = Skia.XYWHRect(0, 0, W, H);
  const logoW = W * 0.68;
  const logoH = (logoW * logo.height()) / logo.width();
  const logoAt = Skia.XYWHRect((W - logoW) / 2, (H - logoH) / 2, logoW, logoH);
  const border = round(inset(card, 9), 9);

  const printed = bake(width, H * k, (canvas) => {
    canvas.scale(k, k);
    drawFitted(canvas, background, card);
    canvas.drawRRect(border, outline(rarityColour, 1.6));
    drawFitted(canvas, logo, logoAt);
  });
  const relief = bake(width, H * k, (canvas) => {
    canvas.scale(k, k);
    canvas.drawRect(card, channelPaint("accent", 0.7));
    canvas.drawRRect(border, soften(stroked(channelPaint("raised", 0.9), 2.4), 0.8));
    const silhouette = (colour: Float32Array, blend: BlendMode, blur: number) => {
      const paint = Skia.Paint();
      paint.setColorFilter(Skia.ColorFilter.MakeBlend(colour, BlendMode.SrcIn));
      if (blur > 0) paint.setImageFilter(Skia.ImageFilter.MakeBlur(blur, blur, 3, null));
      paint.setBlendMode(blend);
      return paint;
    };
    drawFitted(canvas, logo, logoAt, silhouette(Skia.Color("black"), BlendMode.SrcOver, 0));
    drawFitted(canvas, logo, logoAt, silhouette(Float32Array.of(1, 0, 0, 1), BlendMode.Plus, 1.3));
  });
  return printed && relief ? { printed, relief, window: null } : null;
}
