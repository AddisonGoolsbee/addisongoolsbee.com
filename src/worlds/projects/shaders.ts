const common = /* glsl */ `
uniform float uTime;
uniform float uFlare;
uniform float uClock;
uniform float uScale;
uniform float uEmph[REPOS];
float flareOf(float age) {
  return uFlare > 0.0 ? exp(-age / uFlare * 2.2) : 0.0;
}
`;

const hidden = /* glsl */ `gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;`;

export const commitVertex = /* glsl */ `
${common}
attribute float aTime;
attribute float aSize;
attribute vec3 aColor;
attribute float aRepo;
attribute float aSeed;
varying vec3 vColor;
varying float vAlpha;
varying float vFlare;
varying float vBig;
void main() {
  float age = uTime - aTime;
  if (age < 0.0) { ${hidden} return; }
  float flare = flareOf(age);
  float e = uEmph[int(aRepo)];
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float twinkle = 0.84 + 0.16 * sin(uClock * (1.1 + aSeed * 1.7) + aSeed * 40.0);
  float size = aSize * (1.0 + flare * 1.5) * (0.7 + 0.3 * min(e, 1.4));
  float px = size * uScale / -mv.z;
  gl_PointSize = clamp(px, 2.0, 110.0);
  gl_Position = projectionMatrix * mv;
  vColor = mix(aColor, vec3(1.0, 0.96, 0.84), flare * 0.45);
  vAlpha = e * twinkle * clamp(px / 2.0, 0.35, 1.0) * (1.0 - flare * 0.25);
  vFlare = flare;
  vBig = smoothstep(8.0, 18.0, px);
}`;

export const commitFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vFlare;
varying float vBig;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 16.0);
  float halo = exp(-r2 * 4.0) * 0.32;
  float rays = (max(0.0, 1.0 - abs(p.x) * 10.0) + max(0.0, 1.0 - abs(p.y) * 10.0)) * (1.0 - sqrt(r2)) * (vBig * 0.3 + vFlare);
  vec3 color = mix(vColor, vec3(1.0), core * 0.35);
  gl_FragColor = vec4(color, (core + halo + rays) * vAlpha);
}`;

export const dustVertex = /* glsl */ `
${common}
attribute vec3 aOrigin;
attribute float aTime;
attribute vec3 aColor;
attribute float aRepo;
attribute float aSeed;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float age = uTime - aTime;
  if (age < 0.0) { ${hidden} return; }
  float flare = flareOf(age);
  float k = uFlare > 0.0 ? age / (uFlare * 1.4) : 8.0;
  float travel = 1.0 - exp(-k * 4.0) * cos(k * 5.0);
  vec3 p = mix(aOrigin, position, travel);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float e = uEmph[int(aRepo)];
  float px = (0.2 + 0.12 * aSeed) * (1.0 + flare * 1.5) * uScale / -mv.z;
  gl_PointSize = clamp(px, 1.0, 9.0);
  gl_Position = projectionMatrix * mv;
  vColor = mix(aColor, vec3(1.0), 0.25 + flare * 0.5);
  vAlpha = (0.32 + flare * 0.6) * e * clamp(px, 0.3, 1.0) * (0.7 + 0.3 * sin(uClock * 0.7 + aSeed * 90.0));
}`;

export const dustFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  gl_FragColor = vec4(vColor, exp(-r2 * 3.0) * vAlpha);
}`;

export const lineVertex = /* glsl */ `
${common}
attribute vec3 aFrom;
attribute float aTime;
attribute float aEnd;
attribute float aFade;
attribute float aRepo;
attribute vec3 aColor;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float age = uTime - aTime;
  if (age < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float grow = uFlare > 0.0 ? clamp(age / (uFlare * 0.9), 0.0, 1.0) : 1.0;
  vec3 p = aEnd > 0.5 ? mix(aFrom, position, grow) : position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  float e = uEmph[int(aRepo)];
  vColor = aColor;
  vAlpha = aFade * (0.1 + 0.32 * clamp(e - 0.6, 0.0, 1.0)) * min(e, 1.0) + flareOf(age) * 0.4;
}`;

export const lineFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  gl_FragColor = vec4(vColor, vAlpha);
}`;

export const blobVertex = /* glsl */ `
${common}
attribute vec3 aCenter;
attribute float aSize;
attribute vec3 aColor;
attribute float aRepo;
attribute vec3 aSpan;
varying vec3 vColor;
varying float vAlpha;
varying vec2 vUv;
void main() {
  float lit = clamp((uTime - aSpan.x) / max(aSpan.y - aSpan.x, 0.0005), 0.0, 1.0);
  if (uTime < aSpan.x) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 mv = modelViewMatrix * vec4(aCenter, 1.0);
  float e = uEmph[int(aRepo)];
  float swell = 1.0 + 0.06 * sin(uClock * 0.4 + aSpan.z * 30.0);
  mv.xy += position.xy * aSize * swell * (0.92 + 0.08 * min(e, 1.4));
  gl_Position = projectionMatrix * mv;
  vColor = aColor;
  vAlpha = aSpan.z * (0.35 + 0.65 * lit) * e;
  vUv = position.xy;
}`;

export const blobFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying vec2 vUv;
void main() {
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;
  float glow = exp(-r2 * 3.2) - exp(-3.2);
  gl_FragColor = vec4(vColor, glow * vAlpha * 0.3);
}`;

export const shellVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const shellFragment = /* glsl */ `
uniform float uYears[YEARS];
uniform float uFront;
uniform float uFrontAlpha;
uniform float uReveal;
uniform sampler2D uDensity;
uniform float uSeam;
uniform float uHeatLat;
varying vec3 vDir;
const float TAU = 6.28318530718;
float lonGap(float a, float b) {
  float d = abs(a - b);
  return min(d, TAU - d);
}
void main() {
  vec3 d = normalize(vDir);
  float lat = asin(d.y);
  float lon = mod(atan(d.x, -d.z) + TAU, TAU);
  float cl = cos(lat);
  float px = max(fwidth(lat), 1e-4);
  vec3 color = vec3(0.02, 0.027, 0.06);
  color += vec3(0.03, 0.045, 0.11) * exp(-lat * lat * 3.0);
  color += vec3(0.05, 0.03, 0.1) * smoothstep(0.4, 1.5, lat);
  color += vec3(0.0, 0.05, 0.05) * smoothstep(-0.4, -1.5, lat);

  float p = (lon - uSeam * 0.5) / (TAU - uSeam);
  float edge = p < 0.0 ? p : p > 1.0 ? p - 1.0 : 0.0;
  vec2 heatUv = vec2(clamp(p, 0.0, 1.0), clamp((lat + uHeatLat) / (2.0 * uHeatLat), 0.0, 1.0));
  float dens = texture2D(uDensity, heatUv).r * exp(-edge * edge * 2500.0) * smoothstep(uHeatLat, uHeatLat - 0.2, abs(lat));
  float shown = smoothstep(0.0, 0.004, uReveal - p);
  color += vec3(0.03, 0.15, 0.17) * dens * shown;
  color += vec3(0.14, 0.07, 0.26) * dens * dens * dens * shown;

  float fade = smoothstep(1.45, 0.95, abs(lat));
  for (int i = 0; i < YEARS; i++) {
    float g = lonGap(lon, uYears[i]) * cl;
    color += vec3(0.32, 0.4, 0.62) * (1.0 - smoothstep(0.0, px * 1.6, g)) * 0.32 * fade;
    color += vec3(0.1, 0.16, 0.3) * exp(-g * g * 900.0) * 0.18 * fade;
  }
  for (int i = -4; i <= 4; i++) {
    float g = abs(lat - float(i) * 0.2617994);
    color += vec3(0.2, 0.26, 0.45) * (1.0 - smoothstep(0.0, px * 1.2, g)) * (i == 0 ? 0.16 : 0.07);
  }

  float seam = lonGap(lon, 0.0) * cl;
  float dash = step(0.5, fract(lat * 40.0));
  color += vec3(1.0, 0.81, 0.25) * (1.0 - smoothstep(0.0, px * 1.5, seam)) * dash * 0.35 * fade;

  float f = lonGap(lon, uFront) * cl;
  color += vec3(1.0, 0.81, 0.25) * uFrontAlpha * ((1.0 - smoothstep(0.0, px * 2.0, f)) * 0.8 + exp(-f * f * 700.0) * 0.28) * fade;
  gl_FragColor = vec4(color, 1.0);
}`;

export const starVertex = /* glsl */ `
uniform float uClock;
uniform float uScale;
attribute float aSize;
attribute float aSeed;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(aSize * uScale / -mv.z, 1.0, 4.0);
  gl_Position = projectionMatrix * mv;
  vAlpha = (0.25 + 0.55 * aSeed) * (0.75 + 0.25 * sin(uClock * (0.5 + aSeed) + aSeed * 70.0));
}`;

export const starFragment = /* glsl */ `
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  gl_FragColor = vec4(0.91, 0.93, 1.0, exp(-r2 * 4.0) * vAlpha);
}`;

export const ringVertex = /* glsl */ `
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const ringFragment = /* glsl */ `
void main() {
  gl_FragColor = vec4(0.91, 0.93, 1.0, 0.07);
}`;

export const pictureVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const pictureFragment = /* glsl */ `
uniform sampler2D uMap;
uniform float uAlpha;
uniform vec2 uSize;
uniform vec3 uTint;
varying vec2 vUv;
void main() {
  float radius = min(uSize.x, uSize.y) * 0.06;
  vec2 q = abs((vUv - 0.5) * uSize) - (uSize * 0.5 - radius);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
  float px = fwidth(d);
  float inside = 1.0 - smoothstep(-px, px, d);
  float rim = smoothstep(-radius * 0.35, -px, d) * inside;
  vec3 color = texture2D(uMap, vUv).rgb;
  color = mix(color, uTint, rim * 0.85);
  gl_FragColor = vec4(color, inside * uAlpha);
}
`;
