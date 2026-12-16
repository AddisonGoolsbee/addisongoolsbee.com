import * as THREE from "three";
import { rgb, type PaletteName } from "../../../palette";
import { CARD_DIR } from "../terrain";
import { normalize } from "../vec";

export const SUN = new THREE.Vector3(...normalize([-0.75, 0.5, 0.45]));
const CARD = new THREE.Vector3(...CARD_DIR);

export type Tint = PaletteName | [number, number, number];
export const col = (t: Tint): [number, number, number] => (typeof t === "string" ? rgb(t) : t);
export const tint = (t: Tint) => new THREE.Vector3(...(typeof t === "string" ? rgb(t) : t));
export const mix = (a: Tint, b: Tint, k: number): [number, number, number] => {
  const x = tint(a);
  const y = tint(b);
  return [x.x + (y.x - x.x) * k, x.y + (y.y - x.y) * k, x.z + (y.z - x.z) * k];
};

const VERT = `
varying vec3 vNormal;
varying vec3 vColor;
varying vec2 vUv;
varying vec3 vRadial;
#include <clipping_planes_pars_vertex>
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  vNormal = normalize(mat3(m) * normal);
  vColor = vec3(1.0);
  #ifdef USE_COLOR
  vColor = color;
  #endif
  #ifdef USE_INSTANCING_COLOR
  vColor *= instanceColor;
  #endif
  vUv = uv;
  vec4 world = m * vec4(position, 1.0);
  vRadial = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  #include <clipping_planes_vertex>
  gl_Position = projectionMatrix * mvPosition;
}`;

const FRAG = `
uniform vec3 uColor;
uniform vec3 uSun;
uniform vec3 uCard;
uniform float uGlow;
uniform float uOpacity;
uniform float uLit;
#ifdef USE_MAP
uniform sampler2D map;
#endif
varying vec3 vNormal;
varying vec3 vColor;
varying vec2 vUv;
varying vec3 vRadial;
#include <clipping_planes_pars_fragment>
void main() {
  #include <clipping_planes_fragment>
  vec3 base = uColor * vColor;
  #ifdef USE_MAP
  vec4 texel = texture2D(map, vUv);
  if (texel.a < 0.5) discard;
  base *= texel.rgb;
  #endif
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  float facet = dot(n, uSun);
  #ifdef USE_RADIAL
  float sky = dot(normalize(vRadial), uSun);
  float relief = clamp(1.0 + 0.8 * (facet - sky), 0.82, 1.12);
  #else
  float sky = facet;
  float relief = 1.0;
  #endif
  float u = sky * 0.5 + 0.5;
  float tone = (u < 0.5 ? 0.12 : u < 0.625 ? 0.5 : u < 0.75 ? 0.78 : 1.0) * relief;
  float c = dot(n, uCard);
  float card = c > 0.6 ? 0.12 : c > 0.25 ? 0.06 : 0.0;
  vec3 light = vec3(1.0, 0.953, 0.863) * tone * 0.7 + vec3(0.55, 0.62, 1.0) * 0.5 + vec3(0.75, 0.95, 1.0) * card;
  light = mix(vec3(1.0), light, uLit);
  gl_FragColor = vec4(min(base * light + base * uGlow, vec3(1.0)), uOpacity);
}`;

export interface ToonOptions {
  color?: Tint;
  vertexColors?: boolean;
  glow?: number;
  opacity?: number;
  side?: THREE.Side;
  map?: THREE.Texture;
  lit?: boolean;
  depthWrite?: boolean;
  radial?: boolean;
  clip?: boolean;
}

export type ToonMaterial = THREE.ShaderMaterial & {
  uniforms: { uColor: { value: THREE.Vector3 }; uGlow: { value: number }; uOpacity: { value: number } };
};

export function toon(o: ToonOptions = {}): ToonMaterial {
  const opacity = o.opacity ?? 1;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uColor: { value: tint(o.color ?? [1, 1, 1]) },
      uSun: { value: SUN },
      uCard: { value: CARD },
      uGlow: { value: o.glow ?? 0 },
      uOpacity: { value: opacity },
      uLit: { value: o.lit === false ? 0 : 1 },
      map: { value: o.map ?? null },
    },
    vertexColors: !!o.vertexColors,
    transparent: opacity < 1,
    depthWrite: o.depthWrite ?? opacity >= 1,
    side: o.side ?? THREE.FrontSide,
    clipping: !!o.clip,
  });
  mat.defines = { ...(o.map ? { USE_MAP: "" } : {}), ...(o.radial ? { USE_RADIAL: "" } : {}) };
  return mat as ToonMaterial;
}

export const ink = () => new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...rgb("ink"), THREE.SRGBColorSpace), side: THREE.BackSide });

export function faceted(geometry: THREE.BufferGeometry, color: (centroid: THREE.Vector3, face: number) => [number, number, number]) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  g.computeVertexNormals();
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Vector3();
  for (let f = 0; f < pos.count / 3; f++) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(new THREE.Vector3().fromBufferAttribute(pos, f * 3 + k));
    c.divideScalar(3);
    const rgbValue = color(c, f);
    for (let k = 0; k < 3; k++) colors.set(rgbValue, (f * 3 + k) * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

export const jitter = (seed: number) => {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return 0.94 + 0.12 * (s - Math.floor(s));
};

export const shade = (t: Tint, k: number): [number, number, number] => {
  const v = tint(t);
  return [v.x * k, v.y * k, v.z * k];
};

export function sparkTexture(size = 128) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const c = size / 2;
  for (const [sx, sy, a] of [[1, 0.06, 1], [0.06, 1, 1], [0.32, 0.32, 0.9]] as const) {
    ctx.save();
    ctx.translate(c, c);
    ctx.scale(sx, sy);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, c);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.25, `rgba(255,240,200,${a * 0.6})`);
    g.addColorStop(1, "rgba(255,240,200,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-c, -c, size, size);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function radialTexture(stops: [number, string][], size = 128) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
