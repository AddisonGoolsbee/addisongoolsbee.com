import * as THREE from "three";
import { palette } from "../../palette";
import { Builder, bakedMaterial, canvasTexture, color, hash, litMaterial, rockLathe, type BakeLight } from "./geo";
import { frameOf, placeOn } from "../../engine/portals";
import { buildHatchShaft, type HatchShaft } from "../../engine/props/hatchShaft";
import { ANTE, COLUMN, CRATES, DOOR, FACE_Z, SHAFT, SLAB, type V3 } from "./layout";
import { buildMural, footprints, lampPosition, lamps, muralAim, muralEye, mushrooms } from "./puzzle";

export const ROCK = color("#8f8d8a");
const FLOOR = color("#85827c");
const STONE = color("#bdb6a6");
const PLATE = color("#4b536a");
const WOOD = color("#8c6338");
const IRON = color("#2b2f3a");
const LAMP_LIGHT = color("#ffd08a");
const TEAL_LIGHT = color("#40e6d2");
const MOONLIGHT = color("#a9bbff");

export const anteAmbient = { sky: color("#3a4670"), ground: color("#1a1a20") };

export const lampWorld = lamps.map((l) => lampPosition(l, 0.55 + (l.inset ?? 0)));

export const mushroomCaps = mushrooms.flatMap((cluster, ci) =>
  Array.from({ length: cluster.count }, (_, i) => {
    const a = i * 2.4 + ci;
    const r = i === 0 ? 0 : 0.18 + 0.1 * Math.sqrt(i);
    const h = 0.16 + 0.14 * hash(ci, i) + (i === 0 ? 0.08 : 0);
    return { x: cluster.x + Math.cos(a) * r, z: cluster.z + Math.sin(a) * r, h, cap: 0.09 + 0.05 * hash(i, ci, 3) + (i === 0 ? 0.04 : 0) };
  }),
);

function mushroom(b: Builder, m: (typeof mushroomCaps)[number]) {
  b.cylinder([m.x, 0, m.z], 0.035, 0.028, m.h, 6, color("#efe6d2"), { glow: 0.5 });
  b.cylinder([m.x, m.h - 0.02, m.z], m.cap, m.cap * 0.25, m.cap * 0.75, 8, color("#53e0cf"), { caps: true, glow: 1.6 });
  b.cylinder([m.x, m.h - 0.04, m.z], m.cap * 0.75, m.cap, 0.02, 8, color("#1f8f86"), { glow: 0.6 });
}

function lamp(b: Builder, p: V3, angle: number) {
  const a = (angle * Math.PI) / 180;
  const out: V3 = [Math.sin(a), 0, -Math.cos(a)];
  const back: V3 = [p[0] + out[0] * 0.5, p[1], p[2] + out[2] * 0.5];
  const steps = 4;
  for (let i = 0; i < steps; i++) {
    const u0 = i / steps;
    const u1 = (i + 1) / steps;
    const at = (u: number): V3 => [back[0] + (p[0] - back[0]) * u, p[1] + 0.32 - Math.sin(u * Math.PI) * 0.12 + u * 0.1, back[2] + (p[2] - back[2]) * u];
    const q0 = at(u0);
    const q1 = at(u1);
    b.box(
      [Math.min(q0[0], q1[0]) - 0.03, Math.min(q0[1], q1[1]) - 0.03, Math.min(q0[2], q1[2]) - 0.03],
      [Math.max(q0[0], q1[0]) + 0.03, Math.max(q0[1], q1[1]) + 0.03, Math.max(q0[2], q1[2]) + 0.03],
      IRON,
    );
  }
  b.cylinder([p[0], p[1] + 0.3, p[2]], 0.13, 0.05, 0.12, 6, IRON, { caps: true });
  b.cylinder([p[0], p[1] - 0.18, p[2]], 0.12, 0.12, 0.48, 6, color("#ffd98a"), { glow: 2.4 });
  b.cylinder([p[0], p[1] - 0.24, p[2]], 0.08, 0.14, 0.06, 6, IRON, { caps: true });
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * Math.PI * 2;
    const x = p[0] + Math.cos(t) * 0.13;
    const z = p[2] + Math.sin(t) * 0.13;
    b.box([x - 0.012, p[1] - 0.18, z - 0.012], [x + 0.012, p[1] + 0.3, z + 0.012], IRON);
  }
}

function footprint(b: Builder, x: number, z: number, yaw: number, col: THREE.Color) {
  const n = 10;
  const pt = (u: number, v: number): V3 => {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return [x + u * c - v * s, 0.012, z + u * s + v * c];
  };
  const shape = (cx: number, rx: number, rz: number) => {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      b.tri(pt(cx, 0), pt(cx + Math.cos(a1) * rx, Math.sin(a1) * rz), pt(cx + Math.cos(a0) * rx, Math.sin(a0) * rz), col, 0.35);
    }
  };
  shape(0.07, 0.11, 0.055);
  shape(-0.1, 0.06, 0.045);
}

function plaqueTexture() {
  return canvasTexture(384, 512, (g) => {
    const grad = g.createLinearGradient(0, 0, 384, 512);
    grad.addColorStop(0, "#e3c15f");
    grad.addColorStop(1, "#9c7a2a");
    g.fillStyle = grad;
    g.fillRect(0, 0, 384, 512);
    g.strokeStyle = "#5c4512";
    g.lineWidth = 10;
    g.strokeRect(14, 14, 356, 484);
    g.fillStyle = "#5c4512";
    for (const [x, y] of [
      [34, 34],
      [350, 34],
      [34, 478],
      [350, 478],
    ]) {
      g.beginPath();
      g.arc(x, y, 7, 0, Math.PI * 2);
      g.fill();
    }
    g.lineWidth = 6;
    g.beginPath();
    g.arc(192, 66, 22, 0, Math.PI * 2);
    g.stroke();
    g.fillRect(189, 40, 6, 14);
    g.textAlign = "center";
    const rows: [string, (y: number) => void, string][] = [
      [palette.turquoise, (y) => drawMushroom(g, 150, y), "#"],
      [palette.gold, (y) => drawLamp(g, 150, y), "#"],
      ["#f3f2ee", (y) => drawEye(g, 150, y), ""],
    ];
    rows.forEach(([tint, icon, mark], i) => {
      const y = 140 + i * 110;
      g.fillStyle = "rgba(40,28,6,0.55)";
      g.beginPath();
      g.roundRect(70, y - 44, 250, 88, 22);
      g.fill();
      g.fillStyle = tint;
      g.beginPath();
      g.arc(96, y, 14, 0, Math.PI * 2);
      g.fill();
      icon(y);
      g.fillStyle = "#f9e7b0";
      g.font = "600 50px Fredoka, Nunito, sans-serif";
      g.textBaseline = "middle";
      if (mark) g.fillText(mark, 255, y + 2);
      else drawFeet(g, 255, y);
      g.fillStyle = "#5c4512";
      g.font = "600 34px Nunito, sans-serif";
      g.fillText(i % 2 ? "↺" : "↻", 44, y);
    });
  });
}

function drawMushroom(g: CanvasRenderingContext2D, x: number, y: number) {
  g.fillStyle = "#efe6d2";
  g.fillRect(x - 7, y - 4, 14, 30);
  g.fillStyle = "#53e0cf";
  g.beginPath();
  g.ellipse(x, y - 4, 32, 24, 0, Math.PI, 0);
  g.fill();
}

function drawLamp(g: CanvasRenderingContext2D, x: number, y: number) {
  g.fillStyle = "#2b2f3a";
  g.fillRect(x - 14, y - 32, 28, 8);
  g.fillRect(x - 12, y + 22, 24, 8);
  g.fillStyle = "#ffd98a";
  g.fillRect(x - 11, y - 24, 22, 46);
}

function drawEye(g: CanvasRenderingContext2D, x: number, y: number) {
  g.fillStyle = "#f3f2ee";
  g.beginPath();
  g.ellipse(x, y, 34, 18, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#1a2138";
  g.beginPath();
  g.arc(x, y, 11, 0, Math.PI * 2);
  g.fill();
}

function drawFeet(g: CanvasRenderingContext2D, x: number, y: number) {
  g.fillStyle = "#f3f2ee";
  for (const [dx, flip] of [
    [-14, -1],
    [14, 1],
  ]) {
    g.beginPath();
    g.ellipse(x + dx, y - 8 + flip * 4, 9, 15, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(x + dx, y + 18 + flip * 4, 7, 7, 0, 0, Math.PI * 2);
    g.fill();
  }
}

function skyTexture() {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = palette.space;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) {
      const r = hash(i, 2) * 1.6 + 0.4;
      g.fillStyle = `rgba(232,237,255,${0.4 + hash(i, 5) * 0.6})`;
      g.beginPath();
      g.arc(hash(i) * 256, hash(i, 1) * 256, r, 0, Math.PI * 2);
      g.fill();
    }
  });
}

export function floorDisc(
  b: Builder,
  radii: number[],
  sides: number,
  base: THREE.Color,
  seed: number,
  opts: { cx?: number; cz?: number; paint?: (i: number, ri: number) => THREE.Color | null } = {},
) {
  const cx = opts.cx ?? 0;
  const cz = opts.cz ?? 0;
  const y = 0;
  const ring = (ri: number) =>
    Array.from({ length: sides }, (_, i) => {
      const a = ((i + (ri % 2) * 0.5) / sides) * Math.PI * 2;
      const last = ri === radii.length - 1;
      const r = radii[ri] + (last ? 0 : (hash(i, ri, seed) - 0.5) * 0.35);
      return [cx + Math.sin(a) * r, y + (last ? 0 : (hash(i, ri, seed + 1) - 0.5) * 0.008), cz - Math.cos(a) * r] as V3;
    });
  const tone = (i: number, ri: number) => (opts.paint?.(i, ri) ?? base).clone().multiplyScalar(0.86 + 0.28 * hash(i, ri, seed + 2));
  const first = ring(0);
  for (let i = 0; i < sides; i++) b.tri([cx, y, cz], first[(i + 1) % sides], first[i], tone(i, -1));
  for (let ri = 0; ri < radii.length - 1; ri++) {
    const lo = ring(ri);
    const hi = ring(ri + 1);
    for (let i = 0; i < sides; i++) {
      const n = (i + 1) % sides;
      b.tri(lo[i], hi[n], hi[i], tone(i, ri));
      b.tri(lo[i], lo[n], hi[n], tone(i, ri).multiplyScalar(0.96));
    }
  }
}

export interface Glows {
  points: THREE.Points;
  base: Float32Array;
  phase: Float32Array;
}

export function glowPoints(positions: V3[], tint: THREE.Color, size: number, texture: THREE.Texture): Glows {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions.flat(), 3));
  const base = new Float32Array(positions.length * 3);
  positions.forEach((_, i) => base.set([tint.r, tint.g, tint.b], i * 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(base.slice(), 3));
  const mat = new THREE.PointsMaterial({
    size,
    map: texture,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  return { points: new THREE.Points(geo, mat), base, phase: Float32Array.from(positions, (_, i) => hash(i, 9) * 10) };
}

export function flicker(g: Glows, t: number, level = 1) {
  const attr = g.points.geometry.getAttribute("color") as THREE.BufferAttribute;
  const arr = attr.array as Float32Array;
  for (let i = 0; i < g.phase.length; i++) {
    const p = g.phase[i];
    const f = level * (0.86 + 0.08 * Math.sin(t * 7.3 + p) + 0.06 * Math.sin(t * 17.1 + p * 3));
    arr[i * 3] = g.base[i * 3] * f;
    arr[i * 3 + 1] = g.base[i * 3 + 1] * f;
    arr[i * 3 + 2] = g.base[i * 3 + 2] * f;
  }
  attr.needsUpdate = true;
}

function buildShaft(): HatchShaft & { rails: THREE.Mesh } {
  const tube = buildHatchShaft(SHAFT.hatch - ANTE.ceiling);
  const ladder = buildHatchShaft(SHAFT.hatch);
  tube.rungs.geometry.dispose();
  ladder.lining.geometry.dispose();
  const group = new THREE.Group();
  placeOn(group, frameOf("shaft", "vault"));
  group.name = "vault-shaft";
  const rb = new Builder();
  for (const z of [-SHAFT.rail, SHAFT.rail]) rb.box([SHAFT.rungX - 0.03, -SHAFT.hatch, z - 0.03], [SHAFT.rungX + 0.03, ANTE.ceiling - SHAFT.hatch, z + 0.03], color("#6e5a2a"));
  const rails = new THREE.Mesh(rb.geometry(), litMaterial());
  group.add(tube.lining, ladder.rungs, rails);
  return { group, lining: tube.lining, rungs: ladder.rungs, rails, depth: SHAFT.hatch, depths: ladder.depths };
}

export function buildAntechamber(glowTex: THREE.Texture) {
  const group = new THREE.Group();
  const b = new Builder();
  const lights: BakeLight[] = [
    ...lampWorld.map((p) => ({ pos: p, color: LAMP_LIGHT, power: 1.25, range: 8 })),
    ...mushrooms.map((m) => ({ pos: [m.x, 0.4, m.z] as V3, color: TEAL_LIGHT, power: 0.9, range: 2.6 })),
    { pos: [0, 9, 0], color: MOONLIGHT, power: 1.1, range: 12 },
    { pos: [0, SHAFT.hatch - 1, 0], color: MOONLIGHT, power: 1.3, range: 16 },
  ];

  floorDisc(b, [1.25, 2.5, 3.8, 5.1, 6.0, ANTE.r + 0.3], 26, FLOOR, 5);

  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * Math.PI * 2;
    const a1 = ((i + 1) / 24) * Math.PI * 2;
    const at = (r: number, a: number): V3 => [Math.sin(a) * r, 0.02, -Math.cos(a) * r];
    const col = i % 2 ? PLATE : PLATE.clone().multiplyScalar(1.2);
    b.quad(at(1.05, a0), at(1.05, a1), at(1.25, a1), at(1.25, a0), i % 6 === 0 ? color(palette.gold) : col, i % 6 === 0 ? 0.3 : 0);
  }

  rockLathe(
    b,
    [
      [ANTE.r + 0.1, -0.1],
      [ANTE.r, 1.2],
      [ANTE.r - 0.05, 2.4],
      [ANTE.r - 0.2, ANTE.wallTop],
      [5.8, 4.5],
      [4.4, 5.15],
      [2.9, 5.5],
      [SHAFT.r + 0.05, ANTE.ceiling],
    ],
    30,
    ROCK,
    { cx: 0, cz: 0, seed: 3, bump: 0.07, skip: (a, y) => (Math.abs(a) < 24 && y < 4.7) },
  );

  const half = 3.4;
  const segs = 32;
  const cy = DOOR.y;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const onSquare = (a: number): V3 => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const k = half / Math.max(Math.abs(c), Math.abs(s));
      return [c * k, Math.max(-0.05, cy + s * k), FACE_Z];
    };
    const onCircle = (a: number): V3 => [Math.cos(a) * DOOR.frameR, cy + Math.sin(a) * DOOR.frameR, FACE_Z];
    const tone = PLATE.clone().multiplyScalar(0.92 + 0.16 * hash(i, 2));
    b.quad(onCircle(a0), onSquare(a0), onSquare(a1), onCircle(a1), tone);
  }
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const r = DOOR.frameR + 0.35;
    b.cylinder([Math.cos(a) * r, cy + Math.sin(a) * r, FACE_Z], 0.06, 0.045, 0.06, 6, color("#c9a24a"), { axis: "z", caps: true });
  }
  b.ring([0, cy, 0], DOOR.r + 0.02, DOOR.frameR, FACE_Z - 0.6, FACE_Z + 0.22, 32, color("#6b7590"), color("#3d4459"));
  b.ring([0, cy, 0], DOOR.frameR - 0.1, DOOR.frameR + 0.05, FACE_Z + 0.22, FACE_Z + 0.26, 32, color("#c9a24a"));

  b.box([SLAB.x - 1.2, 0, SLAB.z0], [SLAB.x, SLAB.y1, SLAB.z1], STONE, { jitter: 0.04 });
  for (let y = 0.65; y < SLAB.y1; y += 0.65) b.box([SLAB.x - 0.02, y - 0.015, SLAB.z0], [SLAB.x + 0.005, y + 0.015, SLAB.z1], STONE.clone().multiplyScalar(0.8));

  b.cylinder([COLUMN.x, 0, COLUMN.z], COLUMN.r, COLUMN.r * 0.92, ANTE.ceiling, 9, STONE, { jitter: 0.05 });
  b.cylinder([COLUMN.x, 0, COLUMN.z], COLUMN.r + 0.12, COLUMN.r + 0.08, 0.22, 9, STONE.clone().multiplyScalar(0.85), { caps: true });

  for (const c of CRATES) {
    b.box(c.min, c.max, WOOD, { jitter: 0.05, skipBottom: true });
    const [x0, y0, z0] = c.min;
    const [x1, y1, z1] = c.max;
    const dark = WOOD.clone().multiplyScalar(0.62);
    for (const [ax, az] of [
      [x0, z0],
      [x1, z0],
      [x0, z1],
      [x1, z1],
    ])
      b.box([ax - 0.035, y0, az - 0.035], [ax + 0.035, y1 + 0.01, az + 0.035], dark);
  }

  const mural = buildMural();
  const paint = color(palette.moonlit);
  for (let i = 0; i < mural.positions.length; i += 9) {
    const p = mural.positions;
    const v = (k: number): V3 => [p[i + k], p[i + k + 1], p[i + k + 2]];
    const [a, c, d] = [v(0), v(3), v(6)];
    const n = mural.normals.slice(i, i + 3);
    const e1 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const facing = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
    if (facing >= 0) b.tri(a, c, d, paint, 0.55);
    else b.tri(a, d, c, paint, 0.55);
  }

  const yaw = Math.atan2(muralAim[2] - muralEye[2], muralAim[0] - muralEye[0]);
  const side: [number, number] = [-Math.sin(yaw) * 0.14, Math.cos(yaw) * 0.14];
  footprint(b, footprints.x - side[0], footprints.z - side[1], yaw, paint);
  footprint(b, footprints.x + side[0], footprints.z + side[1], yaw, paint);

  mushroomCaps.forEach((m) => mushroom(b, m));
  lamps.forEach((l, i) => lamp(b, lampWorld[i], l.angle));

  b.bake(lights, anteAmbient);
  const mesh = new THREE.Mesh(b.geometry(), bakedMaterial());
  group.add(mesh);

  const sky = new THREE.Mesh(new THREE.CircleGeometry(SHAFT.r + 0.1, 16), new THREE.MeshBasicMaterial({ map: skyTexture(), fog: false }));
  sky.rotation.x = Math.PI / 2;
  sky.position.y = SHAFT.hatch + 0.4;
  group.add(sky);

  const hatch = new Builder();
  hatch.box([-SHAFT.r * 0.7, 0, 0], [SHAFT.r * 0.7, 0.08, SHAFT.r * 1.3], color("#8a867f"));
  hatch.box([-0.1, 0.08, 0.3], [0.1, 0.16, 0.6], color("#c9a24a"));
  const leaf = new THREE.Mesh(hatch.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
  leaf.position.set(0, SHAFT.hatch, -SHAFT.r * 0.65);
  leaf.rotation.x = -1.9;
  group.add(leaf);

  const lampGlow = glowPoints(lampWorld.map((p) => [p[0], p[1] + 0.05, p[2]] as V3), color("#ffbf55"), 1.5, glowTex);
  const capGlow = glowPoints(
    mushroomCaps.map((m) => [m.x, m.h + 0.03, m.z] as V3),
    color("#2fd6c4"),
    0.55,
    glowTex,
  );
  group.add(lampGlow.points, capGlow.points);
  const shaft = buildShaft();
  group.add(shaft.group);

  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), new THREE.MeshLambertMaterial({ map: plaqueTexture() }));
  plaque.position.set(3.38, 1.5, FACE_Z + 0.07);
  const backing = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.84, 0.07), new THREE.MeshLambertMaterial({ color: "#5c4512" }));
  backing.position.set(0, 0, -0.036);
  plaque.add(backing);
  group.add(plaque);

  return { group, plaque, lampGlow, capGlow, shaft };
}
