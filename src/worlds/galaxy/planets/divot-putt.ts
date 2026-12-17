import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Quaternion, TorusGeometry, Vector3 } from "three";
import { Body, World, zonesNear, type Zone } from "../../../engine/physics3d";
import { color } from "../../../engine/style";
import { THROW } from "../throw";

export const PUTT = { seconds: 12, gap: 0.32, dots: 48, width: 0.11, dash: 0.6, tint: "crystal", ms: 2, idle: 0.6, lead: 3, fresh: 0.8, steps: { solve: 200, idle: 60, fresh: 80 }, reach: 14, turn: 1e-4, moved: 0.005, margin: 0.12, lift: 0.04, window: 0.6, horizon: 0.05 };
export const ROLL = { none: -1, lost: -2 };
export const clock = { now: () => performance.now() };

export interface Globe {
  center: Vector3;
  radius: number;
}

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
  reach: Vector3;
  size: Vector3;
  roll(ball: Body, s: Roll, h: number): number;
}

export interface Path {
  points: Vector3[];
  ups: Vector3[];
  count: number;
  last: Vector3;
  end: Vector3;
  up: Vector3;
  cup: number;
  whole: boolean;
}

const fresh = (): Path => ({ points: Array.from({ length: PUTT.dots }, () => new Vector3()), ups: Array.from({ length: PUTT.dots }, () => new Vector3()), count: 0, last: new Vector3(), end: new Vector3(), up: new Vector3(), cup: ROLL.none, whole: false });
const copyPath = (from: Path, to: Path) => {
  for (let i = 0; i < from.count; i++) {
    to.points[i].copy(from.points[i]);
    to.ups[i].copy(from.ups[i]);
  }
  to.count = from.count;
  to.last.copy(from.last);
  to.end.copy(from.end);
  to.up.copy(from.up);
  to.cup = from.cup;
  to.whole = from.whole;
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
  const gateTo = new Vector3();
  const snapshot = () => ({ on: false, i: 0, at: new Vector3(), q: new Quaternion(), v: new Vector3(), w: new Vector3(), sleep: 0, clearing: false, lost: 0 });
  type Snap = ReturnType<typeof snapshot>;
  const head = { box: sandbox(c, zones), path: fresh(), work: fresh(), snap: snapshot(), next: snapshot(), on: false, ok: false, i: 0, t: 0, now: 0, roll: { clearing: false, lost: 0 } as Roll, from: new Vector3(), aim: new Vector3(), gen: 0 };
  const tailBox = sandbox(c, zones);
  type Tail = { path: Path; t: number; steps: number[]; lifts: number[]; at: number[] };
  const cycle = Math.round(c.period / h);
  const tails = new Map<number, Tail>();
  const kinds: Tail[] = [];
  const pool: Tail[] = [];
  const job = { on: false, gen: -1, tail: null as Tail | null, phase: 0, i: 0, when: 0, began: 0, roll: { clearing: false, lost: 0 } as Roll };
  let tailGen = -1;
  let recent: Tail | null = null;
  let shown: Path | null = null;
  let pace = 0;
  const unturn = c.gateQ.clone().invert();
  const rel = new Vector3();
  const inReach = (p: Vector3) => {
    rel.copy(p).sub(c.near).applyQuaternion(unturn);
    const pad = c.ball.radius + PUTT.margin;
    return Math.abs(rel.x) < c.reach.x + pad && Math.abs(rel.y) < c.reach.y + pad && Math.abs(rel.z) < c.reach.z + pad;
  };
  let sinks = false;
  let settled = false;
  let full = false;
  const span = Math.round(PUTT.window / h);

  const ground = (p: Vector3, out: Vector3, up: Vector3) => {
    gravity(p, up).negate().normalize();
    return out.copy(p).addScaledVector(up, PUTT.lift - c.ball.radius);
  };
  const gravity = (p: Vector3, out: Vector3) => head.box.world.gravityAt(p, out);
  const mark = (path: Path, p: Vector3) => {
    if ((path.count && path.last.distanceTo(p) < PUTT.gap) || path.count >= PUTT.dots) return;
    path.last.copy(p);
    ground(p, path.points[path.count], path.ups[path.count]);
    path.count++;
  };
  const close = (path: Path, ball: Body, cup: number, whole: boolean) => {
    path.cup = cup;
    path.whole = whole;
    ground(ball.position, path.end, path.up);
    if (path.count < PUTT.dots && path.last.distanceTo(ball.position) > PUTT.gap * 0.5) {
      ground(ball.position, path.points[path.count], path.ups[path.count]);
      path.count++;
    }
  };

  let used = 0;
  let cap = 0;
  const room = (deadline: number) => used < cap && clock.now() < deadline;
  const step = (box: Box, s: Roll, t: number) => {
    used++;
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
    full = false;
    head.on = true;
    head.ok = false;
    head.i = 0;
    head.t = t;
    head.roll.clearing = false;
    head.roll.lost = 0;
    head.from.copy(c.ball.position);
    head.aim.copy(velocity);
    head.next.on = false;
    mark(work, box.ball.position);
  };

  const endHead = (cup: number, whole: boolean) => {
    head.on = false;
    close(head.work, head.box.ball, cup, whole);
    [head.path, head.work] = [head.work, head.path];
    [head.snap, head.next] = [head.next, head.snap];
    head.ok = true;
    head.gen++;
  };

  const advance = (deadline: number) => {
    const { box, work } = head;
    while (head.on && room(deadline)) {
      if (inReach(box.ball.position)) {
        const b = box.ball;
        const n = head.next;
        Object.assign(n, { on: true, i: head.i, sleep: b.sleepTimer, clearing: head.roll.clearing, lost: head.roll.lost });
        n.at.copy(b.position);
        n.q.copy(b.quaternion);
        n.v.copy(b.velocity);
        n.w.copy(b.angular);
        return endHead(ROLL.none, false);
      }
      head.t += h;
      const r = step(box, head.roll, head.t);
      if (r !== ROLL.none) return endHead(r === ROLL.lost ? ROLL.none : r, true);
      head.i++;
      mark(work, box.ball.position);
      if (box.ball.sleeping || head.i >= total) return endHead(ROLL.none, true);
    }
  };

  const g0 = new Vector3();
  const g1 = new Vector3();
  const pos = new Vector3();
  const clear = (p: Vector3, from: number, to: number) => {
    c.gateAt(from, g0);
    c.gateAt(to, g1).sub(g0).applyQuaternion(unturn);
    rel.copy(p).sub(g0).applyQuaternion(unturn);
    const gap = (x: number, d: number, half: number) => Math.max(Math.min(0, d) - half - x, x - Math.max(0, d) - half, 0);
    return Math.hypot(gap(rel.x, g1.x, c.size.x), gap(rel.y, g1.y, c.size.y), gap(rel.z, g1.z, c.size.z)) > c.ball.radius + PUTT.margin;
  };
  const fits = (tail: Tail, t: number) => {
    const shift = t - tail.t;
    for (let k = 0; k < tail.steps.length; k += 2) {
      const [to, from] = [tail.steps[k], tail.steps[k + 1]];
      if (Math.abs(c.lift(to + shift) - tail.lifts[k]) <= 1e-9 && Math.abs(c.lift(from + shift) - tail.lifts[k + 1]) <= 1e-9) continue;
      pos.fromArray(tail.at, (3 * k) / 2);
      if (!clear(pos, from, to) || !clear(pos, from + shift, to + shift)) return false;
    }
    return true;
  };

  const phaseOf = (t: number, snap: Snap) => ((Math.round(t / h + snap.i) % cycle) + cycle) % cycle;

  const startTail = (t: number, snap: Snap) => {
    const tail = pool.pop() ?? { path: fresh(), t: 0, steps: [], lifts: [], at: [] };
    const at = t + snap.i * h;
    tailBox.reset(c.gateAt(at, gateTo));
    const b = tailBox.ball;
    b.teleport(snap.at, snap.q);
    b.velocity.copy(snap.v);
    b.angular.copy(snap.w);
    b.sleepTimer = snap.sleep;
    copyPath(head.path, tail.path);
    tail.t = t;
    tail.steps.length = 0;
    tail.lifts.length = 0;
    tail.at.length = 0;
    Object.assign(job, { on: true, gen: head.gen, tail, phase: phaseOf(t, snap), i: snap.i, when: at, began: head.now });
    job.roll.clearing = snap.clearing;
    job.roll.lost = snap.lost;
  };

  const runTail = (deadline: number) => {
    const tail = job.tail!;
    const b = tailBox.ball;
    const end = (cup: number) => {
      close(tail.path, b, cup, true);
      job.on = false;
      pace = Math.round((head.now - job.began) / h);
      tails.set(job.phase, tail);
      kinds.push(tail);
      recent = tail;
      return true;
    };
    while (room(deadline)) {
      if (job.i >= total) return end(ROLL.none);
      job.i++;
      job.when += h;
      if (inReach(b.position)) {
        tail.steps.push(job.when, job.when - h);
        tail.lifts.push(c.lift(job.when), c.lift(job.when - h));
        tail.at.push(b.position.x, b.position.y, b.position.z);
      }
      const r = step(tailBox, job.roll, job.when);
      if (r !== ROLL.none) return end(r === ROLL.lost ? ROLL.none : r);
      mark(tail.path, b.position);
      if (b.sleeping) return end(ROLL.none);
    }
    return false;
  };

  const known = (t: number, snap: Snap) => {
    const p = phaseOf(t, snap);
    const hit = tails.get(p);
    if (hit) return hit;
    if (!recent || !fits(recent, t)) return null;
    tails.set(p, recent);
    return recent;
  };

  const resolve = (t: number, deadline: number) => {
    if (!head.ok) return;
    const snap = head.snap;
    if (!snap.on) {
      shown = head.path;
      sinks = head.path.cup >= 0;
      settled = true;
      full = true;
      return;
    }
    if (tailGen !== head.gen) {
      for (const x of new Set(tails.values())) pool.push(x);
      if (job.on && job.tail) pool.push(job.tail);
      tails.clear();
      kinds.length = 0;
      job.on = false;
      tailGen = head.gen;
      recent = null;
      pace = 0;
    }
    const lead = known(t, snap) ? 0 : PUTT.lead + pace;
    let k = lead;
    for (; k < cycle && room(deadline); k++) {
      const tk = t + k * h;
      if (known(tk, snap)) continue;
      if (!job.on) {
        const hit = kinds.find((x) => fits(x, tk));
        if (hit) {
          tails.set(phaseOf(tk, snap), hit);
          continue;
        }
        startTail(tk, snap);
      }
      if (!runTail(deadline)) break;
      k--;
    }
    full = lead === 0 && k >= cycle;
    const now = known(t, snap);
    shown = (now ?? recent)?.path ?? head.path;
    sinks = !!now && now.path.cup >= 0;
    settled = !!now;
    for (let k = 1; settled && k <= span; k++) {
      const later = known(t + k * h, snap);
      settled = !!later;
      if (sinks && later && later.path.cup < 0) shown = later.path;
      if (!later || later.path.cup < 0) sinks = false;
    }
  };

  const same = (velocity: Vector3) => head.from.distanceTo(c.ball.position) < PUTT.moved && head.aim.distanceToSquared(velocity) < PUTT.turn;

  return {
    get path() {
      return shown;
    },
    get cup() {
      return sinks && shown ? shown.cup : ROLL.none;
    },
    get steps() {
      return used;
    },
    plan(velocity: Vector3, t: number) {
      used = 0;
      head.now = t;
      const fresh = !(head.on || head.ok) || !same(velocity);
      if (fresh) start(velocity, t);
      const idle = settled && full;
      const deadline = clock.now() + (fresh ? PUTT.fresh : idle ? PUTT.idle : PUTT.ms);
      cap = fresh ? PUTT.steps.fresh : idle ? PUTT.steps.idle : PUTT.steps.solve;
      if (head.on) advance(deadline);
      if (head.on) {
        shown = head.work;
        sinks = false;
        settled = false;
      } else resolve(t, deadline);
    },
    moved() {
      return (head.on || head.ok) && head.from.distanceTo(c.ball.position) >= PUTT.moved;
    },
    forget() {
      head.on = false;
      head.ok = false;
      shown = null;
      sinks = false;
      settled = false;
      full = false;
    },
  };
}

export type Putt = ReturnType<typeof createPutt>;

export function createPuttView() {
  const group = new Group();
  const stripMat = new MeshBasicMaterial({ color: color(PUTT.tint), transparent: true, opacity: 0.9, side: DoubleSide, depthTest: false, depthWrite: false });
  const ringMat = new MeshBasicMaterial({ color: color(PUTT.tint), depthTest: false, depthWrite: false });
  const at = new BufferAttribute(new Float32Array(PUTT.dots * 4 * 3), 3);
  const quads = new Uint16Array(PUTT.dots * 6);
  for (let k = 0; k < PUTT.dots; k++) quads.set([0, 1, 2, 2, 1, 3].map((v) => 4 * k + v), 6 * k);
  const strip = new Mesh(new BufferGeometry().setAttribute("position", at).setIndex(new BufferAttribute(quads, 1)), stripMat);
  strip.name = "putt-strip";
  const ring = new Mesh(new TorusGeometry(THROW.ring, 0.035, 3, 10).rotateX(Math.PI / 2), ringMat);
  for (const o of [strip, ring]) {
    o.frustumCulled = false;
    o.renderOrder = 10;
    o.raycast = () => undefined;
  }
  group.add(strip, ring);
  group.name = "putt-line";
  group.visible = false;
  const Y = new Vector3(0, 1, 0);
  const along = new Vector3();
  const side = new Vector3();
  const end = new Vector3();
  const plain = color(PUTT.tint);
  const gold = color("gold");
  const ray = new Vector3();
  const near = new Vector3();
  const seen = (eye: Vector3, p: Vector3, globe: Globe) => {
    ray.subVectors(p, eye);
    const k = near.subVectors(globe.center, eye).dot(ray) / ray.lengthSq();
    return k >= 1 || near.copy(eye).addScaledVector(ray, Math.max(0, k)).distanceTo(globe.center) >= globe.radius - PUTT.horizon;
  };
  const corner = (v: number, p: Vector3, half: number) => {
    at.setXYZ(v, p.x + side.x * half, p.y + side.y * half, p.z + side.z * half);
    at.setXYZ(v + 1, p.x - side.x * half, p.y - side.y * half, p.z - side.z * half);
  };

  return {
    group,
    show(path: Path, cup: { at: Vector3; up: Vector3; radius: number } | null, eye: Vector3, globe: Globe) {
      group.visible = true;
      stripMat.color.copy(cup ? gold : plain);
      ringMat.color.copy(cup ? gold : plain);
      let n = 0;
      let cut = false;
      for (let i = 1; i + 1 < path.count; i++) {
        const a = path.points[i];
        if (!seen(eye, path.points[i + 1], globe)) {
          cut = true;
          break;
        }
        along.subVectors(path.points[i + 1], a);
        side.crossVectors(along, path.ups[i]).normalize();
        end.copy(a).addScaledVector(along, PUTT.dash);
        const half = (PUTT.width / 2) * (1 - (0.4 * i) / path.count);
        corner(4 * n, a, half);
        corner(4 * n + 2, end, half);
        n++;
      }
      at.needsUpdate = true;
      strip.geometry.setDrawRange(0, 6 * n);
      ring.position.copy(cup ? cup.at : path.end);
      ring.visible = path.whole && !cut && seen(eye, ring.position, globe);
      ring.quaternion.setFromUnitVectors(Y, cup ? cup.up : path.up);
      ring.scale.setScalar(cup ? Math.max(1, cup.radius / THROW.ring) : 1);
    },
    hide() {
      group.visible = false;
    },
    dispose() {
      strip.geometry.dispose();
      ring.geometry.dispose();
      stripMat.dispose();
      ringMat.dispose();
    },
  };
}
