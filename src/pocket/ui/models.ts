import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  FrontSide,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  NormalBlending,
  OctahedronGeometry,
  PlaneGeometry,
  Shape,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
} from "three";
import type { ModelSpec } from "../types";
import { LOCK_SHAPES, outline, type LockShape } from "../../engine/props/lockShapes";
import { NEIGHBOR_MODELS } from "../../features/neighbor/models";
import { BASE_Y, serviceBell, TOP_Y } from "../../secrets/spots/bellModel";

export interface Model {
  root: Group;
  sway?: boolean;
  tick?: (t: number) => void;
}

const C = {
  ink: "#1a2138",
  night: "#121838",
  dusk: "#303f6f",
  paper: "#fff5dc",
  cream: "#fffdf6",
  gold: "#ffcf3f",
  goldDeep: "#b98a00",
  berry: "#ff4d6d",
  crystal: "#6fe9ff",
  portal: "#a26bff",
  lagoon: "#2fc6b3",
  seafoam: "#a8f0dd",
  plum: "#8f55e8",
  plumDeep: "#5e33a8",
  steel: "#9aa3b5",
  wood: "#b07a45",
  lint: "#b9b2d6",
  dust: "#8d8a86",
  turquoise: "#115e59",
};

type MatOpts = { metal?: number; rough?: number; glow?: string; glowAmount?: number; opacity?: number; additive?: boolean; side?: boolean };

function mat(color: string, o: MatOpts = {}): Material {
  const m = new MeshStandardMaterial({
    color,
    flatShading: true,
    metalness: o.metal ?? 0.05,
    roughness: o.rough ?? 0.75,
    emissive: new Color(o.glow ?? "#000000"),
    emissiveIntensity: o.glowAmount ?? 1,
    transparent: o.opacity !== undefined || !!o.additive,
    opacity: o.opacity ?? 1,
    blending: o.additive ? AdditiveBlending : NormalBlending,
    depthWrite: !o.additive,
    side: o.side ? DoubleSide : FrontSide,
  });
  return m;
}

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lumpy<T extends BufferGeometry>(geo: T, amount: number, seed: number): T {
  const pos = geo.getAttribute("position");
  const offsets = new Map<string, number>();
  const rand = rng(seed);
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let k = offsets.get(key);
    if (k === undefined) offsets.set(key, (k = 1 + (rand() - 0.5) * 2 * amount));
    v.multiplyScalar(k);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function faceColors(geo: BufferGeometry, palette: string[], seed: number) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const rand = rng(seed);
  const count = g.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const c = new Color();
  for (let f = 0; f < count; f += 3) {
    c.set(palette[Math.floor(rand() * palette.length)]);
    for (let k = 0; k < 3; k++) c.toArray(colors, (f + k) * 3);
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  return g;
}

const mesh = (geo: BufferGeometry, m: Material, at?: [number, number, number], rot?: [number, number, number]) => {
  const out = new Mesh(geo, m);
  if (at) out.position.set(...at);
  if (rot) out.rotation.set(...rot);
  return out;
};

const group = (...children: Object3D[]) => {
  const g = new Group();
  children.forEach((c) => g.add(c));
  return g;
};

function lintBall(seed = 3, size = 0.55) {
  const rand = rng(seed + 9);
  const ball = mesh(lumpy(new IcosahedronGeometry(size, 1), 0.22, seed), mat(C.lint, { rough: 1 }));
  const g = group(ball);
  for (let i = 0; i < 7; i++) {
    const dir = new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
    const strand = mesh(new CylinderGeometry(0.018, 0.03, size * 0.7, 3), mat("#dcd6f0", { rough: 1 }));
    strand.position.copy(dir.clone().multiplyScalar(size * 1.05));
    strand.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir);
    strand.rotateZ((rand() - 0.5) * 0.9);
    g.add(strand);
  }
  return g;
}

function vial() {
  const glass = mesh(new CylinderGeometry(0.34, 0.34, 1.05, 7), mat("#cfe8ff", { opacity: 0.32, rough: 0.1 }));
  const dust = mesh(lumpy(new CylinderGeometry(0.3, 0.3, 0.55, 7, 2), 0.06, 4), mat(C.dust, { rough: 1 }), [0, -0.24, 0]);
  const cork = mesh(new CylinderGeometry(0.22, 0.27, 0.24, 7), mat("#a8743f"), [0, 0.62, 0]);
  const label = mesh(new CylinderGeometry(0.345, 0.345, 0.22, 7, 1, true), mat(C.paper, { side: true }), [0, 0.12, 0]);
  const g = group(glass, dust, cork, label);
  g.rotation.z = 0.25;
  return g;
}

function hammer() {
  const handle = mesh(new CylinderGeometry(0.07, 0.09, 1.55, 6), mat(C.wood), [0, -0.15, 0]);
  const grip = mesh(new CylinderGeometry(0.1, 0.1, 0.45, 6), mat(C.dusk), [0, -0.72, 0]);
  const head = mesh(new BoxGeometry(0.5, 0.24, 0.26), mat(C.steel, { metal: 0.6, rough: 0.35 }), [0.05, 0.68, 0]);
  const face = mesh(new BoxGeometry(0.22, 0.3, 0.3), mat(C.steel, { metal: 0.6, rough: 0.35 }), [-0.28, 0.68, 0]);
  const pick = mesh(new ConeGeometry(0.13, 0.6, 4), mat(C.steel, { metal: 0.6, rough: 0.35 }), [0.58, 0.66, 0], [0, 0, -Math.PI / 2 - 0.15]);
  const g = group(handle, grip, head, face, pick);
  g.rotation.z = -0.55;
  return g;
}

function tornSheet(side: "left" | "right" | "whole") {
  const s = new Shape();
  const w = 0.62;
  const h = 0.85;
  const rand = rng(side === "left" ? 11 : 12);
  const tear = (x: number) => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 8; i++) pts.push([x + (rand() - 0.5) * 0.12, h - (i / 8) * 2 * h]);
    return pts;
  };
  if (side === "left") {
    s.moveTo(-w, -h);
    s.lineTo(-w, h);
    tear(w * 0.25).forEach(([x, y]) => s.lineTo(x, y));
  } else if (side === "right") {
    s.moveTo(w, h);
    s.lineTo(w, -h);
    tear(-w * 0.25).reverse().forEach(([x, y]) => s.lineTo(x, y));
  } else {
    s.moveTo(-w * 1.4, -h);
    s.lineTo(-w * 1.4, h);
    s.lineTo(w * 1.4, h);
    s.lineTo(w * 1.4, -h);
  }
  s.closePath();
  const geo = new ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false });
  const sheet = mesh(geo, [mat("#3b4f8f", { rough: 0.9 }), mat(C.paper)] as unknown as Material);
  const g = group(sheet);
  const starsAt: [number, number][] =
    side === "left"
      ? [[-0.4, 0.5], [-0.1, 0.25], [0.05, -0.15], [-0.35, -0.4], [-0.45, 0.05]]
      : side === "right"
        ? [[0.15, 0.55], [0.45, 0.2], [0.3, -0.35], [0.5, -0.6]]
        : [[-0.7, 0.5], [-0.4, 0.25], [-0.25, -0.15], [-0.65, -0.4], [0.1, 0.55], [0.45, 0.2], [0.35, -0.35], [0.7, -0.6]];
  const starMat = mat(C.gold, { glow: C.gold, glowAmount: 0.6 });
  for (const [x, y] of starsAt) g.add(mesh(new OctahedronGeometry(0.06, 0), starMat, [x, y, 0.07]));
  const lineMat = mat(C.gold, { glow: C.gold, glowAmount: 0.3, opacity: 0.6 });
  for (let i = 0; i < starsAt.length - 1; i++) {
    const [ax, ay] = starsAt[i];
    const [bx, by] = starsAt[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    g.add(mesh(new BoxGeometry(len, 0.012, 0.01), lineMat, [(ax + bx) / 2, (ay + by) / 2, 0.06], [0, 0, Math.atan2(by - ay, bx - ax)]));
  }
  if (side !== "left") {
    const x = side === "right" ? 0.18 : 0.15;
    const ring = mat(C.berry, { glow: C.berry, glowAmount: 0.5 });
    g.add(mesh(new TorusGeometry(0.14, 0.018, 3, 12), ring, [x, -0.05, 0.07]));
    g.add(mesh(new TorusGeometry(0.19, 0.014, 3, 12), ring, [x + 0.01, -0.04, 0.07], [0, 0, 0.4]));
  }
  if (side === "whole") g.add(mesh(new BoxGeometry(0.16, 1.75, 0.05), mat(C.cream, { opacity: 0.55 }), [-0.02, 0, 0.05], [0, 0, 0.05]));
  g.rotation.set(-0.35, 0, side === "whole" ? 0.08 : side === "left" ? 0.12 : -0.12);
  g.position.z = -0.02;
  return g;
}

function key(kind: LockShape) {
  const brass = mat(C.gold, { metal: 0.7, rough: 0.35 });
  const deep = mat(C.goldDeep, { metal: 0.7, rough: 0.4 });
  const s = new Shape();
  outline(kind).forEach(([x, y], i) => (i ? s.lineTo(x * 0.36, y * 0.36) : s.moveTo(x * 0.36, y * 0.36)));
  s.closePath();
  const bow = mesh(new ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 1, curveSegments: 3 }), brass, [0, 0.55, -0.05], [0, 0, 0.45]);
  const collar = mesh(new CylinderGeometry(0.12, 0.12, 0.08, 8), deep, [0, 0.12, 0]);
  const shaft = mesh(new CylinderGeometry(0.065, 0.065, 0.95, 6), brass, [0, -0.32, 0]);
  const bit = mesh(new BoxGeometry(0.28, 0.12, 0.08), deep, [0.13, -0.7, 0]);
  const tooth = mesh(new BoxGeometry(0.18, 0.08, 0.08), deep, [0.08, -0.5, 0]);
  const g = group(bow, collar, shaft, bit, tooth);
  g.rotation.z = -0.45;
  return g;
}

function token() {
  const ring = mesh(new TorusGeometry(0.5, 0.2, 5, 12), mat(C.gold, { metal: 0.75, rough: 0.3 }));
  ring.scale.z = 0.55;
  const g = group(ring);
  const mark = mat(C.goldDeep, { metal: 0.7, rough: 0.4 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.add(mesh(new BoxGeometry(0.05, 0.12, 0.05), mark, [Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.11], [0, 0, a]));
  }
  g.rotation.x = 0.35;
  return g;
}

function feather(bend = 0.25) {
  const s = new Shape();
  s.moveTo(0, -0.95);
  s.quadraticCurveTo(0.34, -0.3, 0.2, 0.55);
  s.quadraticCurveTo(0.08, 0.95, 0, 1.0);
  s.quadraticCurveTo(-0.16, 0.6, -0.26, 0.05);
  s.quadraticCurveTo(-0.24, -0.5, 0, -0.95);
  const geo = new ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, curveSegments: 4 });
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setZ(i, pos.getZ(i) + bend * y * y);
  }
  geo.computeVertexNormals();
  const vane = mesh(geo, mat(C.cream, { rough: 0.95 }));
  const tip = mesh(new ConeGeometry(0.13, 0.35, 4), mat(C.lagoon), [0.02, 0.82, bend * 0.7], [0.3, 0, 0]);
  const quill = mesh(new CylinderGeometry(0.02, 0.035, 2.05, 4), mat("#e9dcc0"), [0, 0, 0.12]);
  const g = group(vane, tip, quill);
  g.rotation.z = 0.6;
  return g;
}

function watch(running: boolean): Model {
  const metal = mat(C.gold, { metal: 0.7, rough: 0.3 });
  const caseMesh = mesh(new CylinderGeometry(0.62, 0.62, 0.2, 12), metal, undefined, [Math.PI / 2, 0, 0]);
  const face = mesh(new CylinderGeometry(0.52, 0.52, 0.22, 12), mat(running ? "#e6fffa" : C.cream), undefined, [Math.PI / 2, 0, 0]);
  const crown = mesh(new CylinderGeometry(0.09, 0.09, 0.16, 6), metal, [0, 0.72, 0]);
  const bow = mesh(new TorusGeometry(0.16, 0.035, 4, 10), metal, [0, 0.9, 0]);
  const handMat = mat(C.ink);
  const hour = new Group();
  hour.add(mesh(new BoxGeometry(0.05, 0.26, 0.02), handMat, [0, 0.12, 0]));
  const minute = new Group();
  minute.add(mesh(new BoxGeometry(0.035, 0.4, 0.02), handMat, [0, 0.19, 0]));
  hour.position.z = minute.position.z = 0.125;
  hour.rotation.z = -2.1;
  minute.rotation.z = -0.4;
  const g = group(caseMesh, face, crown, bow, hour, minute);
  const ticks = mat(C.dusk);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.add(mesh(new BoxGeometry(0.03, 0.07, 0.02), ticks, [Math.sin(a) * 0.43, Math.cos(a) * 0.43, 0.115], [0, 0, -a]));
  }
  if (running) g.add(mesh(new TorusGeometry(0.66, 0.03, 3, 24), mat(C.lagoon, { glow: C.lagoon, glowAmount: 1.2 })));
  g.rotation.x = -0.2;
  return {
    root: g,
    tick: running
      ? (t) => {
          minute.rotation.z = -0.4 + t * 2.4;
          hour.rotation.z = -2.1 + t * 0.2;
        }
      : undefined,
  };
}

function ice() {
  const cube = mesh(lumpy(new BoxGeometry(0.85, 0.85, 0.85, 2, 2, 2), 0.09, 7), mat(C.crystal, { opacity: 0.78, rough: 0.15, glow: "#1d6b88", glowAmount: 0.5 }));
  const chip = mesh(new OctahedronGeometry(0.16, 0), mat("#d8fbff", { opacity: 0.85, rough: 0.1 }), [0.62, -0.45, 0.2]);
  const g = group(cube, chip);
  g.rotation.set(0.5, 0.6, 0);
  return g;
}

function comet(): Model {
  const head = mesh(faceColors(lumpy(new IcosahedronGeometry(0.46, 1), 0.2, 5), ["#f4f7ff", "#dfe6f5", "#a3a6ad", "#c8d4e8"], 5), new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 }));
  const tail = mesh(new ConeGeometry(0.36, 1.5, 6, 1, true), mat(C.seafoam, { additive: true, opacity: 0.55, side: true }), [0.95, 0.3, 0], [0, 0, Math.PI / 2 + 0.3]);
  const tail2 = mesh(new ConeGeometry(0.2, 1.1, 5, 1, true), mat(C.gold, { additive: true, opacity: 0.5, side: true }), [0.75, 0.05, 0.1], [0, 0, Math.PI / 2 + 0.05]);
  const g = group(head, tail, tail2);
  g.position.x = -0.35;
  const root = group(g);
  return { root, tick: (t) => void (head.rotation.y = t * 1.5) };
}

function dropKit() {
  const f = feather(0.2);
  f.scale.setScalar(0.8);
  f.position.set(-0.32, 0.05, 0);
  f.rotation.z = 0.25;
  const h = hammer();
  h.scale.setScalar(0.78);
  h.position.set(0.3, 0, 0);
  h.rotation.z = -0.2;
  const string = mesh(new TorusGeometry(0.34, 0.035, 4, 12), mat(C.gold), [0, -0.15, 0.05], [Math.PI / 2, 0, 0]);
  string.scale.set(1.15, 1, 0.6);
  return group(f, h, string);
}

function proof() {
  const sheet = mesh(new BoxGeometry(0.95, 1.15, 0.03), mat(C.paper), [0, 0, 0]);
  const rollTop = mesh(new CylinderGeometry(0.08, 0.08, 1.05, 6), mat("#efe0b8"), [0, 0.6, 0.02], [0, 0, Math.PI / 2]);
  const rollBottom = mesh(new CylinderGeometry(0.08, 0.08, 1.05, 6), mat("#efe0b8"), [0, -0.6, 0.02], [0, 0, Math.PI / 2]);
  const ink = mat(C.dusk);
  const g = group(sheet, rollTop, rollBottom);
  for (let i = 0; i < 5; i++) g.add(mesh(new BoxGeometry(i === 0 ? 0.5 : 0.7 - (i % 2) * 0.15, 0.04, 0.01), ink, [-0.02, 0.38 - i * 0.14, 0.02]));
  const seal = mesh(new CylinderGeometry(0.2, 0.2, 0.07, 8), mat(C.gold, { metal: 0.6, rough: 0.35 }), [0.22, -0.3, 0.05], [Math.PI / 2, 0, 0]);
  const ribbon = mat(C.berry);
  g.add(seal);
  g.add(mesh(new BoxGeometry(0.09, 0.32, 0.02), ribbon, [0.16, -0.5, 0.03], [0, 0, 0.3]));
  g.add(mesh(new BoxGeometry(0.09, 0.32, 0.02), ribbon, [0.29, -0.5, 0.03], [0, 0, -0.3]));
  g.rotation.set(-0.2, 0, 0.1);
  return g;
}

function cometTail(): Model {
  const streak = mesh(new ConeGeometry(0.28, 2.1, 6, 1, true), mat(C.gold, { additive: true, opacity: 0.45, side: true, glow: C.gold, glowAmount: 0.35 }), undefined, [0, 0, Math.PI / 2]);
  const core = mesh(new ConeGeometry(0.12, 1.8, 5, 1, true), mat("#ffffff", { additive: true, opacity: 0.8, side: true }), undefined, [0, 0, Math.PI / 2]);
  const sparks = new Group();
  const sparkMat = mat("#fff3c4", { glow: C.gold, glowAmount: 1 });
  const rand = rng(21);
  for (let i = 0; i < 7; i++) sparks.add(mesh(new OctahedronGeometry(0.05 + rand() * 0.05, 0), sparkMat, [0.2 + i * 0.13, (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.4]));
  const g = group(streak, core, sparks);
  g.rotation.set(0.3, 0.2, 0.35);
  return { root: g, sway: true, tick: (t) => sparks.children.forEach((s, i) => s.position.setY(Math.sin(t * 3 + i) * 0.18)) };
}

function bentLight(): Model {
  const mass = mesh(new IcosahedronGeometry(0.32, 1), mat(C.night, { rough: 0.6 }));
  const rim = mesh(new TorusGeometry(0.42, 0.015, 3, 20), mat(C.portal, { additive: true, opacity: 0.6 }), undefined, [Math.PI / 2, 0, 0]);
  const curve = new CatmullRomCurve3([
    new Vector3(-1.1, 0.75, 0),
    new Vector3(-0.4, 0.55, 0),
    new Vector3(0.05, 0.5, 0.15),
    new Vector3(0.45, 0.25, 0.1),
    new Vector3(0.6, -0.3, 0),
    new Vector3(1.05, -0.85, 0),
  ]);
  const beam = mesh(new TubeGeometry(curve, 24, 0.055, 5), mat("#fff6d6", { glow: C.gold, glowAmount: 1.3 }));
  const halo = mesh(new TubeGeometry(curve, 24, 0.13, 5), mat(C.gold, { additive: true, opacity: 0.25 }));
  const g = group(mass, rim, beam, halo);
  return { root: g, tick: (t) => void (rim.rotation.z = t * 0.8) };
}

function spacetime(): Model {
  const geo = new PlaneGeometry(1.5, 1.5, 6, 6);
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, (Math.abs(((x / 0.25) % 2) - 1) - 0.5) * 0.28 + pos.getY(i) * pos.getY(i) * 0.15);
  }
  geo.computeVertexNormals();
  const sheet = mesh(geo, mat(C.plum, { side: true, glow: C.plumDeep, glowAmount: 0.4 }));
  const lines = new LineSegments(new EdgesGeometry(geo, 1), new LineBasicMaterial({ color: C.gold, transparent: true, opacity: 0.85 }));
  lines.position.z = 0.004;
  const star = mesh(new OctahedronGeometry(0.1, 0), mat("#fff3c4", { glow: C.gold, glowAmount: 1.2 }), [0.12, 0.1, 0.35]);
  const g = group(sheet, lines, star);
  g.scale.setScalar(0.8);
  g.rotation.set(-0.6, 0.3, 0.2);
  return { root: group(g), sway: true, tick: (t) => void star.scale.setScalar(1 + Math.sin(t * 4) * 0.25) };
}

function duster() {
  const ball = lintBall(8, 0.32);
  ball.position.set(0, -0.72, 0);
  const stick = mesh(new CylinderGeometry(0.045, 0.045, 1.0, 5), mat(C.wood), [0, -0.15, 0]);
  const tuft = new Group();
  for (let i = 0; i < 3; i++) {
    const f = feather(0.15);
    f.scale.setScalar(0.5);
    f.rotation.set(0, (i * Math.PI * 2) / 3, (i - 1) * 0.45);
    f.position.y = 0.72;
    tuft.add(f);
  }
  const g = group(ball, stick, tuft);
  g.rotation.z = -0.4;
  return g;
}

function sparkle(): Model {
  const star = mesh(new OctahedronGeometry(0.5, 0), mat("#fff3c4", { glow: C.gold, glowAmount: 1 }));
  star.scale.set(0.5, 1.3, 0.5);
  const cross = mesh(new OctahedronGeometry(0.5, 0), mat("#fff3c4", { glow: C.gold, glowAmount: 1 }));
  cross.scale.set(1.3, 0.5, 0.5);
  const small = mat(C.crystal, { glow: C.crystal, glowAmount: 0.8 });
  const g = group(star, cross, mesh(new OctahedronGeometry(0.12, 0), small, [0.7, 0.6, 0]), mesh(new OctahedronGeometry(0.09, 0), small, [-0.65, -0.55, 0.1]));
  return { root: group(g), tick: (t) => void g.scale.setScalar(1 + Math.sin(t * 3) * 0.06) };
}

export function sack(color = C.plum) {
  const pts = [
    [0.02, -0.62],
    [0.42, -0.55],
    [0.62, -0.25],
    [0.58, 0.1],
    [0.36, 0.38],
    [0.26, 0.46],
    [0.34, 0.62],
  ].map(([x, y]) => new Vector2(x, y));
  const body = mesh(new LatheGeometry(pts, 7), mat(color, { side: true }));
  const cord = mesh(new TorusGeometry(0.28, 0.05, 4, 10), mat(C.gold), [0, 0.44, 0], [Math.PI / 2, 0, 0]);
  return group(body, cord);
}

function miniUniverse(): Model {
  const star = mesh(new IcosahedronGeometry(0.3, 1), mat("#fff3c4", { glow: C.gold, glowAmount: 1.2 }));
  const orbits = new Group();
  const colors = [C.lagoon, C.berry, C.crystal];
  colors.forEach((c, i) => {
    const o = new Group();
    const r = 0.5 + i * 0.22;
    o.add(mesh(new TorusGeometry(r, 0.008, 3, 32), mat(C.seafoam, { additive: true, opacity: 0.4 }), undefined, [Math.PI / 2, 0, 0]));
    o.add(mesh(new IcosahedronGeometry(0.08 + i * 0.02, 0), mat(c), [r, 0, 0]));
    o.rotation.set(0.35 * (i - 1), i, 0.2 * i);
    orbits.add(o);
  });
  return { root: group(star, orbits), tick: (t) => orbits.children.forEach((o, i) => void (o.rotation.y = i + t * (1.2 - i * 0.3))) };
}

function pouchInPouch(): Model {
  const outer = sack();
  const inner = sack(C.lagoon);
  inner.scale.setScalar(0.38);
  inner.position.set(0, 0.75, 0.1);
  const star = mesh(new OctahedronGeometry(0.07, 0), mat("#fff3c4", { glow: C.gold, glowAmount: 1 }), [0, 1.08, 0.1]);
  const g = group(outer, inner, star);
  g.position.y = -0.2;
  return { root: g, tick: (t) => void (inner.rotation.y = -t * 2) };
}

function cookie(at: [number, number, number], rot: [number, number, number]) {
  const dough = mesh(new CylinderGeometry(0.27, 0.27, 0.08, 10), mat("#d39a5a", { rough: 0.95 }));
  const chips = [0, 1, 2, 3, 4].map((i) => mesh(new BoxGeometry(0.06, 0.03, 0.06), mat("#4a2a17"), [Math.cos(i * 2.4) * 0.15, 0.05, Math.sin(i * 2.4) * 0.15]));
  const g = group(dough, ...chips);
  g.position.set(...at);
  g.rotation.set(...rot);
  return g;
}

function cookieJar() {
  const profile = [
    [0.02, -0.62],
    [0.46, -0.62],
    [0.56, -0.52],
    [0.58, 0.18],
    [0.48, 0.34],
    [0.4, 0.4],
    [0.4, 0.5],
  ].map(([x, y]) => new Vector2(x, y));
  const glass = mesh(new LatheGeometry(profile, 12), mat("#d8f0ff", { opacity: 0.28, rough: 0.1, side: true }));
  const lid = mesh(new CylinderGeometry(0.45, 0.45, 0.12, 12), mat(C.berry), [0, 0.56, 0]);
  const knob = mesh(new IcosahedronGeometry(0.11, 1), mat(C.berry), [0, 0.7, 0]);
  const cookies = [cookie([0, -0.54, 0], [0, 0, 0]), cookie([0.05, -0.44, 0.04], [0.15, 0, 0.1]), cookie([-0.04, -0.33, -0.02], [-0.25, 0, 0.3]), cookie([0.08, -0.2, 0.05], [0.5, 0, -0.2])];
  return group(glass, lid, knob, ...cookies);
}

function testPage() {
  const sheet = mesh(new BoxGeometry(0.9, 1.2, 0.02), mat(C.cream));
  const header = mesh(new BoxGeometry(0.42, 0.1, 0.01), mat("#2a2f8f"), [0, 0.48, 0.015]);
  const inks = ["#00b7eb", "#ff2bd6", "#ffe600", "#1a1a1a", "#ff3030", "#30c030", "#2040d0"];
  const strips = inks.map((c, i) => mesh(new BoxGeometry(0.7, 0.07, 0.01), mat(c), [0, 0.28 - i * 0.09, 0.015]));
  const g = group(sheet, header, ...strips);
  g.rotation.z = 0.12;
  return g;
}

function generic(spec: ModelSpec): Model {
  const geos: Record<ModelSpec["shape"], () => BufferGeometry> = {
    gem: () => new OctahedronGeometry(0.6, 0),
    orb: () => lumpy(new IcosahedronGeometry(0.6, 1), 0.08, 2),
    box: () => new BoxGeometry(0.85, 0.85, 0.85),
    shard: () => new ConeGeometry(0.4, 1.3, 4),
    ring: () => new TorusGeometry(0.5, 0.16, 5, 12),
    disc: () => new CylinderGeometry(0.6, 0.6, 0.16, 10),
  };
  const body = mesh(geos[spec.shape](), mat(spec.color));
  const g = group(body);
  if (spec.accent) g.add(mesh(new OctahedronGeometry(0.14, 0), mat(spec.accent, { glow: spec.accent, glowAmount: 0.8 }), [0.45, 0.45, 0.3]));
  return { root: g };
}

const plain = (root: Group, sway = false): Model => ({ root, sway });

function bell() {
  const { root } = serviceBell();
  root.position.y = -(BASE_Y + TOP_Y) / 2;
  return group(root);
}

const BUILDERS: Record<string, () => Model> = {
  lint: () => plain(lintBall()),
  "moon-dust": () => plain(vial()),
  hammer: () => plain(hammer()),
  "chart-left": () => plain(tornSheet("left"), true),
  "chart-right": () => plain(tornSheet("right"), true),
  chart: () => {
    const g = tornSheet("whole");
    g.scale.setScalar(0.78);
    return plain(group(g), true);
  },
  token: () => plain(token()),
  feather: () => plain(feather(), true),
  watch: () => watch(false),
  "running-watch": () => watch(true),
  ice: () => plain(ice()),
  comet,
  "drop-kit": () => plain(dropKit()),
  proof: () => plain(proof(), true),
  "comet-tail": cometTail,
  "bent-light": bentLight,
  spacetime,
  duster: () => plain(duster()),
  "polished-sky": sparkle,
  "pocket-universe": miniUniverse,
  "all-the-way-down": pouchInPouch,
  "cookie-jar": () => plain(cookieJar()),
  "test-page": () => plain(testPage(), true),
  "service-bell": () => plain(bell()),
  ...Object.fromEntries(LOCK_SHAPES.map((k) => [`key-${k}`, () => plain(key(k), true)])),
  ...NEIGHBOR_MODELS,
};

export function buildModel(model: string | ModelSpec): Model {
  if (typeof model === "object") return generic(model);
  const build = BUILDERS[model];
  if (!build) throw new Error(`pocket has no model called ${model}`);
  return build();
}

export function disposeModel(m: Model) {
  m.root.traverse((o) => {
    const any = o as Mesh;
    any.geometry?.dispose();
    const mats = any.material;
    if (Array.isArray(mats)) mats.forEach((x) => x.dispose());
    else mats?.dispose();
  });
}
