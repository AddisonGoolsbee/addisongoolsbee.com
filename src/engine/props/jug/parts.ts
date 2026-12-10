import {
  BackSide,
  DoubleSide,
  CircleGeometry,
  Color,
  IcosahedronGeometry,
  LatheGeometry,
  ShaderMaterial,
  Vector2,
  Vector4,
  type BufferGeometry,
  type MeshToonMaterial,
} from "three";
import { SUN, color, faceted, hash, paint, toon } from "../../style";
import { INNER, OUTER } from "./model";

export const SIDES = 10;
export const DEFAULT_TINT = "#86c8ff";

const lathe = (points: [number, number][], sides = SIDES) => faceted(new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), sides));

const CAP: [number, number][] = [
  [0, 0.537],
  [0.036, 0.537],
  [0.045, 0.53],
  [0.046, 0.5],
  [0.043, 0.494],
  [0.041, 0.494],
];

function splat() {
  const g = new CircleGeometry(1, 14);
  const pos = g.getAttribute("position");
  for (let i = 1; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const k = 0.78 + 0.36 * hash(Math.round(x * 100), Math.round(y * 100), 3);
    pos.setXY(i, x * k, y * k);
  }
  g.rotateX(-Math.PI / 2);
  return paint(faceted(g), "#5fb2f2", 0.08);
}

interface Kit {
  shell: BufferGeometry;
  water: BufferGeometry;
  cap: BufferGeometry;
  blob: BufferGeometry;
  drop: BufferGeometry;
  splat: BufferGeometry;
  dropMaterial: MeshToonMaterial;
  puddleMaterial: MeshToonMaterial;
  tints: Map<string, Tint>;
}

export interface Tint {
  front: MeshToonMaterial;
  back: MeshToonMaterial;
  cap: MeshToonMaterial;
}

let kit: Kit | null = null;
let users = 0;

export function acquireKit() {
  users++;
  if (kit) return kit;
  const dropMaterial = toon("#a9dcff");
  const puddleMaterial = toon("#ffffff", { vertexColors: true, transparent: true });
  puddleMaterial.opacity = 0.78;
  puddleMaterial.depthWrite = false;
  puddleMaterial.polygonOffset = true;
  puddleMaterial.polygonOffsetFactor = -2;
  puddleMaterial.polygonOffsetUnits = -4;
  kit = {
    shell: lathe(OUTER),
    water: lathe(INNER),
    cap: lathe(CAP),
    blob: new IcosahedronGeometry(1, 2),
    drop: faceted(new IcosahedronGeometry(1, 0)),
    splat: splat(),
    dropMaterial,
    puddleMaterial,
    tints: new Map(),
  };
  return kit;
}

export function releaseKit() {
  users--;
  if (users > 0 || !kit) return;
  const k = kit;
  kit = null;
  for (const g of [k.shell, k.water, k.cap, k.blob, k.drop, k.splat]) g.dispose();
  k.dropMaterial.dispose();
  k.puddleMaterial.dispose();
  for (const t of k.tints.values()) for (const m of [t.front, t.back, t.cap]) m.dispose();
}

export function tint(k: Kit, name: string): Tint {
  const found = k.tints.get(name);
  if (found) return found;
  const base = color(name);
  const front = toon(base, { transparent: true });
  front.opacity = 0.4;
  front.depthWrite = false;
  const back = toon(base.clone().multiplyScalar(0.62), { transparent: true });
  back.side = BackSide;
  back.opacity = 0.3;
  back.depthWrite = false;
  const t = { front, back, cap: toon(name === DEFAULT_TINT ? new Color("#1d5fb3") : base.clone().multiplyScalar(0.5)) };
  k.tints.set(name, t);
  return t;
}

const SHADE = `
float band(vec3 n, vec3 sun) {
  float l = dot(n, sun);
  return l > 0.45 ? 1.0 : l > -0.05 ? 0.8 : 0.62;
}`;

const WATER_VERT = `
varying vec3 vLocal;
varying vec3 vNormal;
void main() {
  vLocal = position;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const WATER_FRAG = `
uniform vec4 uPlane;
uniform vec3 uDeep;
uniform vec3 uSurface;
uniform vec3 uSun;
uniform float uTime;
uniform float uStir;
varying vec3 vLocal;
varying vec3 vNormal;
${SHADE}
void main() {
  float depth = uPlane.w - dot(vLocal, uPlane.xyz);
  if (depth < 0.0) discard;
  vec3 c;
  if (gl_FrontFacing) {
    c = uDeep * band(normalize(vNormal), uSun) * (0.78 + 0.32 * smoothstep(-0.3, 0.0, -depth));
    if (depth < 0.007) c = uSurface;
  } else {
    float rip = sin(dot(vLocal, vec3(61.0, 13.0, 47.0)) + uTime * 4.0) * sin(dot(vLocal, vec3(-29.0, 7.0, 53.0)) - uTime * 3.1);
    c = uSurface * (1.0 + rip * (0.04 + uStir * 0.14));
  }
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

export function waterMaterial() {
  return new ShaderMaterial({
    uniforms: {
      uPlane: { value: new Vector4(0, 1, 0, 0) },
      uDeep: { value: color("#2a6fd0") },
      uSurface: { value: color("#c4f1ff") },
      uSun: { value: SUN.clone() },
      uTime: { value: 0 },
      uStir: { value: 0 },
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    side: DoubleSide,
  });
}

const BLOB_VERT = `
uniform float uTime;
uniform float uAmp;
varying vec3 vWorld;
void main() {
  vec3 p = position;
  float w = sin(p.x * 3.1 + uTime * 7.3) * 0.5 + sin(p.y * 2.7 - uTime * 5.9) * 0.35 + sin(p.z * 3.7 + uTime * 9.1) * 0.25;
  p *= 1.0 + uAmp * w;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const BLOB_FRAG = `
uniform vec3 uColor;
uniform vec3 uSun;
varying vec3 vWorld;
${SHADE}
void main() {
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  gl_FragColor = vec4(uColor * band(n, uSun), 1.0);
  #include <colorspace_fragment>
}`;

export function blobMaterial() {
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAmp: { value: 0 },
      uColor: { value: color("#58a8f0") },
      uSun: { value: SUN.clone() },
    },
    vertexShader: BLOB_VERT,
    fragmentShader: BLOB_FRAG,
  });
}

