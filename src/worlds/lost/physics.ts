import { CylinderGeometry, Quaternion, Vector3 } from "three";
import { World, box, convexGeometry, uniform, type Body } from "../../engine/physics3d";
import { BOOTH, CASE, CHUTE, COUNTER, FLOOR, SCALE, SHELVES, SIGN, TABLE, panAt } from "./layout";

const Y = new Vector3(0, 1, 0);

export const shelfSpans = (x: number, z0: number, z1: number) => {
  const out: { x: number; z0: number; z1: number }[] = [];
  for (let z = z0; z < z1 - 0.1; z += 4.2) out.push({ x, z0: z, z1: Math.min(z1, z + 4) });
  return out;
};

export const SHELF_SPANS = [...shelfSpans(SHELVES.x, SHELVES.z0, SHELVES.z1), ...shelfSpans(-SHELVES.x, 4, 14)];

export function createPhysics() {
  const world = new World({ gravity: [uniform(new Vector3(0, -9.8, 0))] });
  const fixed = (size: [number, number, number], at: [number, number, number], name?: string, friction = 0.6) =>
    world.add({ shape: box(...size), kind: "static", position: new Vector3(...at), friction, restitution: 0.1, name });

  const w = FLOOR.x1 - FLOOR.x0;
  const d = FLOOR.z1 - FLOOR.z0;
  const floor = fixed([w, FLOOR.thick, d], [(FLOOR.x0 + FLOOR.x1) / 2, -FLOOR.thick / 2, (FLOOR.z0 + FLOOR.z1) / 2], "floor", 0.7);

  const front = TABLE.x;
  const depth = front - BOOTH.x0;
  fixed([BOOTH.wall, BOOTH.height, BOOTH.z1 - BOOTH.z0], [BOOTH.x0, BOOTH.height / 2, TABLE.z]);
  for (const z of [BOOTH.z0, BOOTH.z1]) fixed([depth, BOOTH.height, BOOTH.wall], [BOOTH.x0 + depth / 2, BOOTH.height / 2, z]);
  const gap = TABLE.r + 0.25;
  const side = BOOTH.z1 - TABLE.z - gap;
  for (const s of [-1, 1]) fixed([BOOTH.wall, BOOTH.height, side], [front, BOOTH.height / 2, TABLE.z + s * (gap + side / 2)]);
  fixed([BOOTH.wall, BOOTH.height - BOOTH.slot, gap * 2], [front, (BOOTH.height + BOOTH.slot) / 2, TABLE.z]);

  const tableHull = convexGeometry(new CylinderGeometry(TABLE.r, TABLE.r, TABLE.h, 24), 64);
  const table = world.add({ shape: tableHull.shape, kind: "kinematic", position: new Vector3(TABLE.x, TABLE.h / 2, TABLE.z), friction: 0.9, name: "table" });

  fixed([0.3, 1.05, 0.3], [TABLE.x + 3.9, 0.525, TABLE.z + 2.45]);

  fixed([0.24, SCALE.pivot, 0.24], [SCALE.x, SCALE.pivot / 2, SCALE.z]);
  fixed([1.2, 0.12, 0.8], [SCALE.x, 0.06, SCALE.z]);
  const panHull = convexGeometry(new CylinderGeometry(SCALE.panR, SCALE.panR * 0.9, 0.08, 16), 40);
  const pans = ([-1, 1] as const).map((s) =>
    world.add({ shape: panHull.shape, kind: "kinematic", position: panAt(s, 0, new Vector3()), friction: 0.95, name: s < 0 ? "pan-left" : "pan-right" }),
  );
  const caseHull = convexGeometry(new CylinderGeometry(CASE.r, CASE.r, CASE.h, 12), 32);
  const glass = world.add({ shape: caseHull.shape, kind: "kinematic", position: new Vector3(SCALE.x, CASE.y + CASE.h / 2, SCALE.z), name: "case" });

  const half = CHUTE.bin / 2;
  for (const s of [-1, 1]) {
    fixed([0.1, CHUTE.wall, CHUTE.bin], [CHUTE.x + s * half, CHUTE.wall / 2, CHUTE.z]);
    fixed([CHUTE.bin, CHUTE.wall, 0.1], [CHUTE.x, CHUTE.wall / 2, CHUTE.z + s * half]);
  }
  fixed([COUNTER.w, COUNTER.h, COUNTER.d], [COUNTER.x, COUNTER.h / 2, COUNTER.z], "counter");

  for (const span of SHELF_SPANS) {
    const len = span.z1 - span.z0;
    const mid = (span.z0 + span.z1) / 2;
    for (const y of SHELVES.rows) fixed([SHELVES.depth, 0.06, len], [span.x, y, mid], "shelf");
    for (const z of [span.z0, span.z1]) fixed([SHELVES.depth, 2.8, 0.08], [span.x, 1.4, z]);
  }
  fixed([0.14, 1.6, 0.14], [SIGN.x, 0.8, SIGN.z]);

  return { world, floor, table, pans, glass };
}

export type LostPhysics = ReturnType<typeof createPhysics>;

const spinQ = new Quaternion();
const at = new Vector3();

export function driveTable(p: LostPhysics, angle: number, h: number) {
  spinQ.setFromAxisAngle(Y, angle);
  p.table.drive(at.set(TABLE.x, TABLE.h / 2, TABLE.z), spinQ, h);
}

const still = new Quaternion();

export function carry(body: Body, w: number) {
  const rx = body.position.x - TABLE.x;
  const rz = body.position.z - TABLE.z;
  if (body.held || Math.hypot(rx, rz) > TABLE.r || body.position.y < TABLE.h - 0.1 || body.position.y > TABLE.h + 0.9) return;
  body.wake();
  body.velocity.set(w * rz, body.velocity.y, -w * rx);
  body.angular.set(0, w, 0);
}

export function drivePans(p: LostPhysics, tilt: number, h: number) {
  p.pans.forEach((pan, i) => pan.drive(panAt(i ? 1 : -1, tilt, at), still, h));
}

export function driveCase(p: LostPhysics, lift: number, h: number) {
  p.glass.drive(at.set(SCALE.x, CASE.y + CASE.h / 2 + lift, SCALE.z), still, h);
}

export function panLoad(p: LostPhysics, pan: Body, weigh: (b: Body) => number) {
  let total = 0;
  const seen = new Set<Body>();
  for (const m of p.world.contacts(pan)) {
    const other = m.a === pan ? m.b : m.a;
    if (!other.dynamic || seen.has(other)) continue;
    if (!m.contacts.some((c) => c.point.y > pan.position.y - 0.02)) continue;
    seen.add(other);
    total += weigh(other);
  }
  return total;
}
