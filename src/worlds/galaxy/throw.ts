import { Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, TorusGeometry, Vector3 } from "three";
import { createArc, lands, lob, trace, type Body, type CharacterController, type Grabber, type ThrowTarget, type World } from "../../engine/physics3d";
import { color } from "../../engine/style";

export const THROW = { cone: (12 * Math.PI) / 180, boost: 1.25, range: 25, dot: 0.06, ring: 0.3, reuse: 8, drift: 0.12 };

export function createThrowAim(world: World, character: CharacterController, grabber: Grabber, targets: readonly ThrowTarget[]) {
  const arc = createArc();
  const velocity = new Vector3();
  const to = new Vector3();
  let locked: ThrowTarget | null = null;
  let held: Body | null = null;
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

  const solved = { target: null as ThrowTarget | null, from: new Vector3(), velocity: new Vector3(), age: 0, ok: false };

  const plan = (eye: Vector3, forward: Vector3, dir: Vector3, lift: Vector3, fresh = false) => {
    held = grabber.held;
    locked = null;
    if (!held) return null;
    const target = pick(eye, forward);
    const keep = !fresh && !!target && solved.target === target && solved.age++ < THROW.reuse && solved.from.distanceTo(held.position) < THROW.drift;
    if (keep && solved.ok) {
      trace(world, held, held.position, velocity.copy(solved.velocity), arc, clear);
      if (lands(arc, target)) {
        locked = target;
        return velocity;
      }
      solved.target = null;
    }
    if (target && !keep) {
      solved.ok = lob(world, held, held.position, target, grabber.speed(held) * THROW.boost, arc, clear, solved.velocity);
      Object.assign(solved, { target, age: 0 });
      solved.from.copy(held.position);
      if (solved.ok) {
        locked = target;
        return velocity.copy(solved.velocity);
      }
    }
    grabber.launch(dir, lift, velocity);
    trace(world, held, held.position, velocity, arc, clear);
    return velocity;
  };

  return {
    arc,
    plan,
    get locked() {
      return locked;
    },
  };
}

export type ThrowAim = ReturnType<typeof createThrowAim>;

const MAX = 40;

export function createArcView() {
  const group = new Group();
  const dotMat = new MeshBasicMaterial({ color: color("cream"), transparent: true, opacity: 0.85, depthTest: false, depthWrite: false });
  const ringMat = new MeshBasicMaterial({ color: color("cream"), depthTest: false, depthWrite: false });
  const dots = new InstancedMesh(new OctahedronGeometry(THROW.dot, 0), dotMat, MAX);
  const ring = new Mesh(new TorusGeometry(THROW.ring, 0.035, 3, 10).rotateX(Math.PI / 2), ringMat);
  for (const o of [dots, ring]) {
    o.frustumCulled = false;
    o.renderOrder = 10;
    o.raycast = () => undefined;
  }
  group.add(dots, ring);
  group.visible = false;
  const m = new Matrix4();
  const q = new Quaternion();
  const s = new Vector3();
  const Y = new Vector3(0, 1, 0);
  const plain = color("cream");
  const gold = color("gold");

  const show = (aim: ThrowAim | null) => {
    group.visible = !!aim;
    if (!aim) return;
    const { arc } = aim;
    const lock = aim.locked;
    dotMat.color.copy(lock ? gold : plain);
    ringMat.color.copy(lock ? gold : plain);
    let n = 0;
    for (let i = 1; i < arc.count && n < MAX; i++) {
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
    dispose() {
      dots.geometry.dispose();
      ring.geometry.dispose();
      dotMat.dispose();
      ringMat.dispose();
      dots.dispose();
    },
  };
}
