import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";
import { color, faceted, paint, rock, toon, withOutline } from "../../../engine/style";
import type { Spot } from "./types";

export const Y = new Vector3(0, 1, 0);

const LAMP_VERT = `
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  #ifdef USE_COLOR
  vColor = color;
  #else
  vColor = vec3(1.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const LAMP_FRAG = `
uniform vec3 uTint;
uniform vec3 uLamp;
uniform vec3 uLamps[4];
uniform float uOn;
uniform float uBase;
uniform float uGlow;
uniform float uRim;
uniform float uReach;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
float pool(vec3 at, float reach, vec3 n) {
  vec3 l = at - vWorld;
  float d = length(l);
  float facing = max(dot(n, l / max(d, 1e-3)), 0.0);
  return (1.0 - smoothstep(reach * 0.2, reach, d)) * (0.3 + 0.7 * facing);
}
void main() {
  vec3 n = normalize(vNormal);
  float light = uBase + uOn * pool(uLamp, uReach, n);
  for (int i = 0; i < 4; i++) light += pool(uLamps[i], 6.0, n) * step(0.5, length(uLamps[i]));
  light = floor(min(light, 1.2) * 5.0 + 0.5) / 5.0;
  vec3 l = normalize(uLamp - vWorld);
  float rim = pow(1.0 - abs(dot(n, l)), 4.0) * uRim;
  gl_FragColor = vec4(uTint * vColor * light + uTint * uGlow + vec3(0.42, 0.3, 0.75) * rim, 1.0);
  #include <colorspace_fragment>
}`;

export type LampMaterial = ShaderMaterial & {
  uniforms: { uLamp: { value: Vector3 }; uLamps: { value: Vector3[] }; uOn: { value: number }; uBase: { value: number }; uReach: { value: number } };
};

export function lampMaterial(tint: string, o: { vertexColors?: boolean; glow?: number; base?: number; rim?: number } = {}) {
  return new ShaderMaterial({
    uniforms: {
      uTint: { value: color(tint) },
      uLamp: { value: new Vector3() },
      uLamps: { value: [new Vector3(), new Vector3(), new Vector3(), new Vector3()] },
      uOn: { value: 1 },
      uBase: { value: o.base ?? 0.05 },
      uGlow: { value: o.glow ?? 0 },
      uRim: { value: o.rim ?? 0 },
      uReach: { value: 7.5 },
    },
    vertexShader: LAMP_VERT,
    fragmentShader: LAMP_FRAG,
    vertexColors: !!o.vertexColors,
  }) as LampMaterial;
}

export interface Kit {
  lit: Material;
  glow: (tint: string) => MeshBasicMaterial;
  shared: Map<string, BufferGeometry>;
  dispose(): void;
}

export function createKit(): Kit {
  const lit = toon("#ffffff", { vertexColors: true });
  const glows = new Map<string, MeshBasicMaterial>();
  const shared = new Map<string, BufferGeometry>();
  return {
    lit,
    glow: (tint) => {
      let m = glows.get(tint);
      if (!m) glows.set(tint, (m = new MeshBasicMaterial({ color: color(tint) })));
      return m;
    },
    shared,
    dispose() {
      lit.dispose();
      glows.forEach((m) => m.dispose());
      shared.forEach((g) => g.dispose());
    },
  };
}

export const orient = (obj: Object3D, spot: Spot, lift = 0, spin = 0) => {
  obj.position.copy(spot.at).addScaledVector(spot.up, lift);
  obj.quaternion.setFromUnitVectors(Y, spot.up.clone().normalize()).multiply(new Quaternion().setFromAxisAngle(Y, spin));
  return obj;
};

export const shaded = (kit: Kit, geometry: BufferGeometry, tint: string, jitter = 0.06, outline = true) => {
  const mesh = new Mesh(paint(faceted(geometry), tint, jitter), kit.lit);
  return outline ? withOutline(mesh) : mesh;
};

export function ball(kit: Kit, center: Vector3, radius: number, tint: string, floor: string, seed: number, detail = 2) {
  const g = rock(radius, seed, detail, 0.04, 1);
  paint(g, tint, 0.07, (c) => (Math.sin(c.x * 1.9 + seed) * Math.cos(c.z * 1.4 - seed) + Math.sin(c.y * 1.3 + seed * 2) * 0.4 > 0.55 ? color(floor) : null));
  const mesh = withOutline(new Mesh(g, kit.lit));
  mesh.position.copy(center);
  return mesh;
}

export function tree(kit: Kit, scale = 1) {
  const g = new Group();
  const trunk = shaded(kit, new CylinderGeometry(0.1 * scale, 0.16 * scale, 1.5 * scale, 6).translate(0, 0.75 * scale, 0), "#b07a45", 0.08);
  const crown: [number, number, number, number][] = [
    [0.85, 0, 1.55, 0],
    [0.62, 0.32, 1.95, 0.25],
    [0.5, -0.3, 2.1, -0.2],
  ];
  crown.forEach(([r, x, y, z], i) => {
    const m = shaded(kit, new IcosahedronGeometry(r * scale, 0), i === 1 ? "go" : "lagoon", 0.1);
    m.position.set(x * scale, y * scale, z * scale);
    g.add(m);
  });
  g.add(trunk);
  return { group: g, crown };
}

export function beaconMesh(kit: Kit) {
  const g = new Group();
  const post = shaded(kit, new CylinderGeometry(0.06, 0.09, 1.1, 6).translate(0, 0.55, 0), "dusk", 0.05);
  const cage = shaded(kit, new CylinderGeometry(0.2, 0.26, 0.42, 6, 1, true).translate(0, 1.32, 0), "ink", 0.02, false);
  (cage.material as Material).side = DoubleSide;
  const hat = shaded(kit, new ConeGeometry(0.3, 0.26, 6).translate(0, 1.66, 0), "turquoise", 0.06);
  const foot = shaded(kit, new CylinderGeometry(0.34, 0.42, 0.12, 6).translate(0, 0.06, 0), "dusk", 0.05);
  const flame = new Mesh(new OctahedronGeometry(0.15, 0).scale(1, 1.5, 1), new MeshBasicMaterial({ color: color("muted") }));
  flame.position.y = 1.32;
  const halo = new Mesh(new CircleGeometry(0.9, 10), new MeshBasicMaterial({ color: color("gold"), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
  halo.position.y = 1.32;
  g.add(post, cage, hat, foot, flame, halo);
  return { group: g, flame, halo };
}

export function bloomMesh(kit: Kit, tint: string, size = 1) {
  const g = new Group();
  const base = withOutline(new Mesh(faceted(new CylinderGeometry(0.6 * size, 0.74 * size, 0.16, 8)), toon("night")));
  base.position.y = 0.02;
  const petals = new Group();
  const leaf = faceted(new ConeGeometry(0.2 * size, 0.7 * size, 4).translate(0, 0.35 * size, 0));
  for (let i = 0; i < 6; i++) {
    const p = new Mesh(paint(leaf.clone(), tint, 0.08), kit.lit);
    const pivot = new Group();
    pivot.rotation.y = (i / 6) * Math.PI * 2;
    p.position.z = 0.45 * size;
    p.rotation.x = 0.5;
    pivot.add(p);
    pivot.position.y = 0.1;
    petals.add(pivot);
  }
  leaf.dispose();
  const ring = new Mesh(new RingGeometry(0.3 * size, 0.46 * size, 8), new MeshBasicMaterial({ color: color(tint), transparent: true, opacity: 0.9, side: DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.12;
  const heart = new Mesh(new CircleGeometry(0.3 * size, 8), new MeshBasicMaterial({ color: color(tint), transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false }));
  heart.rotation.x = -Math.PI / 2;
  heart.position.y = 0.115;
  g.add(base, petals, ring, heart);
  return { group: g, petals, ring, heart };
}

export function glintMesh(kit: Kit) {
  let geometry = kit.shared.get("glint");
  if (!geometry) kit.shared.set("glint", (geometry = new OctahedronGeometry(0.16, 0).scale(0.7, 1.2, 0.7)));
  const m = new Mesh(geometry, kit.glow("gold"));
  return m;
}

export function mushroom(kit: Kit, cap: number, stalk: number, tint: string, seed = 0) {
  const g = new Group();
  const stem = shaded(kit, new CylinderGeometry(cap * 0.22, cap * 0.32, stalk, 6).translate(0, stalk / 2, 0), "paper-dim", 0.06);
  const top = new SphereGeometry(cap, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, stalk - 0.05, 0);
  const capMesh = withOutline(
    new Mesh(
      paint(faceted(top), tint, 0.08, (c) => ((Math.round(c.x * 3 + seed) + Math.round(c.z * 3)) % 3 === 0 && c.y > stalk + cap * 0.2 ? color("cream") : null)),
      kit.lit,
    ),
  );
  g.add(stem, capMesh);
  return { group: g, cap: capMesh };
}

export function thistle(kit: Kit, radius: number) {
  const g = new Group();
  let spike = kit.shared.get("spike");
  if (!spike) kit.shared.set("spike", (spike = paint(faceted(new ConeGeometry(0.09, 0.5, 4).translate(0, 0.25, 0)), "berry", 0.12)));
  const n = Math.max(5, Math.round(radius * radius * 9));
  for (let i = 0; i < n; i++) {
    const a = i * 2.399;
    const r = radius * Math.sqrt((i + 0.5) / n);
    const m = new Mesh(spike, kit.lit);
    m.position.set(Math.cos(a) * r, -0.05, Math.sin(a) * r);
    m.rotation.set(Math.sin(i * 1.7) * 0.3, i, Math.cos(i * 1.3) * 0.3);
    m.scale.setScalar(0.8 + ((i * 37) % 10) / 20);
    g.add(m);
  }
  const bed = new Mesh(new CircleGeometry(radius, 8), new MeshBasicMaterial({ color: color("plum-deep"), transparent: true, opacity: 0.6 }));
  bed.rotation.x = -Math.PI / 2;
  bed.position.y = 0.02;
  g.add(bed);
  return g;
}

export function slab(kit: Kit, w: number, h: number, d: number, tint: string, trim = "cream") {
  const geometry = paint(faceted(new BoxGeometry(w, h, d, Math.max(1, Math.round(w)), 1, Math.max(1, Math.round(d)))), tint, 0.08, (c) => (c.y > h / 2 - 0.01 && (Math.abs(c.x) > w / 2 - 0.35 || Math.abs(c.z) > d / 2 - 0.35) ? color(trim) : null));
  return withOutline(new Mesh(geometry, kit.lit));
}

export function halo(tint: string, radius: number, opacity = 0.5) {
  return new Mesh(new TorusGeometry(radius, 0.04, 3, 18), new MeshBasicMaterial({ color: color(tint), transparent: true, opacity, depthWrite: false, blending: AdditiveBlending }));
}

export const tintOf = (name: string) => new Color(color(name));
