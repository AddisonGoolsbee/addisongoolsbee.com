import { LatheGeometry, Vector2, Vector3 } from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { HULL_PROFILE } from "../../engine/props/jug/model";
import type { Ctx, Room } from "./context";
import type { Kit } from "./kit";
import { CELLAR, CORRIDOR, HUB, MIRROR_DOORS, PASSAGE, WING } from "./layout";
import { TONE } from "./shell";

const WALL = "#3d4f7a";
const PIECES = 8;

export const taper = (x: number) => (CORRIDOR.x1 - x) / (CORRIDOR.x1 - CORRIDOR.x0);
export const corridorWidth = (x: number) => CORRIDOR.near.w + (CORRIDOR.far.w - CORRIDOR.near.w) * taper(x);
export const corridorHeight = (x: number) => CORRIDOR.near.h + (CORRIDOR.far.h - CORRIDOR.near.h) * taper(x);
export const corridorScale = (x: number) => corridorHeight(x) / CORRIDOR.near.h;

function slab(kit: Kit, points: Vector3[], tint: string) {
  kit.hull(points);
  kit.shape(new ConvexGeometry(points), tint);
}

function piece(kit: Kit, a: number, b: number) {
  const { y } = WING;
  const z = CORRIDOR.z;
  const t = 0.2;
  for (const side of [-1, 1]) {
    const pts: Vector3[] = [];
    for (const x of [a, b]) {
      const w = corridorWidth(x) / 2;
      const h = corridorHeight(x);
      for (const off of [0, t]) for (const yy of [y, y + h + t]) pts.push(new Vector3(x, yy, z + side * (w + off)));
    }
    slab(kit, pts, WALL);
  }
  const top: Vector3[] = [];
  for (const x of [a, b]) {
    const w = corridorWidth(x) / 2 + t;
    const h = y + corridorHeight(x);
    for (const zz of [z - w, z + w]) for (const yy of [h, h + t]) top.push(new Vector3(x, yy, zz));
  }
  slab(kit, top, TONE.dark);
  const rug: Vector3[] = [];
  for (const x of [a, b]) {
    const w = corridorWidth(x) * 0.22;
    for (const zz of [z - w, z + w]) for (const yy of [y + 0.005, y + 0.025]) rug.push(new Vector3(x, yy, zz));
  }
  kit.shape(new ConvexGeometry(rug), "#c2445e", false);
}

function urn(kit: Kit, at: Vector3, s: number, tint: string) {
  const g = new LatheGeometry(HULL_PROFILE.map(([r, h]) => new Vector2(r * s, h * s)), 8);
  g.translate(at.x, at.y, at.z);
  kit.shape(g, tint);
}

export function* buildCorridor(ctx: Ctx): Generator<unknown, Room> {
  const { kit } = ctx;
  const { y, ceiling, door } = WING;
  const { x0, x1, z } = CORRIDOR;
  for (let i = 0; i < PIECES; i++) {
    piece(kit, x1 - ((x1 - x0) * i) / PIECES, x1 - ((x1 - x0) * (i + 1)) / PIECES);
    yield;
  }

  kit.wallZ(HUB.x0, -9.9, HUB.z1, y, ceiling, 0.2, TONE.inner, [{ a: z - CORRIDOR.near.w / 2, b: z + CORRIDOR.near.w / 2, c: y, d: y + CORRIDOR.near.h }]);
  kit.wallZ(HUB.x1, MIRROR_DOORS.west.z1 + 0.1, HUB.z1, y, ceiling, 0.2, TONE.inner, [{ a: HUB.cellar.z0, b: HUB.cellar.z1, c: y, d: y + door }]);
  kit.wallX(HUB.z1 + 0.1, HUB.x0, CELLAR.x0, y, ceiling, 0.2, TONE.inner);
  kit.wallX(HUB.cellar.z0 - 0.1, HUB.x1, CELLAR.x0, y, ceiling, 0.2, TONE.inner);
  kit.floor(HUB.x0 - 0.1, CELLAR.x0, -9.9, HUB.z1 + 0.2, ceiling + 0.19, 0.19, TONE.dark);
  kit.floor(HUB.x0, CELLAR.x0, HUB.z0, HUB.z1, y + 0.02, 0.02, "#2b3a5c");
  yield;

  for (let i = 0; i < 6; i++) {
    const x = x1 - 0.6 - i * 1.45;
    const s = corridorScale(x);
    const w = corridorWidth(x) / 2;
    for (const side of [-1, 1]) {
      kit.block([0.12 * s, 0.3 * s, 0.12 * s], [x, y + corridorHeight(x) - 0.55 * s, z + side * (w - 0.06 * s)], "#fff5dc", { solid: false, outline: false });
      kit.block([0.2 * s, 0.06 * s, 0.2 * s], [x, y + corridorHeight(x) - 0.38 * s, z + side * (w - 0.1 * s)], TONE.trim, { solid: false });
    }
    if (i % 2 === 0) {
      kit.block([0.36 * s, 0.75 * s, 0.36 * s], [x - 0.3, y + 0.375 * s, z - w + 0.3 * s], TONE.wood, { solid: s > 0.6 });
      urn(kit, new Vector3(x - 0.3, y + 0.75 * s, z - w + 0.3 * s), 1.1 * s, i === 4 ? "#3fb8a8" : "#8f55e8");
    }
    yield;
  }

  const p = PASSAGE;
  kit.wallZ(p.x1 + 0.1, p.z0, p.z1, y, ceiling, 0.2, TONE.inner, [{ a: z - CORRIDOR.door.w / 2, b: z + CORRIDOR.door.w / 2, c: y, d: y + CORRIDOR.door.h }]);
  kit.wallX(p.z1 + 0.1, p.x0 - 0.1, p.x1, y, ceiling, 0.2, TONE.inner);
  kit.floor(p.x0 - 0.1, p.x1 + 0.2, p.z0, p.z1 + 0.2, ceiling + 0.2, 0.2, TONE.dark);
  kit.block([0.08, CORRIDOR.door.h + 0.06, 0.08], [p.x1 + 0.22, y + CORRIDOR.door.h / 2, z - CORRIDOR.door.w / 2 - 0.04], TONE.trim, { solid: false });
  kit.block([0.08, CORRIDOR.door.h + 0.06, 0.08], [p.x1 + 0.22, y + CORRIDOR.door.h / 2, z + CORRIDOR.door.w / 2 + 0.04], TONE.trim, { solid: false });
  kit.block([0.08, 0.08, CORRIDOR.door.w + 0.16], [p.x1 + 0.22, y + CORRIDOR.door.h + 0.04, z], TONE.trim, { solid: false });
  return {};
}
