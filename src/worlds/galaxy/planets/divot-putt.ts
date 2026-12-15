import { Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, TorusGeometry, Vector3 } from "three";
import { Body, World, zonesNear, type Zone } from "../../../engine/physics3d";
import { color } from "../../../engine/style";
import { THROW } from "../throw";

export const PUTT = { seconds: 12, gap: 0.32, dots: 48, steps: 80, reach: 14, turn: 1e-4, moved: 0.005, zone: 1.4, lift: 0.04 };
export const ROLL = { none: -1, lost: -2 };

export interface Roll {
  clearing: boolean;
  lost: number;
}

export interface Course {
  world: World;
  ball: Body;
  solids: Body[];
  gate: Body;
  gateAt(t: number, out: Vector3): Vector3;
  gateQ: Quaternion;
  lift(t: number): number;
  period: number;
  near: Vector3;
  roll(ball: Body, s: Roll, h: number): number;
}

export interface Path {
  points: Vector3[];
  count: number;
  last: Vector3;
  end: Vector3;
  up: Vector3;
  cup: number;
}

const fresh = (): Path => ({ points: Array.from({ length: PUTT.dots }, () => new Vector3()), count: 0, last: new Vector3(), end: new Vector3(), up: new Vector3(), cup: ROLL.none });
const copyPath = (from: Path, to: Path) => {
  for (let i = 0; i < from.count; i++) to.points[i].copy(from.points[i]);
  to.count = from.count;
  to.last.copy(from.last);
  to.end.copy(from.end);
  to.up.copy(from.up);
  to.cup = from.cup;
};
const mirror = (b: Body, kind: "static" | "kinematic") => new Body({ shape: b.shape, kind, position: b.position, quaternion: b.quaternion, friction: b.friction, restitution: b.restitution, group: b.group, mask: b.mask });

function sandbox(c: Course, zones: Zone[]) {
  const world = new World({ gravity: zones, step: c.world.fixed, substeps: c.world.substeps, iterations: c.world.iterations });
  const b = c.ball;
  const ball = new Body({ shape: b.shape, mass: b.mass, friction: b.friction, restitution: b.restitution, linearDamping: b.linearDamping, angularDamping: b.angularDamping, gravityScale: b.gravityScale, group: b.group, mask: b.mask });
  const solids = c.solids.map((s) => mirror(s, "static"));
  const gate = mirror(c.gate, "kinematic");
  return {
    world,
    ball,
    gate,
    reset(gateAt: Vector3) {
      world.clear();
      gate.teleport(gateAt, c.gateQ);
      for (const s of solids) world.add(s);
      world.add(gate);
      world.add(ball);
    },
  };
}

type Box = ReturnType<typeof sandbox>;

export function createPutt(c: Course) {
  const zones: Zone[] = [];
  const h = c.world.fixed;
  const total = Math.round(PUTT.seconds / h);
  const g = new Vector3();
  const gateTo = new Vector3();
  const head = { box: sandbox(c, zones), path: fresh(), work: fresh(), on: false, ok: false, i: 0, t: 0, roll: { clearing: false, lost: 0 } as Roll, from: new Vector3(), aim: new Vector3(), gen: 0 };
  const snap = { on: false, i: 0, at: new Vector3(), q: new Quaternion(), v: new Vector3(), w: new Vector3(), sleep: 0, clearing: false, lost: 0 };
  const tailBox = sandbox(c, zones);
  type Tail = { path: Path; t: number; steps: number[]; lifts: number[] };
  const cycle = Math.round(c.period / h);
  const tails = new Map<number, Tail>();
  const pool: Tail[] = [];
  let tailGen = -1;
  let recent: Tail | null = null;
  let shown: Path | null = null;

  const ground = (p: Vector3, out: Vector3, up: Vector3) => {
    gravity(p, up).negate().normalize();
    return out.copy(p).addScaledVector(up, PUTT.lift - c.ball.radius);
  };
  const gravity = (p: Vector3, out: Vector3) => head.box.world.gravityAt(p, out);
  const mark = (path: Path, p: Vector3) => {
    if ((path.count && path.last.distanceTo(p) < PUTT.gap) || path.count >= PUTT.dots) return;
    path.last.copy(p);
    ground(p, path.points[path.count++], g);
  };
  const close = (path: Path, ball: Body, cup: number) => {
    path.cup = cup;
    ground(ball.position, path.end, path.up);
    if (path.count < PUTT.dots && path.last.distanceTo(ball.position) > PUTT.gap * 0.5) ground(ball.position, path.points[path.count++], g);
  };

  const step = (box: Box, s: Roll, t: number) => {
    box.gate.drive(c.gateAt(t, gateTo), c.gateQ, h);
    const r = c.roll(box.ball, s, h);
    if (r !== ROLL.none) return r;
    box.world.fixedStep();
    return ROLL.none;
  };

  const start = (velocity: Vector3, t: number) => {
    zonesNear(c.world.zones, c.ball.position, PUTT.reach, zones);
    const { box, work } = head;
    box.reset(c.gate.position);
    box.ball.teleport(c.ball.position, c.ball.quaternion);
    box.ball.angular.copy(c.ball.angular);
    box.ball.velocity.copy(velocity);
    work.count = 0;
    head.on = true;
    head.i = 0;
    head.t = t;
    head.roll.clearing = false;
    head.roll.lost = 0;
    head.from.copy(c.ball.position);
    head.aim.copy(velocity);
    snap.on = false;
    mark(work, box.ball.position);
  };

  const endHead = (cup: number) => {
    head.on = false;
    close(head.work, head.box.ball, cup);
    [head.path, head.work] = [head.work, head.path];
    head.ok = true;
    head.gen++;
  };

  const advance = (steps: number) => {
    const { box, work } = head;
    for (let n = 0; n < steps && head.on; n++) {
      head.t += h;
      const r = step(box, head.roll, head.t);
      if (r !== ROLL.none) return endHead(r === ROLL.lost ? ROLL.none : r);
      head.i++;
      if (box.ball.position.distanceTo(c.near) < PUTT.zone) {
        const b = box.ball;
        Object.assign(snap, { on: true, i: head.i, sleep: b.sleepTimer, clearing: head.roll.clearing, lost: head.roll.lost });
        snap.at.copy(b.position);
        snap.q.copy(b.quaternion);
        snap.v.copy(b.velocity);
        snap.w.copy(b.angular);
        return endHead(ROLL.none);
      }
      mark(work, box.ball.position);
      if (box.ball.sleeping || head.i >= total) return endHead(ROLL.none);
    }
  };

  const fits = (tail: Tail, t: number) => {
    const shift = t - tail.t;
    for (let k = 0; k < tail.steps.length; k++) if (Math.abs(c.lift(tail.steps[k] + shift) - tail.lifts[k]) > 1e-9) return false;
    return true;
  };

  const finishTail = (tail: Tail, t: number) => {
    const box = tailBox;
    const { path } = tail;
    const at = t + snap.i * h;
    box.reset(c.gateAt(at, gateTo));
    const b = box.ball;
    b.teleport(snap.at, snap.q);
    b.velocity.copy(snap.v);
    b.angular.copy(snap.w);
    b.sleepTimer = snap.sleep;
    const roll: Roll = { clearing: snap.clearing, lost: snap.lost };
    copyPath(head.path, path);
    tail.t = t;
    tail.steps.length = 0;
    tail.lifts.length = 0;
    let when = at;
    for (let i = snap.i; i < total; i++) {
      when += h;
      if (b.position.distanceTo(c.near) < PUTT.zone) {
        tail.steps.push(when, when - h);
        tail.lifts.push(c.lift(when), c.lift(when - h));
      }
      const r = step(box, roll, when);
      if (r !== ROLL.none) return close(path, b, r === ROLL.lost ? ROLL.none : r);
      mark(path, b.position);
      if (b.sleeping) break;
    }
    close(path, b, ROLL.none);
  };

  const resolve = (t: number) => {
    if (!head.ok) return;
    if (!snap.on) {
      shown = head.path;
      return;
    }
    if (tailGen !== head.gen) {
      for (const x of new Set(tails.values())) pool.push(x);
      tails.clear();
      tailGen = head.gen;
      recent = null;
    }
    const phase = ((Math.round(t / h + snap.i) % cycle) + cycle) % cycle;
    let tail = tails.get(phase) ?? (recent && fits(recent, t) ? recent : null);
    if (!tail) {
      tail = pool.pop() ?? { path: fresh(), t: 0, steps: [], lifts: [] };
      finishTail(tail, t);
    }
    tails.set(phase, tail);
    recent = tail;
    shown = tail.path;
  };

  const same = (velocity: Vector3) => head.from.distanceTo(c.ball.position) < PUTT.moved && head.aim.distanceToSquared(velocity) < PUTT.turn;

  return {
    get path() {
      return shown;
    },
    plan(velocity: Vector3, t: number, budget = PUTT.steps) {
      if (!head.on && !(head.ok && same(velocity))) start(velocity, t);
      if (head.on) advance(budget);
      resolve(t);
    },
    solve(velocity: Vector3, t: number) {
      start(velocity, t);
      advance(total + 1);
      resolve(t);
      return shown!;
    },
    moved() {
      return !head.ok || head.from.distanceTo(c.ball.position) >= PUTT.moved;
    },
    forget() {
      head.on = false;
      head.ok = false;
      shown = null;
    },
  };
}

export type Putt = ReturnType<typeof createPutt>;

export function createPuttView() {
  const group = new Group();
  const dotMat = new MeshBasicMaterial({ color: color("cream"), transparent: true, opacity: 0.85, depthTest: false, depthWrite: false });
  const ringMat = new MeshBasicMaterial({ color: color("cream"), depthTest: false, depthWrite: false });
  const dots = new InstancedMesh(new OctahedronGeometry(THROW.dot, 0), dotMat, PUTT.dots);
  const ring = new Mesh(new TorusGeometry(THROW.ring, 0.035, 3, 10).rotateX(Math.PI / 2), ringMat);
  for (const o of [dots, ring]) {
    o.frustumCulled = false;
    o.renderOrder = 10;
    o.raycast = () => undefined;
  }
  group.add(dots, ring);
  group.name = "putt-line";
  group.visible = false;
  const m = new Matrix4();
  const q = new Quaternion();
  const s = new Vector3();
  const Y = new Vector3(0, 1, 0);
  const plain = color("cream");
  const gold = color("gold");

  return {
    group,
    show(path: Path, cup: { at: Vector3; up: Vector3; radius: number } | null) {
      group.visible = true;
      dotMat.color.copy(cup ? gold : plain);
      ringMat.color.copy(cup ? gold : plain);
      for (let i = 1; i < path.count; i++) dots.setMatrixAt(i - 1, m.compose(path.points[i], q.identity(), s.setScalar(1 - (0.4 * i) / path.count)));
      dots.count = Math.max(0, path.count - 1);
      dots.instanceMatrix.needsUpdate = true;
      ring.position.copy(cup ? cup.at : path.end);
      ring.quaternion.setFromUnitVectors(Y, cup ? cup.up : path.up);
      ring.scale.setScalar(cup ? Math.max(1, cup.radius / THROW.ring) : 1);
    },
    hide() {
      group.visible = false;
    },
    dispose() {
      dots.geometry.dispose();
      ring.geometry.dispose();
      dotMat.dispose();
      ringMat.dispose();
      dots.dispose();
    },
  };
}
