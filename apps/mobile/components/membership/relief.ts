/**
 * Bakes the height/ink maps that materials.ts lights. Everything here runs
 * once per object: shapes are drawn in pure red, green or blue, and added
 * together, so each channel stays an independent mask.
 */
import {
  BlendMode,
  FilterMode,
  MipmapMode,
  PaintStyle,
  Skia,
  StrokeCap,
  StrokeJoin,
  type SkCanvas,
  type SkImage,
  type SkTypefaceFontProvider,
} from "@shopify/react-native-skia";
import {
  LIT_TEXT_FONT,
  bake,
  channelPaint,
  pressText,
  soften,
  type Channel,
} from "@/components/lit/bake";
import { contourEffect } from "@/components/membership/materials";
import {
  backPanelPath,
  pocketPath,
  type MembershipLayout,
} from "@/components/membership/layout";
import type { MembershipMember } from "@/utils/membership";

/**
 * Team badges are a pale animal on a flat disc. Red + blue separates the two
 * for all three teams, which turns the art into a mask without new assets.
 */
function drawEmblem(
  canvas: SkCanvas,
  badge: SkImage,
  box: EmblemBox,
  channel: Channel,
  strength: number,
  blur: number
): void {
  const k = 3.3;
  const row = [k, 0, k, 0, -1.22 * k];
  const zero = [0, 0, 0, 0, 0];
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColorFilter(
    Skia.ColorFilter.MakeMatrix([
      ...(channel === "raised" ? row : zero),
      ...(channel === "pressed" ? row : zero),
      ...(channel === "accent" ? row : zero),
      0, 0, 0, 1, 0,
    ])
  );
  paint.setImageFilter(Skia.ImageFilter.MakeBlur(blur, blur, 0, null));

  const layer = Skia.Paint();
  layer.setBlendMode(BlendMode.Plus);
  layer.setColorFilter(
    Skia.ColorFilter.MakeMatrix([
      strength, 0, 0, 0, 0,
      0, strength, 0, 0, 0,
      0, 0, strength, 0, 0,
      0, 0, 0, 1, 0,
    ])
  );
  canvas.saveLayer(layer);
  // The source art is ringed; crop to the disc inside the ring.
  const crop = badge.width() * 0.05;
  const disc = Skia.Path.Make();
  disc.addCircle(box.x + box.size / 2, box.y + box.size / 2, box.size * 0.485);
  canvas.clipPath(disc, 1, true);
  canvas.drawImageRectOptions(
    badge,
    Skia.XYWHRect(crop, crop, badge.width() - crop * 2, badge.height() - crop * 2),
    Skia.XYWHRect(box.x, box.y, box.size, box.size),
    FilterMode.Linear,
    MipmapMode.Linear,
    paint
  );
  canvas.restore();
}

type EmblemBox = { x: number; y: number; size: number };

/** Lines stop short of the emblem so the animal reads cleanly. */
function drawContours(
  canvas: SkCanvas,
  layout: MembershipLayout,
  seed: number,
  emblem: EmblemBox
): void {
  const paint = Skia.Paint();
  const r = emblem.size / 2;
  paint.setShader(
    contourEffect.makeShader([layout.cardW, layout.cardH, seed, emblem.x + r, emblem.y + r, r])
  );
  canvas.drawRect(Skia.XYWHRect(0, 0, layout.cardW, layout.cardH), paint);
}

/** Small, stable and different per player; big seeds would cost the noise precision. */
function landscapeSeed(profileId: number): number {
  return ((profileId * 37) % 211) / 10 + 1;
}

export function bakeCardFront(
  layout: MembershipLayout,
  member: MembershipMember,
  badge: SkImage,
  fonts: SkTypefaceFontProvider
): SkImage | null {
  const { cardW: w, cardH: h } = layout;
  const emblem = { x: w - h * 0.74, y: h * 0.17, size: h * 0.7 };
  return bake(w, h, (canvas) => {
    drawContours(canvas, layout, landscapeSeed(member.profileId), emblem);
    drawEmblem(canvas, badge, emblem, "raised", 0.9, 0.7);
    pressText(canvas, fonts, "Huntly World", {
      x: w * 0.06,
      bottom: h * 0.215,
      size: h * 0.105,
      maxWidth: w * 0.6,
    });
    pressText(canvas, fonts, member.nickname, {
      x: w * 0.06,
      bottom: h * 0.93,
      size: h * 0.082,
      minSize: h * 0.06,
      maxWidth: w * 0.62,
      font: LIT_TEXT_FONT,
      channel: "accent",
    });
    pressText(canvas, fonts, member.name, {
      x: w * 0.06,
      bottom: h * 0.845,
      size: h * 0.21,
      minSize: h * 0.1,
      maxWidth: w * 0.62,
      channel: "accent",
    });
  });
}

export function bakeCardBack(
  layout: MembershipLayout,
  member: MembershipMember,
  teamTitle: string,
  badge: SkImage,
  fonts: SkTypefaceFontProvider
): SkImage | null {
  const { cardW: w, cardH: h } = layout;
  const left = w * 0.45;
  const maxWidth = w * 0.49;
  const emblem = { x: w * 0.05, y: h * 0.2, size: h * 0.6 };
  return bake(w, h, (canvas) => {
    drawContours(canvas, layout, landscapeSeed(member.profileId) + 4.7, emblem);
    drawEmblem(canvas, badge, emblem, "pressed", 1, 0.5);

    const rows: [string, string][] = [["Team", teamTitle]];
    if (member.memberSince) rows.push(["Exploring since", member.memberSince]);
    const rowH = h * 0.27;
    const start = (h - rowH * rows.length) / 2;
    rows.forEach(([label, value], i) => {
      const y = start + rowH * i;
      pressText(canvas, fonts, label, {
        x: left,
        bottom: y + rowH * 0.38,
        size: h * 0.062,
        maxWidth,
        font: LIT_TEXT_FONT,
      });
      pressText(canvas, fonts, value, {
        x: left,
        bottom: y + rowH * 0.92,
        size: h * 0.108,
        minSize: h * 0.07,
        maxWidth,
      });
    });
  });
}

function stitch(canvas: SkCanvas, path: ReturnType<typeof pocketPath>): void {
  // The groove the thread sits in, then the thread itself.
  const groove = soften(channelPaint("pressed", 0.55), 1.1);
  groove.setStyle(PaintStyle.Stroke);
  groove.setStrokeWidth(3.4);
  groove.setStrokeJoin(StrokeJoin.Round);
  canvas.drawPath(path, groove);

  const thread = soften(channelPaint("accent", 1), 0.35);
  thread.setStyle(PaintStyle.Stroke);
  thread.setStrokeWidth(2.1);
  thread.setStrokeCap(StrokeCap.Round);
  thread.setPathEffect(Skia.PathEffect.MakeDash([6.2, 5.2], 0));
  canvas.drawPath(path, thread);
}

export function bakePocket(
  layout: MembershipLayout,
  badge: SkImage,
  fonts: SkTypefaceFontProvider
): SkImage | null {
  const { walletW: w, walletH: h } = layout;
  return bake(w, h, (canvas) => {
    canvas.drawPath(pocketPath(layout, 2.5), soften(channelPaint("raised", 1), 2.6));
    stitch(canvas, pocketPath(layout, 11));
    pressText(canvas, fonts, "HUNTLY WORLD", {
      x: w * 0.085,
      bottom: h * 0.775,
      size: h * 0.082,
      maxWidth: w * 0.6,
      spacing: 0.8,
    });
    pressText(canvas, fonts, "EXPLORERS' CLUB", {
      x: w * 0.085,
      bottom: h * 0.875,
      size: h * 0.082,
      maxWidth: w * 0.6,
      spacing: 0.8,
    });
    drawEmblem(
      canvas,
      badge,
      { x: w * 0.915 - h * 0.31, y: h * 0.565, size: h * 0.31 },
      "pressed",
      1,
      0.6
    );
  });
}

export function bakeBackPanel(layout: MembershipLayout): SkImage | null {
  return bake(layout.walletW, layout.walletH, (canvas) => {
    canvas.drawPath(backPanelPath(layout, 2.5), soften(channelPaint("raised", 1), 2.6));
    stitch(canvas, backPanelPath(layout, 7));
  });
}
