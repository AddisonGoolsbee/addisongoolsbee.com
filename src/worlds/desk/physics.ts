import { Quaternion, SphereGeometry, Vector3 } from "three";
import { World, box, convex, convexGeometry, aimPlane, zone, type Body, type CharacterController } from "../../engine/physics3d";
import { DESK, G_MAX, KEYS, LAMP, MONITOR, MOUSE, MUG, NOTES, PAD, TRAVEL } from "./layout";

const profile = (nx: number, nz: number) => {
  const rho = Math.min(1, Math.hypot(nx, nz));
  const back = nz > 0 ? (nz / Math.max(rho, 1e-6)) ** 2 : 0;
  const steep = Math.cbrt(Math.max(0, 1 - rho ** 3));
  const gentle = 1 - rho ** 1.6;
  return (steep + (gentle - steep) * back) * MOUSE.h * (nz > 0 ? 1 - nz * 0.1 : 1 + nz * 0.14);
};

export function mouseGeometry() {
  const g = new SphereGeometry(1, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setXYZ(i, x * (MOUSE.w / 2) * (z < 0 ? 1 + z * 0.12 : 1), y > 1e-3 ? profile(x, z) : 0, z * (MOUSE.l / 2));
  }
  g.computeVertexNormals();
  return g;
}

export function mouseTop(x: number, z: number) {
  const nz = z / (MOUSE.l / 2);
  return profile(x / ((MOUSE.w / 2) * (nz < 0 ? 1 + nz * 0.12 : 1)), nz);
}

export interface Key {
  body: Body;
  rest: Vector3;
  depth: number;
  col: number;
  row: number;
}

const Y = new Vector3(0, 1, 0);

export function createPhysics() {
  const gravity = new Vector3(0, -G_MAX, 0);
  const pull = zone.plane(gravity);
  const world = new World({ gravity: [pull] });
  const fixed = (size: [number, number, number], at: [number, number, number], yaw = 0, friction = 0.7) =>
    world.add({ shape: box(...size), kind: "static", position: new Vector3(...at), quaternion: new Quaternion().setFromAxisAngle(Y, yaw), friction, restitution: 0.1 });

  const desk = fixed([DESK.w, DESK.thick, DESK.d], [0, -DESK.thick / 2, 0], 0, 0.75);
  fixed([16, 0.8, 10], [MONITOR.x, 0.4, MONITOR.z - 1]);
  fixed([3.2, MONITOR.bottom + 2, 2], [MONITOR.x, (MONITOR.bottom + 2) / 2, MONITOR.z - 1.6]);
  fixed([MONITOR.w, MONITOR.h, MONITOR.thick], [MONITOR.x, MONITOR.bottom + MONITOR.h / 2, MONITOR.z]);
  const pad = fixed([PAD.w, PAD.h, PAD.d], [PAD.x, PAD.h / 2, PAD.z], 0, 0.25);
  fixed([KEYS.cols * KEYS.pitch + 1.2, KEYS.base, KEYS.rows * KEYS.pitch + 1.2], [KEYS.x, KEYS.base / 2, KEYS.z]);
  fixed([NOTES.s, NOTES.h, NOTES.s], [NOTES.x, NOTES.h / 2, NOTES.z], 0.2);
  fixed([3, 1.2, 3], [LAMP.x, 0.6, LAMP.z]);
  fixed([0.9, 16, 0.9], [LAMP.x, 8, LAMP.z]);

  for (let i = 0; i < MUG.sides; i++) {
    const a = (i / MUG.sides) * Math.PI * 2;
    const r = MUG.r - MUG.wall / 2;
    const w = 2 * MUG.r * Math.tan(Math.PI / MUG.sides) + 0.1;
    fixed([w, MUG.h, MUG.wall], [MUG.x + Math.sin(a) * r, MUG.h / 2, MUG.z + Math.cos(a) * r], a);
  }
  const ring: Vector3[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    for (const y of [-0.3, 0]) ring.push(new Vector3(Math.sin(a) * (MUG.r - MUG.wall), y, Math.cos(a) * (MUG.r - MUG.wall)));
  }
  const coffeeHull = convex(ring);
  const coffee = world.add({ shape: coffeeHull.shape, kind: "static", position: new Vector3(MUG.x, MUG.coffee, MUG.z).add(coffeeHull.center), friction: 0.4, name: "coffee" });

  const keys: Key[] = [];
  for (let row = 0; row < KEYS.rows; row++)
    for (let col = 0; col < KEYS.cols; col++) {
      const rest = new Vector3(KEYS.x + (col - (KEYS.cols - 1) / 2) * KEYS.pitch + (row % 2) * 0.35, KEYS.base + KEYS.cap / 2, KEYS.z + (row - (KEYS.rows - 1) / 2) * KEYS.pitch);
      const body = world.add({ shape: box(KEYS.size, KEYS.cap, KEYS.size), kind: "kinematic", position: rest, friction: 0.7, name: "key" });
      keys.push({ body, rest, depth: 0, col, row });
    }

  const mouseHull = convexGeometry(mouseGeometry(), 64);
  const mouse = world.add({
    shape: mouseHull.shape,
    position: new Vector3(PAD.x, PAD.h, PAD.z).add(mouseHull.center),
    kind: "kinematic",
    friction: 0.9,
    restitution: 0.05,
    name: "mouse",
  });

  const glide = { v: new Vector3(), yaw: 0, spin: 0, last: new Vector3(), grace: 0 };
  return { world, gravity, pull, desk, pad, coffee, keys, mouse, mouseCenter: mouseHull.center, glide };
}

export type DeskPhysics = ReturnType<typeof createPhysics>;

export function setGravity(p: DeskPhysics, g: number) {
  if (Math.abs(p.gravity.y + g) < 1e-4) return;
  aimPlane(p.pull, p.gravity.set(0, -g, 0));
  for (const b of p.world.bodies) b.wake();
}

const local = new Vector3();
const inv = new Quaternion();

export function buttonPressure(p: DeskPhysics, standing: Body | null, standPoint: Vector3 | null, characterMass: number) {
  const m = p.mouse;
  inv.copy(m.quaternion).invert();
  const inButton = (point: Vector3) => {
    local.copy(point).sub(m.position).applyQuaternion(inv).add(p.mouseCenter);
    return local.z < -0.8 && local.x < -0.25 && local.y > MOUSE.h * 0.55;
  };
  let mass = 0;
  if (standing === m && standPoint && inButton(standPoint)) mass += characterMass;
  for (const c of p.world.contacts(m)) {
    const other = c.a === m ? c.b : c.a;
    if (!other.dynamic || other.name === "character" || other.name === "legs") continue;
    if (c.contacts.some((k) => inButton(k.point))) mass += other.mass;
  }
  return mass;
}

export const PUSH = { speed: 1.6, accel: 2, drag: 1.8, turn: 0.05, spinDrag: 3, margin: 1, grace: 0.15 };

const wish = new Vector3();
const side = new Vector3();
const normal = new Vector3();
const lever = new Vector3();

export function pushFrom(p: DeskPhysics, c: CharacterController, out: Vector3) {
  out.set(0, 0, 0);
  if (c.ground?.body === p.mouse) return out;
  const look = c.heading(wish);
  side.crossVectors(look, c.up);
  look.multiplyScalar(c.input.z).addScaledVector(side, c.input.x).setY(0);
  if (look.lengthSq() > 1) look.normalize();
  if (look.lengthSq() < 1e-4) return out;
  for (const m of p.world.contacts(c.body)) {
    if (m.a !== p.mouse && m.b !== p.mouse) continue;
    normal.copy(m.normal).setY(0);
    if (normal.lengthSq() < 1e-6) continue;
    normal.normalize();
    if (normal.dot(lever.subVectors(p.mouse.position, c.body.position).setY(0)) < 0) normal.negate();
    const into = look.dot(normal);
    if (into > 0) out.addScaledVector(normal, into);
  }
  if (out.lengthSq() > 1) out.normalize();
  return out;
}

export function mouseLoad(p: DeskPhysics, standing: Body | null, characterMass: number) {
  let mass = standing === p.mouse ? characterMass : 0;
  for (const c of p.world.contacts(p.mouse)) {
    const other = c.a === p.mouse ? c.b : c.a;
    if (other.dynamic && other.name !== "legs" && c.contacts.some((k) => k.point.y > p.mouse.position.y)) mass += other.mass;
  }
  return mass;
}

const next = new Vector3();
const turnQ = new Quaternion();

export function stepMouse(p: DeskPhysics, push: Vector3, at: Vector3 | null, load: number, h: number) {
  const g = p.glide;
  if (push.lengthSq() > 1e-6) {
    g.last.copy(push);
    g.grace = PUSH.grace;
  }
  g.grace -= h;
  const dir = g.last;
  const pushing = g.grace > 0;
  if (pushing) {
    const target = next.copy(dir).multiplyScalar((PUSH.speed * MOUSE.mass) / (MOUSE.mass + load));
    const dv = target.sub(g.v);
    const most = PUSH.accel * h;
    if (dv.length() > most) dv.setLength(most);
    g.v.add(dv);
    if (at) g.spin += lever.subVectors(at, p.mouse.position).setY(0).cross(dir).y * PUSH.turn * h;
  } else {
    const speed = g.v.length();
    g.v.multiplyScalar(speed > 0 ? Math.max(0, speed - PUSH.drag * h) / speed : 0);
  }
  g.spin *= 1 / (1 + PUSH.spinDrag * h);
  g.yaw += g.spin * h;
  next.copy(p.mouse.position).addScaledVector(g.v, h);
  const cx = PAD.x + p.mouseCenter.x;
  const cz = PAD.z + p.mouseCenter.z;
  const rx = TRAVEL.x + PUSH.margin;
  const rz = TRAVEL.z + PUSH.margin;
  if (Math.abs(next.x - cx) > rx) {
    next.x = cx + Math.sign(next.x - cx) * rx;
    g.v.x = 0;
  }
  if (Math.abs(next.z - cz) > rz) {
    next.z = cz + Math.sign(next.z - cz) * rz;
    g.v.z = 0;
  }
  if (g.v.lengthSq() > 1e-6 || Math.abs(g.spin) > 1e-4)
    for (const c of p.world.contacts(p.mouse)) {
      const other = c.a === p.mouse ? c.b : c.a;
      if (!other.dynamic || other.held || other.name === "character" || other.name === "legs" || !c.contacts.some((k) => k.point.y > p.mouse.position.y)) continue;
      lever.subVectors(other.position, p.mouse.position);
      other.velocity.set(g.v.x + g.spin * lever.z, other.velocity.y, g.v.z - g.spin * lever.x);
    }
  p.mouse.drive(next, turnQ.setFromAxisAngle(Y, g.yaw), h);
}
