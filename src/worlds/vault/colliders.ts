import { Quaternion, Vector3 } from "three";
import { box, type World } from "../../engine/physics3d";
import { ANTE, ARCADE_ANGLE, ARCHIVE, aroundArchive, CABINET, COLUMN, CRATES, deg, FACE_BLOCKS, FACE_Z, PEDESTAL_R, SLAB, TUNNEL, VERSION_ANGLES, type V3 } from "./layout";
import { mushrooms } from "./puzzle";
import { BOARD_ANGLE, BOARD_WIDTH } from "./switchboard";
import { INTAKE, TUBE_ANGLE } from "./tube";
import { OPENING } from "./versionDoors";

const Y = new Vector3(0, 1, 0);
export const wrapDeg = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

export function addRooms(world: World) {
  const solid = (size: V3, at: Vector3, yaw = 0) =>
    world.add({ shape: box(...size), kind: "static", position: at, quaternion: new Quaternion().setFromAxisAngle(Y, yaw) });
  const local = (o: { x: number; z: number; facing: number }, x: number, y: number, z: number) => new Vector3(x, y, z).applyAxisAngle(Y, o.facing).add(new Vector3(o.x, 0, o.z));
  const ring = (cx: number, cz: number, face: number, segments: number, skip: (deg: number) => boolean) => {
    const len = ((2 * Math.PI * (face + 0.3)) / segments) * 1.15;
    for (let i = 0; i < segments; i++) {
      const a = ((i + 0.5) / segments) * 360 - 180;
      if (skip(a)) continue;
      const p = aroundArchive(a, face + 0.3);
      solid([len, 8, 0.6], new Vector3(p.x - ARCHIVE.x + cx, 4, p.z - ARCHIVE.z + cz), p.facing);
    }
  };

  solid([40, 1, 50], new Vector3(0, -0.5, -8));
  const ante = ANTE.walk + 0.45;
  ring(0, 0, ante, 48, (a) => -Math.cos(deg(a)) * ante < FACE_Z + 0.2);
  for (const b of FACE_BLOCKS) solid([b.x1 - b.x0, 8, b.z1 - b.z0], new Vector3((b.x0 + b.x1) / 2, 4, (b.z0 + b.z1) / 2));
  for (const s of [-1, 1]) solid([0.6, 6, 3.8], new Vector3(s * (TUNNEL.x1 + 0.3), 3, FACE_Z - 1.6));
  solid([1.2, SLAB.y1, SLAB.z1 - SLAB.z0], new Vector3(SLAB.x - 0.6, SLAB.y1 / 2, (SLAB.z0 + SLAB.z1) / 2));
  solid([COLUMN.r * 1.8, 6, COLUMN.r * 1.8], new Vector3(COLUMN.x, 3, COLUMN.z));
  for (const c of CRATES) solid([c.max[0] - c.min[0], c.max[1] - c.min[1], c.max[2] - c.min[2]], new Vector3((c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, (c.min[2] + c.max[2]) / 2));
  for (const m of mushrooms) solid([0.55, 0.8, 0.55], new Vector3(m.x, 0.4, m.z));

  const face = ARCHIVE.r - 0.05;
  const gaps = [{ angle: 180, half: TUNNEL.x1 }, ...VERSION_ANGLES.map((angle) => ({ angle, half: OPENING.w / 2 })), { angle: ARCADE_ANGLE, half: CABINET.w / 2 }];
  ring(ARCHIVE.x, ARCHIVE.z, face, 72, (a) => gaps.some((g) => Math.abs(wrapDeg(a - g.angle)) < (Math.asin(g.half / face) * 180) / Math.PI + 2.6));
  for (const g of gaps.slice(1)) {
    const o = aroundArchive(g.angle, ARCHIVE.r);
    const front = g.angle === ARCADE_ANGLE ? CABINET.front + 0.05 : 0.1;
    const back = -OPENING.depth - 0.2;
    for (const s of [-1, 1]) solid([0.7, 6, front - back], local(o, s * (g.half + 0.35), 3, (front + back) / 2), o.facing);
    solid([2 * g.half + 1.4, 6, 0.4], local(o, 0, 3, back), o.facing);
  }
  const cab = aroundArchive(ARCADE_ANGLE, ARCHIVE.r);
  for (const s of [-1, 1]) solid([0.5, 1.12, 0.42], local(cab, s * (CABINET.w / 2 + 0.25), 0.56, CABINET.front + 0.21), cab.facing);
  const board = aroundArchive(BOARD_ANGLE, ARCHIVE.r - 0.06);
  solid([BOARD_WIDTH + 0.1, 1.1, 0.38], local(board, 0, 1.43, 0.19), board.facing);
  solid([PEDESTAL_R * 2, 1.8, PEDESTAL_R * 2], new Vector3(ARCHIVE.x, 0.9, ARCHIVE.z));
  const tube = aroundArchive(TUBE_ANGLE, ARCHIVE.r - 0.08);
  const side = 0.425 - INTAKE.x;
  solid([0.85, INTAKE.y0, 0.5], local(tube, 0, INTAKE.y0 / 2, 0.22), tube.facing);
  solid([0.85, 3.6 - INTAKE.y1, 0.5], local(tube, 0, (3.6 + INTAKE.y1) / 2, 0.22), tube.facing);
  solid([2 * INTAKE.x, INTAKE.y1 - INTAKE.y0, INTAKE.z0], local(tube, 0, (INTAKE.y0 + INTAKE.y1) / 2, INTAKE.z0 / 2), tube.facing);
  for (const s of [-1, 1]) solid([side, INTAKE.y1 - INTAKE.y0, 0.5], local(tube, s * (INTAKE.x + side / 2), (INTAKE.y0 + INTAKE.y1) / 2, 0.22), tube.facing);
}
