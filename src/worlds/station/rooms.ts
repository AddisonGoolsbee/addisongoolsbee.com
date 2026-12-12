import * as THREE from "three";
import { Builder, bakedMaterial, color, type Bake } from "./geo";
import { GARDEN_DOOR, type Area, type V3 } from "./layout";
import { HATCH_H, HATCH_W } from "./passage";
import { buildOctagon, buildRoom, DARK, emergency, frameDoor, HAZARD, powered, TRIM, WALL_DIM, type Collider } from "./shell";

export interface AreaMesh {
  area: Area;
  mesh: THREE.Mesh;
}

const STEEL = color("#7d869e");
const STEEL_DARK = color("#4b5270");
const RIB = color("#a7afc2");
const NOOK = color("#8f7a6a");
const NOOK_FLOOR = color("#5b4a44");
const TEAL_WALL = color("#7fb8b4");
const GOLD_WALL = color("#d9c07a");
const BERRY_WALL = color("#c98a9a");
const PLUM_WALL = color("#9d8ad1");
const GARDEN_Z = GARDEN_DOOR.origin[2];
const GARDEN_W = 1.2;
const GARDEN_H = 2.2;

function ribs(b: Builder, x0: number, x1: number, y1: number, zs: number[]) {
  for (const z of zs) {
    b.box([x0, 0, z - 0.09], [x0 + 0.14, y1, z + 0.09], RIB);
    b.box([x1 - 0.14, 0, z - 0.09], [x1, y1, z + 0.09], RIB);
    b.box([x0, y1 - 0.14, z - 0.09], [x1, y1, z + 0.09], RIB);
  }
}

function chamfers(b: Builder, x0: number, x1: number, y1: number, z0: number, z1: number, s: number, col: THREE.Color, gap?: [number, number]) {
  b.quad([x0, s, z1], [x0, s, z0], [x0 + s, 0.002, z0], [x0 + s, 0.002, z1], col);
  for (const [a, c] of gap ? [[z0, gap[0]], [gap[1], z1]] : [[z0, z1]]) b.quad([x1 - s, 0.002, c], [x1 - s, 0.002, a], [x1, s, a], [x1, s, c], col);
  b.quad([x0 + s, y1, z1], [x0 + s, y1, z0], [x0, y1 - s, z0], [x0, y1 - s, z1], col);
  b.quad([x1, y1 - s, z1], [x1, y1 - s, z0], [x1 - s, y1, z0], [x1 - s, y1, z1], col);
}

function pipeRun(b: Builder, points: V3[], r: number, col: THREE.Color) {
  for (let i = 0; i < points.length - 1; i++) b.tube(points[i], points[i + 1], r, 6, col);
}

function airlock(b: Builder, c: Collider[]) {
  buildRoom(
    b,
    {
      area: "airlock",
      min: [-1.5, 0, 0],
      max: [1.5, 2.8, 5],
      holes: [
        { face: "-z", a0: -0.8, a1: 0.8, b0: 0, b1: 2.2 },
        { face: "+z", a0: -0.6, a1: 0.6, b0: 0, b1: 2.1 },
      ],
      wall: WALL_DIM,
      tile: 1,
    },
    c,
  );
  ribs(b, -1.5, 1.5, 2.8, [0.9, 2.5, 4.1]);
  chamfers(b, -1.5, 1.5, 2.8, 0, 5, 0.45, STEEL);
  frameDoor(b, [0, 0, 0.01], "z", 1.6, 2.2);
  frameDoor(b, [0, 0, 4.99], "z", 1.2, 2.1, HAZARD);
  buildRoom(b, { area: "airlock", min: [-0.8, 0, 5], max: [0.8, 2.3, 8.4], open: ["-z"], holes: [{ face: "+z", a0: -0.6, a1: 0.6, b0: 0, b1: 2.1 }], wall: STEEL_DARK, tile: 0.7 }, c);
  for (const z of [5.9, 7.1]) b.box([-0.8, 0, z - 0.06], [0.8, 0.03, z + 0.06], HAZARD);
  for (const z of [1.6, 3.3]) b.box([-0.5, 2.78, z - 0.3], [0.5, 2.8, z + 0.3], DARK);
  b.box([-1.5, 1.0, 1.9], [-1.42, 1.9, 3.1], STEEL_DARK);
  b.box([1.42, 1.2, 1.5], [1.5, 2.1, 2.5], STEEL_DARK);
  b.box([1.42, 0.7, 0.2], [1.5, 1.9, 0.6], STEEL_DARK);
  pipeRun(b, [[-1.35, 2.55, 0.1], [-1.35, 2.55, 2.2], [-1.35, 1.9, 2.5]], 0.07, STEEL);
}

function spine(b: Builder, c: Collider[]) {
  buildRoom(
    b,
    {
      area: "spine",
      min: [-1.3, 0, -14],
      max: [1.3, 2.7, 0],
      holes: [
        { face: "+z", a0: -0.8, a1: 0.8, b0: 0, b1: 2.2 },
        { face: "-z", a0: -1.2, a1: 1.2, b0: 0, b1: 2.4 },
        { face: "-x", a0: 0, a1: 1.1, b0: -7.6, b1: -6.4 },
        { face: "+x", a0: 0, a1: GARDEN_H, b0: GARDEN_Z - GARDEN_W / 2, b1: GARDEN_Z + GARDEN_W / 2 },
      ],
    },
    c,
  );
  ribs(b, -1.3, 1.3, 2.7, [-1.5, -4.5, -9.5, -12.5]);
  chamfers(b, -1.3, 1.3, 2.7, -14, 0, 0.35, STEEL, [GARDEN_Z - GARDEN_W / 2, GARDEN_Z + GARDEN_W / 2]);
  frameDoor(b, [1.29, 0, GARDEN_Z], "x", GARDEN_W, GARDEN_H, color("#58c26a"));
  frameDoor(b, [0, 0, -0.01], "z", 1.6, 2.2);
  frameDoor(b, [0, 0, -13.99], "z", 2.4, 2.4, TRIM);
  b.box([-1.3, 0, -7.75], [-1.2, 1.25, -7.6], DARK);
  b.box([-1.3, 0, -6.4], [-1.2, 1.25, -6.25], DARK);
  b.box([-1.3, 1.1, -7.75], [-1.2, 1.25, -6.25], DARK);
  for (let z = -13; z < -0.5; z += 1.1) b.box([-0.9, 0.005, z], [0.9, 0.02, z + 0.06], STEEL_DARK);
}

function duct(b: Builder, c: Collider[]) {
  const wall = color("#6c7389");
  buildRoom(b, { area: "duct", min: [-5, 0, -7.6], max: [-1.3, 1.1, -6.4], open: ["+x"], holes: [{ face: "-z", a0: -5, a1: -3.8, b0: 0, b1: 1.1 }], wall, ceiling: wall, floor: STEEL_DARK, tile: 0.6, strips: false }, c);
  buildRoom(b, { area: "duct", min: [-5, 0, -9], max: [-3.8, 1.1, -7.6], open: ["+z", "-z"], wall, ceiling: wall, floor: STEEL_DARK, tile: 0.6, strips: false }, c);
  for (let x = -4.6; x < -1.4; x += 0.5) b.box([x, 1.0, -7.6], [x + 0.06, 1.1, -6.4], STEEL);
}

function nook(b: Builder, c: Collider[]) {
  buildRoom(b, { area: "nook", min: [-8, 0, -12.5], max: [-3, 2.3, -9], holes: [{ face: "+z", a0: -5, a1: -3.8, b0: 0, b1: 1.1 }], wall: NOOK, floor: NOOK_FLOOR, ceiling: NOOK, tile: 0.9, strips: false }, c);
  b.box([-7.9, 0, -12.4], [-6.1, 0.45, -10.6], color("#6e5a8a"));
  b.box([-7.9, 0.45, -12.4], [-6.1, 0.6, -10.6], color("#b7a5d9"));
  b.box([-3.6, 0, -12.4], [-3.1, 0.9, -11.2], STEEL_DARK);
  b.box([-5.6, 0, -12.45], [-4.2, 0.7, -12.0], color("#7a5c3f"));
}

function hub(b: Builder, c: Collider[]) {
  buildOctagon(
    b,
    {
      center: [0, 0, -20],
      apothem: 6,
      height: 4.5,
      holes: [
        { side: 0, width: HATCH_W, height: HATCH_H },
        { side: 1, width: 2.4, height: 2.4 },
        { side: 3, width: 2.4, height: 2.6 },
        { side: 5, width: 2.4, height: 2.6 },
        { side: 7, width: 2.8, height: 2.6 },
      ],
    },
    c,
  );
  frameDoor(b, [-5.99, 0, -20], "x", 2.4, 2.6, TRIM);
  frameDoor(b, [5.99, 0, -20], "x", 2.8, 2.6, HAZARD);
  frameDoor(b, [0, 0, -25.99], "z", 2.4, 2.6, TRIM);
  b.box([-1.3, 0, -21.3], [1.3, 0.35, -18.7], STEEL_DARK);
  b.box([-1.05, 4.15, -21.05], [1.05, 4.5, -18.95], STEEL_DARK);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const x = Math.cos(a) * 1.05;
    const z = -20 + Math.sin(a) * 1.05;
    b.box([x - 0.07, 0.35, z - 0.07], [x + 0.07, 4.15, z + 0.07], RIB);
  }
  c.push({ center: [0, 2.25, -20], half: [1.1, 2.25, 1.1], yaw: 0 });
}

function cube(b: Builder, c: Collider[]) {
  buildRoom(b, { area: "cube", min: [-9.4, 0, -21.2], max: [-6, 2.6, -18.8], open: ["+x", "-x"], tile: 1.2 }, c);
  buildRoom(
    b,
    {
      area: "cube",
      min: [-17.4, 0, -24],
      max: [-9.4, 8, -16],
      holes: [{ face: "+x", a0: 0, a1: 2.6, b0: -21.2, b1: -18.8 }],
      tile: 1.6,
      strips: false,
      faces: { "-x": TEAL_WALL, "+x": WALL_DIM, "-z": GOLD_WALL, "+z": BERRY_WALL, "+y": PLUM_WALL },
    },
    c,
  );
  frameDoor(b, [-9.41, 0, -20], "x", 2.4, 2.6, HAZARD);
}

function bay(b: Builder, c: Collider[]) {
  buildRoom(b, { area: "bay", min: [6, 0, -21.4], max: [9.4, 2.6, -18.6], open: ["+x", "-x"], tile: 1.2 }, c);
  buildRoom(
    b,
    {
      area: "bay",
      min: [9.4, -1, -28],
      max: [23, 8, -12],
      holes: [{ face: "-x", a0: 0, a1: 2.6, b0: -21.4, b1: -18.6 }],
      wall: color("#aeb6c8"),
      floor: STEEL_DARK,
      tile: 2,
    },
    c,
  );
  for (const z of [-27.9, -12.1]) for (let x = 11; x < 23; x += 3) b.box([x, -1, z - 0.1], [x + 0.2, 8, z + 0.1], RIB);
  for (let x = 11; x < 23; x += 3) b.box([x, 7.8, -28], [x + 0.2, 8, -12], RIB);
  b.box([9.4, 2.6, -21.6], [9.6, 2.9, -18.4], DARK);
}

function deck(b: Builder, c: Collider[]) {
  buildRoom(b, { area: "deck", min: [-1.2, 0, -29], max: [1.2, 2.6, -26], open: ["+z", "-z"], tile: 1.2 }, c);
  buildRoom(
    b,
    {
      area: "deck",
      min: [-6, 0, -37],
      max: [6, 3.6, -29],
      holes: [
        { face: "+z", a0: -1.2, a1: 1.2, b0: 0, b1: 2.6 },
        { face: "-y", a0: -3, a1: 3, b0: -35, b1: -31 },
        { face: "-z", a0: -4.5, a1: 4.5, b0: 0.8, b1: 3.2 },
        { face: "-x", a0: 0, a1: 2.2, b0: -33.8, b1: -32.2 },
      ],
      tile: 1.5,
    },
    c,
  );
  c.push({ center: [0, -0.15, -33], half: [3, 0.15, 2], yaw: 0 });
  c.push({ center: [0, 1.95, -37.1], half: [4.5, 1.25, 0.1], yaw: 0 });
  for (const x of [-3.1, 3.1]) b.box([x - 0.12, 0, -35.1], [x + 0.12, 0.04, -30.9], HAZARD);
  for (const z of [-35.1, -30.9]) b.box([-3.1, 0, z - 0.12], [3.1, 0.04, z + 0.12], HAZARD);
  b.box([-4.6, 0.65, -37], [4.6, 0.8, -36.7], STEEL_DARK);
  b.box([-4.6, 3.2, -37], [4.6, 3.35, -36.8], STEEL_DARK);
  frameDoor(b, [-5.99, 0, -33], "x", 1.6, 2.2, HAZARD);
  buildRoom(b, { area: "deck", min: [-8.6, 0, -34], max: [-6, 2.4, -32], open: ["+x"], wall: STEEL, tile: 0.9, strips: false }, c);
}

const LAMPS: Record<Area, { dark: V3[]; lit: V3[] }> = {
  airlock: { dark: [[0, 1.9, 2.5], [0, 2.0, 6.8]], lit: [[0, 2.6, 1.4], [0, 2.6, 3.8], [0, 2.1, 6.8]] },
  spine: { dark: [[0, 2.4, -1], [0, 2.4, -7], [0, 2.4, -13]], lit: [[0, 2.5, -2.5], [0, 2.5, -7], [0, 2.5, -11.5]] },
  duct: { dark: [[-3, 0.9, -7]], lit: [[-3, 0.95, -7]] },
  nook: { dark: [[-5.5, 2, -10.8]], lit: [[-5.5, 2.1, -10.8]] },
  hub: { dark: [[0, 2.2, -14.6], [-3.5, 2.5, -16.6], [-5.2, 2.6, -20], [5.2, 2.6, -20], [0, 2.6, -25.4], [0, 1.2, -18.2]], lit: [[0, 4.2, -17], [0, 4.2, -23], [-3, 4.2, -20], [3, 4.2, -20], [0, 1.4, -20]] },
  cube: { dark: [[-8.5, 2.3, -20], [-13.4, 4, -20]], lit: [[-13.4, 6, -20], [-13.4, 2, -20], [-7.6, 2.4, -20]] },
  bay: { dark: [[9.8, 2.4, -20], [16, 7, -20]], lit: [[13, 7.2, -16], [13, 7.2, -24], [20, 7.2, -16], [20, 7.2, -24], [7.6, 2.4, -20]] },
  deck: { dark: [[0, 2.4, -27.5], [-5.4, 2, -33]], lit: [[0, 3.3, -31], [0, 3.3, -35], [0, 2.4, -27.5]] },
};

const TINT: Partial<Record<Area, Partial<Bake>>> = {
  nook: { sky: color("#3a2a32"), ground: color("#1a1218") },
};

export function buildRooms() {
  const colliders: Collider[] = [];
  const meshes: AreaMesh[] = [];
  const material = bakedMaterial();
  const builders: Record<Area, (b: Builder, c: Collider[]) => void> = { airlock, spine, duct, nook, hub, cube, bay, deck };
  for (const area of Object.keys(builders) as Area[]) {
    const b = new Builder();
    builders[area](b, colliders);
    const lamps = LAMPS[area];
    const dark = { ...emergency(lamps.dark), ...TINT[area] };
    const lit = powered(lamps.lit);
    if (area === "nook") dark.lamps.push({ pos: [-5.5, 1.9, -11.5], color: color("#ffcf3f"), power: 1.0, range: 5.5 });
    if (area === "nook") lit.lamps.push({ pos: [-5.5, 1.9, -11.5], color: color("#ffcf3f"), power: 0.8, range: 5.5 });
    const mesh = new THREE.Mesh(b.twoStateGeometry(dark, lit), material);
    mesh.matrixAutoUpdate = false;
    meshes.push({ area, mesh });
  }
  return { colliders, meshes, material };
}
