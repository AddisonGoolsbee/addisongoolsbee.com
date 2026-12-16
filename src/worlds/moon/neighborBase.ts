import * as THREE from "three";
import { palette } from "../../palette";
import { assemble, chamferBox, lathe, part, ring, rod, strut } from "../../engine/style/shapes";
import { CARD_DIR, CARD_DISTANCE, RADIUS, SPAWN, surfaceRadius } from "./terrain";
import { col, mix, shade, toon, type ToonMaterial } from "./scene/look";
import { frame } from "./scene/props";
import { headingTowards, normalize, rotateAround, scale, surfacePoint, type V3 } from "./vec";

const towards = (degrees: number): V3 => {
  const a = (degrees * Math.PI) / 180;
  return [Math.sin(a), 0, -Math.cos(a)];
};

export const BASE_SITE: V3 = surfacePoint(SPAWN, towards(-120), 1.3);
export const BASE = {
  dome: 2.6,
  wall: 1.25,
  apex: 3.2,
  plinth: 3.1,
  door: { width: 0.9, height: 2.05, front: 3.35, back: 2.2, pier: 0.9, lintel: 2.62 },
  disc: 3.2,
  leaf: { z: 3.27, thick: 0.06, slide: 0.98 },
  stoop: { width: 1.7, depth: 0.62 },
  step: { depth: 0.42, top: -0.3, height: 0.6 },
  intercom: [0.86, 1.36] as [number, number],
};
export const DOOR_CENTRE = new THREE.Vector3(0, BASE.door.height / 2, BASE.disc);

export interface Solid {
  center: THREE.Vector3;
  size: THREE.Vector3;
}

export function basePlacement() {
  const up = normalize(BASE_SITE);
  const away = scale(headingTowards(BASE_SITE, SPAWN), -1);
  const side = rotateAround(away, up, Math.PI / 2);
  let floor = surfaceRadius(up);
  for (let i = 0; i < 24; i++) {
    const h = rotateAround(side, up, (i / 24) * Math.PI * 2);
    for (const r of [1.2, 2.4, 3.3, 4.0]) floor = Math.max(floor, surfaceRadius(surfacePoint(up, h, r / RADIUS)));
  }
  return { position: new THREE.Vector3(...scale(up, floor + 0.05)), quaternion: frame(up, away) };
}

export function doorFrame() {
  const { position, quaternion } = basePlacement();
  const origin = DOOR_CENTRE.clone().applyQuaternion(quaternion).add(position);
  const up = new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion);
  const forward = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion);
  return { origin: origin.toArray() as V3, up: up.toArray() as V3, forward: forward.toArray() as V3 };
}

const hull = mix("moonlit", "paper-dim", 0.35);
const steel = mix("dusk", "starlight", 0.35);
const trim = mix("dusk", "ink", 0.25);
const band = col("turquoise");
const verdigris = mix("lagoon-deep", "moonlit-lo", 0.4);

function shell() {
  const { dome, wall, apex, plinth } = BASE;
  const cap: [number, number][] = [];
  for (let i = 0; i <= 5; i++) {
    const t = (i / 5) * (Math.PI / 2);
    cap.push([i === 5 ? 0 : dome * Math.cos(t), wall + (apex - wall) * Math.sin(t)]);
  }
  const parts = [
    part(lathe([[0, -1.1], [plinth - 0.1, -1.1], [plinth + 0.06, -0.12], [plinth - 0.06, 0.02], [dome + 0.1, 0.02], [dome + 0.1, 0.08], [0, 0.08]], 10, Math.PI / 10), shade("paper-dim", 0.82), { seed: 2, jitter: 0.06 }),
    part(lathe([[dome, 0.05], [dome, wall], ...cap.slice(1)], 14, Math.PI / 14), hull, { seed: 5, jitter: 0.07 }),
    part(ring(dome + 0.02, 0.07, 4, 14), band, { at: [0, wall, 0], rot: [Math.PI / 2, 0, Math.PI / 14], jitter: 0.04 }),
    part(lathe([[0, apex - 0.05], [0.42, apex - 0.05], [0.46, apex + 0.04], [0.3, apex + 0.14], [0, apex + 0.16]], 10), steel, { seed: 9 }),
  ];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    parts.push(part(chamferBox(0.16, 0.5, 0.3, 0.03), trim, { at: [Math.sin(a) * (plinth - 0.05), -0.35, Math.cos(a) * (plinth - 0.05)], rot: [0, a, 0], seed: i }));
  }
  return assemble(parts);
}

function vestibule() {
  const { width, height, front, back, pier, lintel } = BASE.door;
  const half = width / 2;
  const depth = front - back;
  const mid = (front + back) / 2;
  const parts = [
    part(chamferBox(pier, lintel + 0.4, depth, 0.06), hull, { at: [-half - pier / 2, (lintel - 0.4) / 2, mid], seed: 21 }),
    part(chamferBox(pier, lintel + 0.4, depth, 0.06), hull, { at: [half + pier / 2, (lintel - 0.4) / 2, mid], seed: 22 }),
    part(chamferBox(width + 0.02, lintel - height, depth, 0.04), hull, { at: [0, (lintel + height) / 2, mid], seed: 23 }),
    part(chamferBox(width * 2 + pier * 2 + 0.12, 0.16, depth + 0.18, 0.05), trim, { at: [0, lintel + 0.06, mid + 0.02] }),
    part(chamferBox(width + 0.02, 0.42, depth, 0.03), shade("paper-dim", 0.82), { at: [0, -0.21, mid] }),
    part(chamferBox(BASE.stoop.width, 0.24, BASE.stoop.depth, 0.04), shade("paper-dim", 0.9), { at: [0, -0.12, front + BASE.stoop.depth / 2 - 0.02], seed: 24 }),
    part(chamferBox(BASE.stoop.width, BASE.step.height, BASE.step.depth, 0.04), shade("paper-dim", 0.84), { at: [0, BASE.step.top - BASE.step.height / 2, front + BASE.stoop.depth - 0.04 + BASE.step.depth / 2], seed: 25 }),
    part(chamferBox(0.06, height + 0.06, 0.06, 0.015), col("lagoon-deep"), { at: [-half - 0.03, height / 2, front + 0.01] }),
    part(chamferBox(0.06, height + 0.06, 0.06, 0.015), col("lagoon-deep"), { at: [half + 0.03, height / 2, front + 0.01] }),
    part(chamferBox(width + 0.12, 0.06, 0.06, 0.015), col("lagoon-deep"), { at: [0, height + 0.03, front + 0.01] }),
  ];
  for (const x of [-1, 1]) parts.push(part(chamferBox(0.05, 1.6, 0.04, 0.012), trim, { at: [x * (half + pier - 0.16), 1.05, front + 0.01] }));
  return assemble(parts);
}

function leaf() {
  const { width, height } = BASE.door;
  const { thick } = BASE.leaf;
  const parts = [
    part(chamferBox(width + 0.02, height + 0.02, thick, 0.02), steel, { seed: 31 }),
    part(chamferBox(width - 0.14, 0.05, thick + 0.012, 0.01), col("lagoon"), { at: [0, 0.1, 0] }),
    part(chamferBox(0.3, 0.05, thick + 0.02, 0.01), shade("ink", 1.2), { at: [0, -0.3, 0] }),
    part(ring(0.045, 0.014, 4, 10), trim, { at: [0, 0.6, thick / 2], jitter: 0.02 }),
    part(new THREE.IcosahedronGeometry(0.03, 0), shade("ink", 1.4), { at: [0, 0.6, thick / 2] }),
    part(chamferBox(0.035, 0.3, 0.05, 0.01), trim, { at: [width / 2 - 0.1, 0, thick / 2 + 0.01] }),
  ];
  return assemble(parts);
}

function intercom() {
  const parts = [part(chamferBox(0.22, 0.34, 0.05, 0.015), trim, { seed: 41 })];
  return assemble(parts);
}

function grille() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) parts.push(part(chamferBox(0.13, 0.018, 0.012, 0.004), [1, 1, 1], { at: [0, 0.07 - i * 0.035, 0.03], jitter: 0 }));
  return assemble(parts);
}

function porthole() {
  return assemble([part(ring(0.26, 0.05, 4, 12), trim, { jitter: 0.03 })]);
}

function trumpet(toward: THREE.Vector3) {
  const horn: [number, number][] = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    horn.push([0.05 + 0.6 * t ** 3, 1.7 * t]);
  }
  horn.push([0.6, 1.72], [0.55, 1.72]);
  const g = assemble([part(lathe(horn, 12), verdigris, { seed: 51, jitter: 0.06 }), part(ring(0.62, 0.035, 4, 14), shade(verdigris, 0.8), { at: [0, 1.71, 0], rot: [Math.PI / 2, 0, 0] })]);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), toward);
  return g.applyQuaternion(q);
}

function planter() {
  const parts = [part(chamferBox(0.62, 0.36, 0.42, 0.04), shade("paper-dim", 0.86), { at: [0, 0.18, 0], seed: 61 }), part(chamferBox(0.54, 0.04, 0.34, 0.01), mix("go", "ink", 0.55), { at: [0, 0.37, 0] })];
  const blooms: [number, number, number, keyof typeof palette][] = [
    [-0.18, 0.62, -0.05, "berry"],
    [0.02, 0.74, 0.06, "seafoam"],
    [0.19, 0.58, -0.04, "plum"],
  ];
  for (const [x, y, z, c] of blooms) {
    parts.push(part(strut(new THREE.Vector3(x * 0.7, 0.36, z), new THREE.Vector3(x, y, z), 0.012, 4), mix("go", "ink", 0.35), { jitter: 0 }));
    parts.push(part(new THREE.IcosahedronGeometry(0.06, 0), col(c), { at: [x, y + 0.03, z], jitter: 0.08 }));
    parts.push(part(new THREE.OctahedronGeometry(0.05, 0).scale(1.6, 0.4, 0.7), mix("go", "ink", 0.3), { at: [x * 0.85, 0.47, z], rot: [0, x * 9, 0.3] }));
  }
  return assemble(parts);
}

const warm = mix("gold-hi", "cream", 0.5);

function spill() {
  const { width, height, front } = BASE.door;
  const half = width / 2;
  const z0 = front + 0.012;
  const z1 = front + 1.6;
  const wide = 0.95;
  const stoop = front + BASE.stoop.depth - 0.04;
  const edge = half + ((wide - half) * (stoop - z0)) / (z1 - z0);
  const tris = (pts: number[][]) => {
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3));
    g.computeVertexNormals();
    return g;
  };
  const shaft = tris([
    [-half, height, z0], [wide, 0.03, z1], [half, height, z0],
    [-half, height, z0], [-wide, 0.03, z1], [wide, 0.03, z1],
    [-half, height, z0], [-half, 0.03, z0], [-wide, 0.03, z1],
    [half, height, z0], [wide, 0.03, z1], [half, 0.03, z0],
  ]);
  const pool = tris([
    [-half, 0.035, z0], [half, 0.035, z0], [edge, 0.035, stoop],
    [-half, 0.035, z0], [edge, 0.035, stoop], [-edge, 0.035, stoop],
  ]);
  const group = new THREE.Group();
  group.add(
    new THREE.Mesh(shaft, toon({ color: warm, lit: false, opacity: 0.13, side: THREE.DoubleSide })),
    new THREE.Mesh(pool, toon({ color: warm, lit: false, opacity: 0.3, side: THREE.DoubleSide })),
  );
  return group;
}

const MAT = { text: "GO AWAY", width: 256, height: 160, border: 14, room: 176 };

export function matTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = MAT.width;
  canvas.height = MAT.height;
  const ctx = canvas.getContext("2d")!;
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.NoColorSpace;
  const paint = () => {
    ctx.fillStyle = palette.dusk;
    ctx.fillRect(0, 0, MAT.width, MAT.height);
    ctx.strokeStyle = palette["moonlit-lo"];
    ctx.lineWidth = 6;
    ctx.strokeRect(MAT.border, MAT.border, MAT.width - 2 * MAT.border, MAT.height - 2 * MAT.border);
    ctx.fillStyle = palette["moonlit-lo"];
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "600 60px Fredoka";
    const size = Math.min(60, Math.floor((60 * MAT.room) / ctx.measureText(MAT.text).width));
    ctx.font = `600 ${size}px Fredoka`;
    ctx.fillText(MAT.text, MAT.width / 2, MAT.height / 2 + 2);
    t.needsUpdate = true;
  };
  paint();
  void document.fonts.load("600 60px Fredoka").then(paint);
  return t;
}

export function buildBase(moved = false) {
  const group = new THREE.Group();
  const { position, quaternion } = basePlacement();
  group.position.copy(position);
  group.quaternion.copy(quaternion);
  group.updateMatrixWorld(true);

  const lit = toon({ vertexColors: true, clip: true });
  group.add(new THREE.Mesh(shell(), lit), new THREE.Mesh(vestibule(), lit));

  const dark = new THREE.Mesh(chamferBox(BASE.door.width + 0.1, BASE.door.height + 0.1, 0.05, 0.01), toon({ color: moved ? warm : "ink", lit: false, clip: true }));
  dark.position.set(0, BASE.door.height / 2, BASE.door.back + 0.4);
  group.add(dark);

  const glass = toon({ color: mix("gold-hi", "cream", 0.5), glow: 1.1 }) as ToonMaterial;
  const portholes = new THREE.Group();
  for (const a of [-1.15, -2.2, 2.2, 1.15]) {
    const p = new THREE.Group();
    p.position.set(Math.sin(a) * (BASE.dome + 0.02), 0.82, Math.cos(a) * (BASE.dome + 0.02));
    p.rotation.y = a;
    p.add(new THREE.Mesh(porthole(), lit));
    const pane = new THREE.Mesh(new THREE.CircleGeometry(0.24, 10), glass);
    pane.position.z = 0.01;
    p.add(pane);
    portholes.add(p);
  }
  group.add(portholes);

  const slide = new THREE.Group();
  slide.position.set(0, BASE.door.height / 2, BASE.leaf.z);
  const leafMesh = new THREE.Mesh(leaf(), lit);
  slide.add(leafMesh);
  group.add(slide);

  const box = new THREE.Group();
  box.position.set(BASE.intercom[0], BASE.intercom[1], BASE.door.front + 0.025);
  box.add(new THREE.Mesh(intercom(), lit));
  const speaker = toon({ color: "lagoon", glow: 0.15 }) as ToonMaterial;
  box.add(new THREE.Mesh(grille(), speaker));
  const button = new THREE.Mesh(assemble([part(rod(0.026, 0.03, 8), col("gold"), { rot: [Math.PI / 2, 0, 0], jitter: 0.03 })]), toon({ vertexColors: true, glow: 0.1 }));
  button.position.set(0, -0.1, 0.035);
  box.add(button);
  const intercomPick = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.2), new THREE.MeshBasicMaterial({ visible: false }));
  box.add(intercomPick);
  group.add(box);

  const doorPick = new THREE.Mesh(new THREE.BoxGeometry(BASE.door.width, BASE.door.height, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
  doorPick.position.set(0, BASE.door.height / 2, BASE.door.front - 0.05);
  group.add(doorPick);

  const doormat = new THREE.Mesh(chamferBox(0.96, 0.03, 0.56, 0.012), toon({ color: [1, 1, 1], map: matTexture() }));
  const uv = doormat.geometry.getAttribute("position");
  const uvs = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) uvs.set([uv.getX(i) / 0.96 + 0.5, 0.5 - uv.getZ(i) / 0.56], i * 2);
  doormat.geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  doormat.position.set(0, 0.015, BASE.door.front + 0.32);
  group.add(doormat);

  if (moved) group.add(spill());

  const pot = new THREE.Mesh(moved ? part(chamferBox(0.62, 0.012, 0.42, 0.01), shade("paper-dim", 0.7), { at: [0, 0.006, 0] }) : planter(), lit);
  pot.position.set(-1.25, 0, BASE.door.front + 0.36);
  pot.rotation.y = 0.12;
  group.add(pot);

  const card = new THREE.Vector3(...scale(CARD_DIR, CARD_DISTANCE));
  const mount = new THREE.Vector3(-0.55, BASE.apex - 0.2, -0.55);
  const aim = group.worldToLocal(card.clone()).sub(mount).normalize();
  const horn = new THREE.Mesh(trumpet(aim), lit);
  horn.position.copy(mount);
  group.add(horn);

  const solids: Solid[] = [];
  const add = (center: [number, number, number], size: [number, number, number]) => solids.push({ center: new THREE.Vector3(...center), size: new THREE.Vector3(...size) });
  const { width, front, back, pier, lintel, height } = BASE.door;
  const mid = (front + back) / 2;
  const depth = front - back;
  add([-width / 2 - pier / 2, (lintel - 0.4) / 2, mid], [pier, lintel + 0.4, depth]);
  add([width / 2 + pier / 2, (lintel - 0.4) / 2, mid], [pier, lintel + 0.4, depth]);
  add([0, (lintel + height) / 2, mid], [width, lintel - height, depth]);
  add([0, -0.21, mid], [width, 0.42, depth]);
  add([0, -0.12, front + BASE.stoop.depth / 2 - 0.02], [BASE.stoop.width, 0.24, BASE.stoop.depth]);
  add([0, BASE.step.top - BASE.step.height / 2, front + BASE.stoop.depth - 0.04 + BASE.step.depth / 2], [BASE.stoop.width, BASE.step.height, BASE.step.depth]);
  add([0, height / 2, back + 0.25], [width, height, 0.5]);
  if (!moved) add([-1.25, 0.2, front + 0.36], [0.62, 0.4, 0.42]);

  const domePoints: THREE.Vector3[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    for (const [r, y] of [[BASE.plinth, -0.75], [BASE.plinth, 0.08], [BASE.dome, BASE.wall], [BASE.dome * 0.6, BASE.apex - 0.5]] as const) domePoints.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r));
  }
  domePoints.push(new THREE.Vector3(0, BASE.apex + 0.16, 0));

  return { group, slide, leaf: leafMesh, doorPick, intercomPick, box, speaker, glass, solids, domePoints };
}

export type BaseView = ReturnType<typeof buildBase>;
