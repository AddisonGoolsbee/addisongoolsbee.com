import * as THREE from "three";
import { CARD_HEIGHT, CARD_WIDTH, LOFT_REACH, type CardLayout } from "../terrain";
import { col, faceted, jitter, mix, radialTexture, shade, toon, type Tint } from "./look";
import { assemble, chamferBox, lathe as spun, part, ring, rod, tube } from "../../../engine/style/shapes";

export const BATTEN = 0.3;
export const RAIL = 0.2;
export const LOFT = { deck: 0.6, half: 1.3, length: 10, doorHalf: 0.7, wall: 3.3, cage: 6, pulley: 3.4, room: 2.35, through: 1.3 };

export const STEEL = mix("dusk", "muted", 0.4);
export const WOOD: Tint = [0.55, 0.4, 0.27];
const HEMP: Tint = [0.85, 0.74, 0.52];

export interface Solid {
  center: THREE.Vector3;
  size: THREE.Vector3;
}

export function brickTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 82;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#3d1f17";
  ctx.fillRect(0, 0, 128, 82);
  const rows: [number, string[]][] = [
    [0, ["#6b3426", "#73392a"]],
    [41, ["#5e2d21", "#6b3426", "#73392a"]],
  ];
  rows.forEach(([y, colors], r) =>
    colors.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(3 + i * 64 - (r ? 32 : 0), y + 3, 58, 35);
    }),
  );
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function brickBox(x: number, y: number, z: number) {
  const g = new THREE.BoxGeometry(x, y, z);
  const uv = g.getAttribute("uv");
  const spans = [
    [z, y],
    [z, y],
    [x, z],
    [x, z],
    [x, y],
    [x, y],
  ];
  for (let f = 0; f < 6; f++)
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * spans[f][0]) / 0.5, (uv.getY(i) * spans[f][1]) / 0.32);
    }
  return g;
}

const lumpy = (radius: number, color: Tint, seed: number) =>
  faceted(new THREE.IcosahedronGeometry(radius, 1), (_c, f) => shade(color, jitter(f + seed) * 0.95));

const BACK_VERT = `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vCard;
uniform mat4 uToCard;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vCard = (uToCard * world).xyz;
  vNormal = normalize(mat3(uToCard) * mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const BACK_FRAG = `
#define LAMPS 5
#define LINES 12
uniform vec3 uTint;
uniform vec3 uLamps[LAMPS];
uniform vec4 uLines[LINES];
uniform int uLineCount;
uniform float uMarquee;
uniform float uGlow;
#ifdef USE_MAP
uniform sampler2D map;
#endif
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vCard;
void main() {
  vec3 base = uTint;
  #ifdef USE_MAP
  base *= texture2D(map, vUv).rgb;
  #endif
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  float pools = 0.0;
  for (int i = 0; i < LAMPS; i++) {
    vec3 d = uLamps[i] - vCard;
    float r2 = dot(d, d);
    pools += (0.45 + 0.55 * max(dot(n, normalize(d)), 0.0)) * 1.6 / (1.0 + r2 / 140.0);
  }
  float strings = 0.0;
  for (int i = 0; i < LINES; i++) {
    if (i >= uLineCount) break;
    vec2 q = abs(vCard.xy - uLines[i].xy) - uLines[i].zw;
    float d = length(max(q, 0.0));
    strings += exp(-d / 3.5);
  }
  float facing = 0.5 + 0.5 * max(dot(n, vec3(0.0, 0.35, -0.94)), 0.0);
  float warm = (0.34 + 0.38 * min(strings, 1.2) * (0.7 + 0.5 * uMarquee) + pools) * facing;
  vec3 light = vec3(0.2, 0.23, 0.36) + vec3(1.0, 0.74, 0.48) * warm;
  gl_FragColor = vec4(min(base * light + base * uGlow, vec3(1.0)), 1.0);
}`;

export type BackLight = { toCard: THREE.Matrix4; marquee: { value: number } };

function backMaterial(uniforms: Record<string, THREE.IUniform>, tint: Tint, map?: THREE.Texture, glow = 0) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: BACK_VERT,
    fragmentShader: BACK_FRAG,
    uniforms: { ...uniforms, uTint: { value: tint_(tint) }, uGlow: { value: glow }, map: { value: map ?? null } },
  });
  if (map) mat.defines = { USE_MAP: "" };
  return mat;
}

const tint_ = (t: Tint) => new THREE.Vector3(...col(t));

export const BULB_GAP = 3;

export function buildCardBack(layout: CardLayout) {
  const w = CARD_WIDTH[layout];
  const h = CARD_HEIGHT[layout];
  const group = new THREE.Group();
  const r = Math.min(w, h) * 0.04;
  const outline = new THREE.Shape();
  outline.moveTo(-w / 2 + r, -h / 2);
  outline.lineTo(w / 2 - r, -h / 2);
  outline.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  outline.lineTo(w / 2, h / 2 - r);
  outline.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  outline.lineTo(-w / 2 + r, h / 2);
  outline.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  outline.lineTo(-w / 2, -h / 2 + r);
  outline.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const toCard = new THREE.Matrix4();
  const marquee = { value: 0 };
  const inset = 3.2;
  const lamps = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ].map(([sx, sy]) => new THREE.Vector3(sx * (w / 2 - inset), sy * (h / 2 - inset), -1.2));
  lamps.push(new THREE.Vector3(0, -h / 2 - 1.2, -3.4));
  const lines = battens(layout).map((b) => new THREE.Vector4(b.center.x, b.center.y, b.size.x / 2, b.size.y / 2));
  while (lines.length < 12) lines.push(new THREE.Vector4(1e4, 1e4, 0, 0));
  const uniforms = { uToCard: { value: toCard }, uLamps: { value: lamps }, uLines: { value: lines.slice(0, 12) }, uLineCount: { value: Math.min(12, battens(layout).length) }, uMarquee: marquee };
  const back = new THREE.Mesh(new THREE.ShapeGeometry(outline, 4), backMaterial(uniforms, [1, 1, 1], boardTexture()));
  back.rotation.y = Math.PI;
  back.position.z = -0.03;
  group.add(back);
  const parts: THREE.BufferGeometry[] = [];
  const bulbAt: THREE.Vector3[] = [];
  battens(layout).forEach((b, i) => {
    parts.push(part(chamferBox(b.size.x, b.size.y, b.size.z, 0.06), col(WOOD), { at: b.center.toArray() as [number, number, number], jitter: 0.06, seed: i }));
    const long = b.size.x > b.size.y;
    const span = long ? b.size.x : b.size.y;
    const count = Math.floor(span / BULB_GAP);
    for (let k = 0; k <= count; k++) {
      const u = -span / 2 + (span - count * BULB_GAP) / 2 + k * BULB_GAP;
      const edge = (long ? b.size.y : b.size.x) / 2 - 0.12;
      bulbAt.push(new THREE.Vector3(b.center.x + (long ? u : edge), b.center.y + (long ? edge : u), -BATTEN - 0.05));
    }
  });
  group.add(new THREE.Mesh(assemble(parts), backVertex(uniforms)));
  const bulbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 0), toon({ color: "gold", glow: 0.9, lit: false }), bulbAt.length);
  const m = new THREE.Matrix4();
  bulbAt.forEach((p, i) => bulbs.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
  bulbs.instanceMatrix.needsUpdate = true;
  group.add(bulbs);
  const light: BackLight = { toCard, marquee };
  return { group, light, bulbs };
}

function backVertex(uniforms: Record<string, THREE.IUniform>) {
  const mat = backMaterial(uniforms, [1, 1, 1]);
  mat.vertexColors = true;
  mat.vertexShader = BACK_VERT.replace("void main() {", "varying vec3 vColor;\nvoid main() {\n  vColor = color;");
  mat.fragmentShader = BACK_FRAG.replace("varying vec2 vUv;", "varying vec2 vUv;\nvarying vec3 vColor;").replace("vec3 base = uTint;", "vec3 base = uTint * vColor;");
  return mat;
}

const BOARD = 24;

function boardTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#8a7560";
  ctx.fillRect(0, 0, 256, 256);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 140; i++) {
    const y = rand() * 256;
    ctx.fillStyle = rand() < 0.5 ? "rgba(60,40,25,0.10)" : "rgba(255,235,205,0.07)";
    ctx.fillRect(0, y, 256, 1 + rand() * 3);
  }
  ctx.fillStyle = "#5a4636";
  for (const x of [0, 128]) ctx.fillRect(x, 0, 3, 256);
  for (const y of [0, 64, 128, 192]) ctx.fillRect(0, y, 256, 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / BOARD, 1 / BOARD);
  return tex;
}

export function battens(layout: CardLayout): Solid[] {
  const w = CARD_WIDTH[layout];
  const h = CARD_HEIGHT[layout];
  const r = Math.min(w, h) * 0.04;
  const t = 1.2;
  const out: Solid[] = [];
  const add = (x: number, y: number, sx: number, sy: number) => out.push({ center: new THREE.Vector3(x, y, -BATTEN / 2), size: new THREE.Vector3(sx, sy, BATTEN) });
  add(0, h / 2 - r, w - 2 * r, t);
  add(0, -h / 2 + r, w - 2 * r, t);
  add(-w / 2 + r, 0, t, h - 2 * r);
  add(w / 2 - r, 0, t, h - 2 * r);
  const toggles = Math.round(h / 40);
  for (let i = 1; i < toggles; i++) add(0, -h / 2 + (h * i) / toggles, w - 2 * r, t * 0.8);
  add(0, 0, t * 0.8, h - 2 * r);
  return out;
}

export function buildLoft(layout: CardLayout) {
  const edge = -CARD_HEIGHT[layout] / 2;
  const at = (x: number, s: number, a: number) => new THREE.Vector3(x, edge - s, -a);
  const group = new THREE.Group();
  const solids: Solid[] = [];
  const { deck, half, length, cage, pulley } = LOFT;
  const block = (x: [number, number], s: [number, number], a: [number, number], material: THREE.Material | null, solid = true, geometry?: THREE.BufferGeometry) => {
    const center = at((x[0] + x[1]) / 2, (s[0] + s[1]) / 2, (a[0] + a[1]) / 2);
    const size = new THREE.Vector3(x[1] - x[0], s[1] - s[0], a[1] - a[0]);
    if (material) {
      const m = new THREE.Mesh(geometry ?? new THREE.BoxGeometry(size.x, size.y, size.z), material);
      m.position.copy(center);
      group.add(m);
    }
    if (solid) solids.push({ center, size });
  };

  const steel = toon({ color: STEEL });
  const grate = toon({ color: mix("muted", "starlight", 0.2) });
  block([-half, half], [0.2, length], [deck - 0.15, deck], grate);
  for (const x of [-half + 0.08, half - 0.08]) block([x - 0.08, x + 0.08], [0.2, length], [deck - 0.35, deck - 0.15], steel, false);
  for (let s = 1.4; s < length; s += 1.6) block([-half, half], [s - 0.05, s + 0.05], [deck - 0.3, deck - 0.15], steel, false);

  const rail = toon({ color: mix("gold", "dusk", 0.35) });
  for (const x of [-half, half]) {
    for (let s = 1.3; s <= length + 0.01; s += 1.45) block([x - 0.04, x + 0.04], [s - 0.04, s + 0.04], [deck, deck + 1.1], rail, false);
    block([x - RAIL / 2, x + RAIL / 2], [0.7, length], [deck + 1.05, deck + 1.13], rail, false);
    block([x - 0.03, x + 0.03], [0.7, length], [deck + 0.55, deck + 0.6], rail, false);
    block([x - RAIL / 2, x + RAIL / 2], [0.7, length + 0.1], [deck, deck + 1.13], null);
  }
  block([-half, half], [length - 0.04, length + 0.04], [deck + 1.05, deck + 1.13], rail, false);
  block([-half, half], [length - 0.03, length + 0.03], [deck + 0.55, deck + 0.6], rail, false);
  block([-half, half], [length, length + 0.1], [deck, deck + 1.13], null);

  const bricks = brickTexture();
  const brick = (x: [number, number], s: [number, number], a: [number, number]) => block(x, s, a, toon({ color: [1, 1, 1], map: bricks }), true, brickBox(x[1] - x[0], s[1] - s[0], a[1] - a[0]));
  brick([-1.6, -LOFT.doorHalf - 0.05], [0.2, 0.7], [deck, deck + LOFT.wall]);
  brick([LOFT.doorHalf + 0.05, 1.6], [0.2, 0.7], [deck, deck + LOFT.wall]);
  brick([-LOFT.doorHalf - 0.05, LOFT.doorHalf + 0.05], [0.2, 0.7], [deck + 2.5, deck + LOFT.wall]);
  const lamp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialTexture([
        [0, "rgba(255,255,255,1)"],
        [0.25, "rgba(255,207,63,0.75)"],
        [1, "rgba(255,207,63,0)"],
      ]),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  lamp.scale.setScalar(1.4);
  lamp.position.copy(at(0, 0.85, deck + 3.0));
  group.add(lamp);

  block([0.98, 1.14], [9.72, 9.88], [deck, deck + pulley + 0.1], steel);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1), steel);
  const armFrom = at(1.06, 9.8, deck + pulley);
  const armTo = at(0, LOFT_REACH, deck + pulley);
  arm.position.copy(armFrom).add(armTo).multiplyScalar(0.5);
  arm.scale.z = armFrom.distanceTo(armTo) + 0.1;
  arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), armTo.clone().sub(armFrom).normalize());
  group.add(arm);
  const wheel = new THREE.Mesh(
    assemble([
      part(spun([[0, -0.07], [0.27, -0.07], [0.28, -0.05], [0.2, -0.015], [0.2, 0.015], [0.28, 0.05], [0.27, 0.07], [0, 0.07]], 16, Math.PI / 16), STEEL, { jitter: 0.05 }),
      part(rod(0.05, 0.2, 8), mix("dusk", "ink", 0.3)),
    ]),
    toon({ vertexColors: true }),
  );
  wheel.position.copy(at(0, LOFT_REACH, deck + pulley - 0.22));
  wheel.rotation.set(0, 0, Math.PI / 2);
  group.add(wheel);
  const bag = new THREE.Mesh(lumpy(0.32, WOOD, 3), toon({ vertexColors: true }));
  bag.scale.set(1, 0.8, 1.25);
  bag.position.copy(at(0.55, 10.7, deck + 1.9));
  group.add(bag);
  const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 4), toon({ color: HEMP }));
  tie.position.copy(at(0.55, 10.7, deck + 2.75));
  tie.rotation.x = Math.PI / 2;
  group.add(tie);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 3, 6), new THREE.MeshBasicMaterial({ visible: false }));
  grip.position.copy(at(0, LOFT_REACH, deck + 1.2));
  grip.rotation.x = Math.PI / 2;
  group.add(grip);

  return {
    group,
    solids,
    grip,
    top: at(0, LOFT_REACH, deck + pulley - 0.44),
    arrive: at(0, 2.2, deck),
    end: at(0, length - 0.8, deck),
    out: new THREE.Vector3(0, -1, 0),
    up: new THREE.Vector3(0, 0, -1),
    region: [at(-CARD_WIDTH[layout] / 2, -CARD_HEIGHT[layout], deck - 1), at(CARD_WIDTH[layout] / 2, length + 0.5, deck + cage)],
    door: (local: THREE.Vector3) => local.y - edge > LOFT.through && Math.abs(local.x) < 1 && -local.z > deck - 0.3 && -local.z < deck + 2.5,
    at,
    edge,
  };
}

export function buildRopeFoot() {
  const group = new THREE.Group();
  const steel = STEEL;
  const coil: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2 * 2.6;
    const r = 0.2 + 0.025 * Math.sin(i * 1.3);
    coil.push(new THREE.Vector3(-0.42 + Math.cos(a) * r, 0.035 + (i / 40) * 0.07, 0.22 + Math.sin(a) * r));
  }
  coil.push(new THREE.Vector3(-0.2, 0.12, 0.15), new THREE.Vector3(-0.08, 0.5, 0.1), new THREE.Vector3(0, 0.95, 0.13));
  const geometry = assemble([
    part(spun([[0, -0.08], [0.1, -0.08], [0.1, 1.2], [0.085, 1.26], [0.05, 1.29], [0, 1.29]], 8, Math.PI / 8), col(WOOD), { jitter: 0.06 }),
    part(rod(0.108, 0.06, 8), steel, { at: [0, 0.22, 0] }),
    part(rod(0.108, 0.06, 8), steel, { at: [0, 1.08, 0] }),
    part(ring(0.05, 0.014, 4, 12), steel, { at: [0, 1.33, 0], rot: [0, Math.PI / 2, 0] }),
    part(rod(0.02, 0.06, 6), steel, { at: [0, 1.285, 0] }),
    part(chamferBox(0.34, 0.065, 0.07, 0.018), steel, { at: [0, 0.95, 0.16] }),
    part(rod(0.018, 0.06, 6), steel, { at: [-0.08, 0.95, 0.11], rot: [Math.PI / 2, 0, 0] }),
    part(rod(0.018, 0.06, 6), steel, { at: [0.08, 0.95, 0.11], rot: [Math.PI / 2, 0, 0] }),
    part(tube(coil, 0.035, 90, 5), col(HEMP), { jitter: 0.05 }),
    part(chamferBox(0.5, 0.17, 0.3, 0.07), col(HEMP), { at: [0.4, 0.085, 0.12], rot: [0, 0.35, 0], jitter: 0.08 }),
    part(chamferBox(0.48, 0.16, 0.29, 0.07), shade(HEMP, 0.88), { at: [0.38, 0.24, 0.1], rot: [0, -0.2, 0.04], jitter: 0.08 }),
    part(rod(0.03, 0.08, 6), shade(HEMP, 0.7), { at: [0.6, 0.24, 0.145], rot: [0, -0.2, Math.PI / 2] }),
    part(rod(0.03, 0.08, 6), shade(HEMP, 0.7), { at: [0.62, 0.085, 0.04], rot: [0, 0.35, Math.PI / 2] }),
  ]);
  group.add(new THREE.Mesh(geometry, toon({ vertexColors: true })));
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.6, 6), new THREE.MeshBasicMaterial({ visible: false }));
  grip.position.y = 1.4;
  group.add(grip);
  return { group, grip, anchor: new THREE.Vector3(0, 1.25, 0) };
}

export function buildRope() {
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 5, 1, true), toon({ color: HEMP }));
  rope.frustumCulled = false;
  const y = new THREE.Vector3(0, 1, 0);
  const d = new THREE.Vector3();
  return {
    rope,
    span(from: THREE.Vector3, to: THREE.Vector3) {
      d.subVectors(to, from);
      rope.position.copy(from).addScaledVector(d, 0.5);
      rope.scale.set(1, d.length(), 1);
      rope.quaternion.setFromUnitVectors(y, d.normalize());
    },
  };
}
