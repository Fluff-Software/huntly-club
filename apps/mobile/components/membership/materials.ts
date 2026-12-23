/**
 * Lit materials for the membership wallet and card.
 *
 * Each object bakes a "relief" image once (see relief.ts) and these shaders
 * light it every frame, so embossing, stitching and grain all answer to the
 * same moving light instead of being painted-on highlights.
 */
import { NOISE, compile } from "@/components/lit/shaders";

/**
 * Contour lines of a small invented hill range. Baked into the card relief;
 * the seed is the player's own, so no two cards share a landscape.
 */
export const contourEffect = compile(`
uniform float2 size;
uniform float seed;
uniform float3 emblem;
${NOISE}
float hills(float2 p) {
  float2 q = p / size.y * 1.55 + float2(seed * 7.31, seed * 3.17);
  return noise(q) + 0.32 * noise(q * 2.1 + 11.0);
}
half4 main(float2 p) {
  float e = 0.75;
  float h = hills(p);
  float2 slope = float2(hills(p + float2(e, 0.0)) - h, hills(p + float2(0.0, e)) - h) / e;
  float bands = 11.0;
  float d = abs(fract(h * bands) - 0.5) / max(length(slope) * bands, 0.004);
  float line = 1.0 - smoothstep(0.35, 1.5, d);
  // Quieten the lines under the name so the letterpress stays readable.
  float2 q = p / size;
  float calm = smoothstep(0.0, 0.32, length((q - float2(0.16, 0.92)) * float2(0.62, 1.0)));
  float clear = smoothstep(emblem.z * 0.86, emblem.z * 1.12, length(p - emblem.xy));
  return half4(half(line * mix(0.12, 0.62, calm) * clear), 0.0, 0.0, 1.0);
}
`);

/**
 * Frosted metal-paper card. Relief channels: r raised, g pressed + inked,
 * b the player's name, which is pressed in left to right by nameIn (0–1).
 */
export const cardEffect = compile(`
uniform shader relief;
uniform float2 size;
uniform float2 light;
uniform float3 top;
uniform float3 bottom;
uniform float3 ink;
uniform float nameIn;
uniform float sweep;
${NOISE}
float pressed(float2 p) {
  return smoothstep(0.0, 1.0, (nameIn * 1.3 - p.x / size.x) / 0.3);
}
float height(float2 p) {
  float3 r = relief.eval(p).rgb;
  return r.r * 1.5 - r.g * 1.5 - r.b * 1.9 * pressed(p);
}
half4 main(float2 p) {
  float2 q = p / size;
  float e = 0.5;
  float2 slope = float2(
    height(p + float2(e, 0.0)) - height(p - float2(e, 0.0)),
    height(p + float2(0.0, e)) - height(p - float2(0.0, e)));
  float2 cell = floor(p * 2.6);
  float2 grain = float2(hash(cell), hash(cell + 71.0)) - 0.5;
  float3 n = normalize(float3(-slope * 1.15 + grain * 0.34, 1.0));

  float2 lamp = size * (float2(0.62, 0.12) + light * float2(0.85, 0.95));
  float3 l = normalize(float3(lamp - p, size.x * 0.42));
  float3 h = normalize(l + float3(0.0, 0.0, 1.0));
  float diffuse = max(dot(n, l), 0.0);
  float shine = pow(max(dot(n, h), 0.0), 26.0);

  float3 r = relief.eval(p).rgb;
  float nameMask = pressed(p);
  float inked = max(r.g * 0.8, r.b * nameMask * 0.94);
  float3 base = mix(top, bottom, smoothstep(0.05, 1.05, q.y * 0.72 + (1.0 - q.x) * 0.34));
  base = mix(base, ink, inked);

  float3 c = base * (0.46 + 0.56 * diffuse) + mix(top, float3(1.0), 0.7) * shine * 0.2 * (1.0 - inked * 0.7);

  // Warm edge that travels with the name as it is pressed.
  float front = nameMask * (1.0 - nameMask) * 4.0;
  c += float3(1.0, 0.86, 0.55) * r.b * front * 0.9;

  // One bright band crossing the card, -1..2 is off to on to off.
  float band = 1.0 - smoothstep(0.0, 0.17, abs(q.x + q.y * 0.28 - sweep));
  c += float3(1.0) * band * (0.16 + 0.55 * max(grain.x, 0.0) + r.r * 0.12);

  // Thin polished rim.
  float2 inset = abs(p - size * 0.5) - size * 0.5 + 13.0;
  float rim = length(max(inset, 0.0)) + min(max(inset.x, inset.y), 0.0) - 13.0;
  float rimLight = 0.5 + 0.5 * dot(normalize(p - size * 0.5 + 0.001), normalize(lamp - size * 0.5 + 0.001));
  c += float3(1.0) * smoothstep(-1.6, -0.4, rim) * (rimLight * 0.42 - 0.08);
  return half4(half3(clamp(c, 0.0, 1.0)), 1.0);
}
`);

/**
 * Napped suede, or canvas as weave goes from 0 to 1. Relief channels: r body
 * height (blurred silhouette gives the rolled edge), g pressed marks, b raised
 * thread.
 */
export const suedeEffect = compile(`
uniform shader relief;
uniform float2 size;
uniform float2 light;
uniform float3 dark;
uniform float3 pale;
uniform float3 thread;
uniform float weave;
${NOISE}
float height(float2 p) {
  float3 r = relief.eval(p).rgb;
  float nap = noise(p * float2(1.9, 1.3)) * 0.30 + noise(p * 0.55) * 0.34;
  float2 yarn = sin(p * 2.3);
  float cloth = max(yarn.x, yarn.y) * 0.3 + nap * 0.45;
  return r.r * 7.0 - r.g * 1.9 + r.b * 1.7 + mix(nap, cloth, weave) * (1.0 - r.b * 0.8);
}
half4 main(float2 p) {
  float e = 0.6;
  float2 slope = float2(
    height(p + float2(e, 0.0)) - height(p - float2(e, 0.0)),
    height(p + float2(0.0, e)) - height(p - float2(0.0, e)));
  float2 grain = float2(hash(floor(p * 2.4)), hash(floor(p * 2.4) + 37.0)) - 0.5;
  float3 n = normalize(float3(-slope * 0.95 + grain * 0.22, 1.0));

  float2 lamp = size * (float2(0.35, -0.15) + light * float2(0.8, 0.7));
  float3 l = normalize(float3(lamp - p, size.x * 0.5));
  float diffuse = max(dot(n, l), 0.0);
  // Suede glows where the nap leans away from you.
  float sheen = pow(1.0 - n.z, 1.4) * max(dot(n.xy, l.xy) + 0.35, 0.0);

  float3 r = relief.eval(p).rgb;
  float mottle = noise(p * 0.035) * 0.6 + noise(p * 0.11) * 0.4;
  float3 base = mix(dark, pale, clamp(mottle * 0.85 + 0.12, 0.0, 1.0));
  base *= 1.0 - r.g * 0.34;
  base = mix(base, thread, r.b * 0.92);
  float3 c = base * (0.34 + 0.86 * diffuse) + pale * sheen * 0.5;
  c *= mix(0.62, 1.0, smoothstep(0.45, 0.95, r.r));
  return half4(half3(clamp(c, 0.0, 1.0)), 1.0);
}
`);
