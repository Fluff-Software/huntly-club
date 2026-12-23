/** Lit materials for Explore cards and foil packs. */
import { NOISE, compile } from "@/components/lit/shaders";

/**
 * Printed card. `printed` is the flat artwork, `relief` its height map: r raised,
 * g pressed, b where the foil is. The photo sits behind its window and slides
 * with the light, so the frame reads as having depth.
 */
export const cardFaceEffect = compile(`
uniform shader printed;
uniform shader relief;
uniform shader photo;
uniform float2 size;
uniform float2 light;
uniform float time;
uniform float4 window;
uniform float windowRadius;
uniform float photoIn;
uniform float radius;
uniform float foil;
uniform float tinting;
uniform float3 tint;
uniform float spark;
uniform float sweep;
${NOISE}
float height(float2 p) {
  float3 r = relief.eval(p).rgb;
  return r.r * 1.7 - r.g * 0.9;
}
float box(float2 p, float2 halfSize, float r) {
  float2 d = abs(p) - halfSize + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}
float glitter(float2 p, float cellSize) {
  float2 g = p / cellSize;
  float2 id = floor(g);
  float2 jitter = float2(hash(id), hash(id + 19.0)) * 0.6 + 0.2;
  float2 d = (fract(g) - jitter) * cellSize;
  float facing = hash(id + 57.0) * 6.283 + light.x * 8.0 + light.y * 6.0 + time * 0.5;
  float lit = pow(max(cos(facing), 0.0), 30.0);
  float star = exp(-dot(d, d) * 1.6) + 0.55 * exp(-abs(d.x) * 1.1 - abs(d.y) * 5.0) + 0.55 * exp(-abs(d.y) * 1.1 - abs(d.x) * 5.0);
  return lit * star;
}
half4 main(float2 p) {
  float2 q = p / size;
  float e = 0.6;
  float2 slope = float2(
    height(p + float2(e, 0.0)) - height(p - float2(e, 0.0)),
    height(p + float2(0.0, e)) - height(p - float2(0.0, e)));
  float2 cell = floor(p * 2.4);
  float2 grain = float2(hash(cell), hash(cell + 71.0)) - 0.5;

  float2 mid = window.xy + window.zw * 0.5;
  float pane = box(p - mid, window.zw * 0.5, windowRadius);
  float inside = (1.0 - smoothstep(-0.6, 0.6, pane)) * photoIn;

  float3 n = normalize(float3(-slope * 1.1 + grain * 0.16 * (1.0 - inside), 1.0));
  float2 lamp = size * (float2(0.62, 0.1) + light * float2(0.9, 0.9));
  float3 l = normalize(float3(lamp - p, size.x * 0.8));
  float3 h = normalize(l + float3(0.0, 0.0, 1.0));
  float diffuse = max(dot(n, l), 0.0);
  float shine = pow(max(dot(n, h), 0.0), 34.0);

  float3 r = relief.eval(p).rgb;
  float3 base = printed.eval(p).rgb;
  float3 seen = photo.eval(mid + (p - mid) * 0.93 - light * 7.0).rgb;
  // The frame drops a shadow onto the photo, longest on the side nearest the lamp.
  float2 toLamp = normalize(lamp - mid + 0.001);
  float dimmed = 1.0 - smoothstep(0.0, 9.0, -box(p - mid - toLamp * -3.5, window.zw * 0.5, windowRadius));
  seen *= 1.0 - 0.5 * dimmed;
  base = mix(base, seen, inside);

  // Lamplight: paper away from it goes warm rather than grey.
  float3 warmth = mix(float3(1.0, 0.965, 0.9), float3(1.0), diffuse);
  float3 c = base * warmth * mix(0.7 + 0.34 * diffuse, 0.9 + 0.12 * diffuse, inside);
  c += shine * mix(0.2, 0.13, inside);

  // Foil: colour depends on the angle to the light, brightest near the lamp.
  float swirl = noise(p * 0.021) * 0.55 + noise(p * 0.06) * 0.2;
  float phase = q.x * 0.9 + q.y * 1.5 + swirl + light.x * 0.85 + light.y * 0.7;
  float3 rainbow = 0.5 + 0.5 * cos(6.2832 * (phase + float3(0.0, 0.33, 0.67)));
  float bands = 0.35 + 0.65 * pow(0.5 + 0.5 * cos(6.2832 * phase * 1.5), 2.0);
  float near = 0.35 + 0.65 * exp(-dot(p - lamp, p - lamp) / (size.x * size.x * 0.5));
  float3 leafing = mix(rainbow, tint, tinting) * bands * near;
  c += leafing * foil * r.b * (0.42 + grain.x * 0.2);

  float dust = glitter(p, 13.0) + 0.8 * glitter(p + 41.0, 8.0);
  c += mix(float3(1.0), tint, 0.4) * dust * spark * (r.b + inside * 0.25);

  float band = 1.0 - smoothstep(0.0, 0.16, abs(q.x + q.y * 0.28 - sweep));
  c += mix(float3(1.0), rainbow, foil * 0.6) * band * (0.2 + 0.3 * r.b);

  float rim = box(p - size * 0.5, size * 0.5, radius);
  float rimLight = 0.5 + 0.5 * dot(normalize(p - size * 0.5 + 0.001), normalize(lamp - size * 0.5 + 0.001));
  c += smoothstep(-1.8, -0.5, rim) * (rimLight * 0.5 - 0.06);
  return half4(half3(clamp(c, 0.0, 1.0)), 1.0);
}
`);

/**
 * Foil pack. The artwork's own creases become the height map, so the light
 * slides over the wrinkles already printed in it. `keep` picks the piece:
 * 0 the pack left behind, 1 the strip coming off.
 */
export const packFoilEffect = compile(`
uniform shader art;
uniform float2 size;
uniform float2 light;
uniform float time;
uniform float split;
uniform float front;
uniform float keep;
uniform float invite;
uniform float curl;
uniform float bend;
${NOISE}
float lum(float2 p) {
  return dot(float3(art.eval(p).rgb), float3(0.3, 0.5, 0.2));
}
float tearLine(float x) {
  float t = x / size.x;
  return split + sin(t * 41.0) * 1.7 + sin(t * 91.0) * 0.9 + (noise(float2(x * 0.35, 4.0)) - 0.5) * 5.0;
}
half4 main(float2 p) {
  half4 a = art.eval(p);
  if (a.a < 0.004) return half4(0.0);
  float2 q = p / size;
  float below = p.y - tearLine(p.x);
  float sealed = smoothstep(-0.7, 0.7, p.x - front);
  float whole = mix(
    max(smoothstep(-0.6, 0.6, below), sealed),
    1.0 - smoothstep(-0.6, 0.6, below),
    keep);

  float e = 1.5;
  float2 crease = float2(
    lum(p + float2(e, 0.0)) - lum(p - float2(e, 0.0)),
    lum(p + float2(0.0, e)) - lum(p - float2(0.0, e)));
  float f = 1.0;
  float2 w = p / size.x * float2(7.0, 5.0);
  float2 rumple = float2(
    noise(w + float2(0.08 * f, 0.0)) - noise(w - float2(0.08 * f, 0.0)),
    noise(w + float2(0.0, 0.08 * f)) - noise(w - float2(0.0, 0.08 * f)));
  // Pillowed: the foil falls away towards the sides.
  float2 pillow = float2(pow((q.x - 0.5) * 2.0, 3.0) * 0.55, pow((q.y - 0.5) * 2.0, 5.0) * 0.3);
  float3 n = normalize(float3(pillow - crease * 1.5 - rumple * 1.4, 1.0));

  float2 lamp = size * (float2(0.5, 0.26) + light * float2(1.0, 0.7));
  float3 l = normalize(float3(lamp - p, size.x * 0.6));
  float3 h = normalize(l + float3(0.0, 0.0, 1.0));
  float diffuse = max(dot(n, l), 0.0);
  float spec = max(dot(n, h), 0.0);
  float shine = pow(spec, 60.0) * 0.5 + pow(spec, 14.0) * 0.18;

  float3 base = a.rgb / a.a;
  float3 c = base * (0.55 + 0.58 * diffuse) + mix(base * 1.6, float3(1.0), 0.45) * shine;

  // The loose strip darkens as it bends away from the light.
  float turned = curl * (1.0 - exp(-max(front - p.x, 0.0) / bend));
  c *= 1.0 - 0.42 * sin(min(3.1416, turned * 1.25));

  // A glint runs along the seal until somebody pulls it.
  float glint = fract(time / 2.8) * 2.2 - 0.6;
  float onSeal = 1.0 - smoothstep(split - 3.0, split + 1.0, p.y);
  c += (1.0 - smoothstep(0.0, 0.13, abs(q.x + p.y / size.x * 0.4 - glint))) * onSeal * invite * 0.5;

  // Bare film shows white along the tear.
  float torn = (1.0 - smoothstep(0.4, 2.4, abs(below))) * mix(1.0 - sealed, 1.0, keep);
  c = mix(c, float3(0.94, 0.95, 0.96), torn * 0.8);
  return half4(half3(clamp(c, 0.0, 1.0)), 1.0) * half(a.a * whole);
}
`);

/** Slow rays of light fanning out from behind a rare card. */
export const raysEffect = compile(`
uniform float2 centre;
uniform float reach;
uniform float time;
uniform float amount;
uniform float3 colour;
${NOISE}
half4 main(float2 p) {
  float2 d = p - centre;
  float r = length(d) / reach;
  float angle = atan(d.y, d.x);
  float fan = 0.5 + 0.5 * sin(angle * 9.0 + time * 0.22);
  fan *= 0.55 + 0.45 * sin(angle * 5.0 - time * 0.31 + 1.0);
  float fall = exp(-r * 2.4) * smoothstep(0.0, 0.25, r);
  float a = clamp((fan * 0.75 + 0.3) * fall * amount, 0.0, 1.0);
  a += (hash(p) - 0.5) / 200.0 * a;
  return half4(half3(colour * a), half(a));
}
`);
