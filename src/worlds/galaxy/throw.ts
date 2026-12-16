import { Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, TorusGeometry, Vector3 } from "three";
import { ARC, GRAB, createArc, lands, lob, lobAt, trace, type Arc, type Body, type CharacterController, type Grabber, type ThrowTarget, type World } from "../../engine/physics3d";
import { color } from "../../engine/style";

export const THROW = { cone: (12 * Math.PI) / 180, boost: 1.25, range: 25, dot: 0.06, ring: 0.3, edge: 0.04, retry: 6, settle: 0.5, slide: 7.6 };
export const TINT = { plain: "cream", lock: "gold", held: "muted", edge: "ink" } as const;

export function createThrowAim(world: World, character: CharacterController, grabber: Grabber, targets: readonly ThrowTarget[]) {
  const arc = createArc();
  const drawn = new Vector3();
  const dir = new Vector3();
  const lift = new Vector3();
  const to = new Vector3();
  let locked: ThrowTarget | null = null;
  let full: ThrowTarget | null = null;
  let held: Body | null = null;
  let shown = false;
  const clear = (b: Body) => b !== held && b !== character.body && b !== character.legs && !b.held;

  const pick = (eye: Vector3, forward: Vector3) => {
    let best: ThrowTarget | null = null;
    let least = THROW.cone;
    for (const t of targets) {
      const d = to.subVectors(t.at, eye).length();
      if (d > THROW.range) continue;
      const angle = forward.angleTo(to.divideScalar(d));
      if (angle > least) continue;
      least = angle;
      best = t;
    }
    return best;
  };

  const cache = { body: null as Body | null, target: null as ThrowTarget | null, velocity: new Vector3(), time: 0, ok: false, wait: 0 };
  const trial = new Vector3();
  const centred = (a: Arc, t: ThrowTarget) => to.subVectors(a.touch, t.at).projectOnPlane(t.up).length() < t.radius * THROW.settle;
  const holds = (a: Arc, t: ThrowTarget) => lands(a, t) && to.copy(a.velocity).projectOnPlane(t.up).length() <= THROW.slide;

  const solve = (body: Body, target: ThrowTarget) => {
    if (cache.body !== body || cache.target !== target) {
      cache.body = body;
      cache.target = target;
      cache.ok = false;
      cache.wait = 0;
    }
    const max = grabber.speed(body) * THROW.boost;
    if (cache.ok) {
      trace(world, body, body.position, cache.velocity, arc, clear);
      const still = holds(arc, target);
      if (still && centred(arc, target)) return true;
      if (lobAt(world, body, body.position, target, cache.time, max, arc, clear, trial) && holds(arc, target)) {
        cache.velocity.copy(trial);
        return true;
      }
      if (still) {
        trace(world, body, body.position, cache.velocity, arc, clear);
        return true;
      }
      cache.ok = false;
      cache.wait = 0;
    }
    if (cache.wait-- > 0) return false;
    const time = lob(world, body, body.position, target, max, arc, clear, trial);
    if (time === null || !holds(arc, target)) {
      cache.wait = THROW.retry;
      return false;
    }
    cache.velocity.copy(trial);
    cache.ok = true;
    cache.time = time;
    return true;
  };

  const plan = (on: boolean, eye: Vector3, forward: Vector3, cross: Vector3, head: Vector3, up: Vector3) => {
    held = grabber.held;
    locked = null;
    full = null;
    shown = false;
    if (!held) return;
    dir.copy(cross).addScaledVector(forward, grabber.distance + GRAB.lead).sub(head).normalize();
    lift.copy(up);
    if (!on) return;
    shown = true;
    const target = pick(eye, forward);
    if (target?.weighed?.()) full = target;
    else if (target && solve(held, target)) {
      locked = target;
      drawn.copy(cache.velocity);
      return;
    }
    grabber.launch(dir, lift, drawn);
    trace(world, held, held.position, drawn, arc, clear);
  };

  const fire = () => {
    if (shown && held === grabber.held) return grabber.throw(dir, lift, drawn);
    return grabber.throw(dir, lift);
  };

  const reset = () => {
    held = null;
    locked = null;
    full = null;
    shown = false;
    cache.body = null;
    cache.target = null;
    cache.ok = false;
  };

  return {
    arc,
    plan,
    fire,
    reset,
    get locked() {
      return locked;
    },
    get full() {
      return full;
    },
    get shown() {
      return shown;
    },
    get velocity() {
      return drawn;
    },
  };
}

export type ThrowAim = ReturnType<typeof createThrowAim>;

export function createArcView() {
  const group = new Group();
  const dotMat = new MeshBasicMaterial({ color: color(TINT.plain), transparent: true, opacity: 0.85, depthTest: false, depthWrite: false });
  const ringMat = new MeshBasicMaterial({ color: color(TINT.plain), depthTest: false, depthWrite: false });
  const edgeMat = new MeshBasicMaterial({ color: color(TINT.edge), depthTest: false, depthWrite: false });
  const dots = new InstancedMesh(new OctahedronGeometry(THROW.dot, 0), dotMat, ARC.samples);
  const ring = new Mesh(new TorusGeometry(THROW.ring, 0.035, 3, 10).rotateX(Math.PI / 2), ringMat);
  const edge = new Mesh(new TorusGeometry(THROW.ring, 0.035 + THROW.edge, 3, 10).rotateX(Math.PI / 2), edgeMat);
  ring.add(edge);
  for (const o of [dots, ring, edge]) {
    o.frustumCulled = false;
    o.renderOrder = 10;
    o.raycast = () => undefined;
  }
  edge.renderOrder = 11;
  ring.renderOrder = 12;
  const outlineMat = new MeshBasicMaterial({ color: color(TINT.held), depthTest: false, depthWrite: false });
  const outline = new Mesh(new TorusGeometry(1, 0.018, 3, 24).rotateX(Math.PI / 2), outlineMat);
  outline.frustumCulled = false;
  outline.renderOrder = 10;
  outline.raycast = () => undefined;
  group.add(dots, ring, outline);
  group.name = "throw-arc";
  group.visible = false;
  const m = new Matrix4();
  const q = new Quaternion();
  const s = new Vector3();
  const Y = new Vector3(0, 1, 0);
  const plain = color(TINT.plain);
  const gold = color(TINT.lock);

  const show = (aim: ThrowAim) => {
    group.visible = aim.shown;
    if (!aim.shown) return;
    const { arc } = aim;
    const lock = aim.locked;
    dotMat.color.copy(lock ? gold : plain);
    ringMat.color.copy(lock ? gold : plain);
    const full = aim.full;
    outline.visible = !!full;
    if (full) {
      outline.position.copy(full.at).addScaledVector(full.up, 0.04);
      outline.quaternion.setFromUnitVectors(Y, full.up);
      outline.scale.setScalar(full.radius + 0.25);
    }
    let n = 0;
    for (let i = 1; i < arc.count; i++) {
      const k = 1 - (0.5 * i) / arc.count;
      dots.setMatrixAt(n++, m.compose(arc.points[i], q.identity(), s.setScalar(k)));
    }
    dots.count = n;
    dots.instanceMatrix.needsUpdate = true;
    ring.visible = arc.landed;
    if (!arc.landed) return;
    ring.position.copy(arc.touch).addScaledVector(arc.normal, 0.03);
    ring.quaternion.setFromUnitVectors(Y, arc.normal);
    ring.scale.setScalar(lock ? Math.max(1, lock.radius / THROW.ring) : 1);
  };

  return {
    group,
    show,
    hide() {
      group.visible = false;
    },
    dispose() {
      dots.geometry.dispose();
      ring.geometry.dispose();
      edge.geometry.dispose();
      outline.geometry.dispose();
      dotMat.dispose();
      ringMat.dispose();
      edgeMat.dispose();
      outlineMat.dispose();
      dots.dispose();
    },
  };
}
