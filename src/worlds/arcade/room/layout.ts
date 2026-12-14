import * as THREE from "three";
import { PLANET, planetCenter } from "./site";

export type Zone = "rotunda" | "gallery" | "loft" | "back" | "roof" | "sign" | "cage" | "planet";

export interface Slot {
  zone: Zone;
  at: [number, number, number];
  yaw: number;
  up?: [number, number, number];
  quat?: [number, number, number, number];
}

export const AXIS = 0.8;
export const HALL = {
  x0: 10,
  x1: 30,
  part: 24,
  z0: AXIS - 4,
  z1: AXIS + 4,
  wall: 0.2,
  floor: 0.25,
  door: { z0: AXIS - 0.8, z1: AXIS + 0.8, h: 2.6 },
  loft: { y: 3, slab: 0.2, depth: 2.3, rail: 0.9, railW: 0.2 },
  roof: { y: 5.6, slab: 0.2, back: 0.5 },
  windows: { y0: 3.9, y1: 5.2 },
  catwalk: { x0: 22.4, x1: 23.6 },
  beams: [13, 16, 19, 22],
  beamW: 0.4,
  beamH: 0.4,
};
export const WELL = { z0: HALL.z0 + HALL.wall + HALL.loft.depth, z1: HALL.z1 - HALL.wall - HALL.loft.depth };
export const EAVES = { z0: WELL.z0 - HALL.roof.back, z1: WELL.z1 + HALL.roof.back };
export const BRIDGE = { x0: 6.2, x1: HALL.x0, z0: AXIS - 0.8, z1: AXIS + 0.8, slab: 0.2, rail: 0.8 };
export const SIGN_BOX = { x0: 16.7, x1: 17.9, z0: WELL.z0 + 0.5, z1: WELL.z0 + 1.3, y0: 4.3, y1: 4.6 };
export const BACK = {
  walk: { x0: HALL.part + HALL.wall / 2, x1: 28.4, z0: HALL.z0 + HALL.wall, z1: HALL.z0 + HALL.wall + 1.6 },
  stair: { x0: 28.4, x1: HALL.x1 - HALL.wall, steps: 16, rise: 0.1875, tread: 0.3, rail: HALL.loft.rail, foot: 2 },
  upper: { z0: HALL.z0 + HALL.wall + 0.2, z1: HALL.z0 + HALL.wall + 1.6, y1: 5.2 },
};
export const CAGE = { x0: 7, x1: 9.4, z0: AXIS - 3.4, z1: AXIS - 1.4, floor: -3.6, roof: -1.1, slab: 0.2, wall: 0.1, hole: { x: 8.75, z: AXIS - 2.4, sx: 1.1, sz: 1.2 } };
export const SIGN_TOP = { x0: -1.8, x1: 1.8, z0: -6.95, z1: -4.95, y: 4.45, slab: 0.14 };
export const GIRDER = { from: [HALL.x0 + 0.2, HALL.roof.y + HALL.roof.slab, HALL.z0 + 1.1] as const, to: [SIGN_TOP.x1 - 0.2, SIGN_TOP.y, SIGN_TOP.z0 + 0.5] as const, width: 0.42, thick: 0.12 };

const BACK_OFF = 0.46;
const north = HALL.z0 + HALL.wall + BACK_OFF;
const south = HALL.z1 - HALL.wall - BACK_OFF;
const DEG = Math.PI / 180;

export function onPlanet(theta: number, phi: number, lift = 0) {
  const n: [number, number, number] = [Math.sin(theta * DEG) * Math.sin(phi * DEG), Math.cos(theta * DEG), -Math.sin(theta * DEG) * Math.cos(phi * DEG)];
  const c = planetCenter();
  const r = PLANET.radius + lift;
  return { at: [c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r] as [number, number, number], up: n };
}

const Y = new THREE.Vector3(0, 1, 0);

export function planetFrame(up: [number, number, number], yaw: number, face?: [number, number, number], at?: [number, number, number]) {
  const n = new THREE.Vector3(...up);
  if (!face || !at) return new THREE.Quaternion().setFromUnitVectors(Y, n).multiply(new THREE.Quaternion().setFromAxisAngle(Y, yaw));
  const z = new THREE.Vector3(...face).sub(new THREE.Vector3(...at)).projectOnPlane(n).normalize();
  const x = new THREE.Vector3().crossVectors(n, z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n, z));
}

const planetSlot = (theta: number, phi: number, yaw: number, lift = 0, face?: [number, number, number]): Slot => {
  const { at, up } = onPlanet(theta, phi, lift);
  return { zone: "planet", yaw, at, up, quat: planetFrame(up, yaw, face, at).toArray() as [number, number, number, number] };
};

export const PLAZA = { theta: 180, radius: 4.2, count: 8 };
const plaza = (k: number): Slot => {
  const a = (k / PLAZA.count) * Math.PI * 2;
  const theta = 180 - (PLAZA.radius / PLANET.radius) / DEG;
  return planetSlot(theta, a / DEG, 0, 0.15, onPlanet(PLAZA.theta, 0, 0.15).at);
};

export const LONE = [
  [62, 250, 1.1],
  [94, 318, -0.4],
  [122, 22, 2.2],
  [152, 222, 0.7],
  [84, 196, -1.4],
  [38, 292, 2.8],
  [64, 40, -2.1],
  [112, 270, 0.9],
];
export const TRAIL = { phi: 127, from: 22, to: 172 };
export const SITES = {
  crater: { theta: 46, phi: 150 },
  arch: { theta: 76, phi: 108 },
  burrow: { theta: 104, phi: 160 },
  pillar: { theta: 136, phi: 100, height: 3.2 },
};

export const SPOTS: Record<string, Slot> = {
  "front-1": { zone: "gallery", at: [11, 0, north], yaw: 0 },
  "front-2": { zone: "gallery", at: [11, 0, south], yaw: Math.PI },
  "front-3": { zone: "gallery", at: [12, 0, north], yaw: 0 },
  "front-4": { zone: "gallery", at: [12, 0, south], yaw: Math.PI },
  roof: { zone: "roof", at: [HALL.x0 + 1.4, HALL.roof.y + HALL.roof.slab, HALL.z0 + 1.15], yaw: Math.PI / 2 },
  sign: { zone: "sign", at: [0, SIGN_TOP.y, SIGN_TOP.z0 + BACK_OFF + 0.02], yaw: 0 },
  cage: { zone: "cage", at: [CAGE.x0 + CAGE.wall + BACK_OFF, CAGE.floor, (CAGE.z0 + CAGE.z1) / 2], yaw: Math.PI / 2 },
  loft: { zone: "loft", at: [HALL.x0 + 1.4, HALL.loft.y, north], yaw: 0 },
  "loft-2": { zone: "loft", at: [HALL.x0 + 1.4, HALL.loft.y, south], yaw: Math.PI },
  back: { zone: "back", at: [HALL.part + 2.7, 0, south], yaw: Math.PI },
  "back-2": { zone: "back", at: [HALL.part + 1.2, 0, south], yaw: Math.PI },
  crater: planetSlot(SITES.crater.theta, SITES.crater.phi, 0.4),
  arch: planetSlot(SITES.arch.theta, SITES.arch.phi, Math.PI / 2),
  burrow: planetSlot(SITES.burrow.theta, SITES.burrow.phi, 0.2),
  pillar: planetSlot(SITES.pillar.theta, SITES.pillar.phi, -0.6, SITES.pillar.height),
  ...Object.fromEntries(Array.from({ length: PLAZA.count }, (_, k) => [`plaza-${k + 1}`, plaza(k)])),
  ...Object.fromEntries(LONE.map(([theta, phi, yaw], k) => [`lone-${k + 1}`, planetSlot(theta, phi, yaw)])),
};

export const PLACE: Record<string, string> = {
  minesweeper: "front-1",
  snake: "front-2",
  caromite: "front-3",
  backbeat: "front-4",
  flinch: "roof",
  hew: "sign",
  echo: "cage",
  needle: "loft",
  tidewarden: "back",
  tiltglobe: "back-2",
  hopspire: "crater",
  "morse-game": "arch",
  "pokemon-quiz": "burrow",
  headstrong: "plaza-6",
  "hold-five": "plaza-1",
  "twin-peek": "plaza-3",
  "reel-snap": "plaza-4",
  "higher-lower": "pillar",
  "bicycle-scramble": "lone-1",
  "ice-puzzle": "lone-2",
  "falling-blocks": "lone-3",
  "orange-addison": "lone-4",
};

export const SPARE = ["plaza-2", "plaza-5", "plaza-7", "plaza-8", "lone-5", "lone-6", "lone-7", "lone-8", "loft-2"];

export const ROTUNDA_SLOTS = 3;

export interface Lure {
  id: string;
  at: [number, number, number];
  fill: number;
  capped: boolean;
}

export const SPOT_LURES: Lure[] = [
  { id: "jug-roof", at: [HALL.x0 + 3, HALL.roof.y + HALL.roof.slab, HALL.z0 + 1.6], fill: 1, capped: true },
  { id: "jug-sign", at: [SIGN_TOP.x0 + 0.5, SIGN_TOP.y, SIGN_TOP.z1 - 0.5], fill: 0.6, capped: true },
  { id: "jug-cage", at: [CAGE.x1 - 0.4, CAGE.floor, CAGE.z1 - 0.35], fill: 0.3, capped: false },
];
