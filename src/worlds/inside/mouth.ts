import { Matrix4, Quaternion, Ray, Vector3, type PerspectiveCamera } from "three";
import type { Handoff } from "../../engine/handoff";
import type { Look } from "../../engine/look";
import type { Body, CharacterController, MoveInput, World } from "../../engine/physics3d";
import { absolute, relative, type Frame, type V3 } from "../../engine/portals";
import { JUG, type Jug } from "../../engine/props/jug";
import { JUG_SCALE } from "./layout";

export const MOUTH_JUG = 2;
export const MOUTH = { reach: 1.5, cone: 0.55, aim: 1.4, push: 0.35, lean: 0.25, dive: 0.6, rise: 0.8, near: 0.004, side: 0.55 };
const KEY = "station:jug";

const v3 = (v: Vector3): V3 => [v.x, v.y, v.z];
const smooth = (t: number) => t * t * (3 - 2 * t);

export function jugFrame(jug: Jug): Frame {
  const q = jug.body.quaternion;
  const origin = new Vector3(0, JUG.mouth.y, 0).add(jug.object.children[0].position).applyQuaternion(q).add(jug.body.position);
  return { origin: v3(origin), up: v3(new Vector3(0, 1, 0).applyQuaternion(q)), forward: v3(new Vector3(0, 0, -1).applyQuaternion(q)) };
}

const scaled = (h: Handoff, k: number): Handoff => ({ ...h, offset: h.offset.map((x) => x * k) as V3 });

const aimAt = (from: Vector3, dir: Vector3, up: Vector3, out: Quaternion) => out.setFromRotationMatrix(new Matrix4().lookAt(from, from.clone().add(dir), up));

export interface MouthOptions {
  jugs: Jug[];
  world: World;
  controller: CharacterController;
  look: Look;
  camera: PerspectiveCamera;
  arrival: Handoff | null;
  open?: () => boolean;
}

export function jugMouth(o: MouthOptions) {
  const c = o.controller;
  const camera = o.camera;
  const near = camera.near;
  const ray = new Ray();
  const view = new Vector3();
  const mouth = new Vector3();
  const axis = new Vector3();
  let pushing = 0;
  let aimed = -1;
  let leaning = false;
  let dive: { t: number; jug: number; from: Vector3; fromQ: Quaternion; sent: boolean } | null = null;
  let rise: { t: number; from: Vector3; fromQ: Quaternion } | null = null;
  let out: Handoff | null = null;

  const setNear = (n: number) => {
    camera.near = n;
    camera.updateProjectionMatrix();
  };

  const arrival = o.arrival?.edge === "jug" ? o.arrival : null;
  if (arrival) {
    const index = Number(sessionStorage.getItem(KEY) ?? MOUTH_JUG);
    sessionStorage.removeItem(KEY);
    const jug = o.jugs[index];
    const frame = jugFrame(jug);
    const pose = absolute(frame, scaled(arrival, 1 / JUG_SCALE));
    const from = new Vector3(...pose.position);
    const jugAxis = new Vector3(...frame.up);
    const side = from.clone().sub(new Vector3(...frame.origin)).projectOnPlane(jugAxis);
    if (side.lengthSq() < 1e-10) side.set(...frame.forward);
    const g = o.world.gravityAt(jug.body.position, new Vector3());
    const up = g.lengthSq() > 0.36 ? g.negate().normalize() : c.up.clone();
    side.projectOnPlane(up).normalize();
    const base = jug.body.position.clone().addScaledVector(side, MOUTH.side);
    const solid = (b: Body) => b.kind === "static";
    const feet = o.world.raycast(base.clone().addScaledVector(up, 0.8), up.clone().negate(), 3, solid)?.point ?? base;
    c.teleport(feet);
    const d = new Vector3(...frame.origin).sub(c.eye(1)).normalize();
    o.look.set(Math.atan2(-d.x, -d.z), Math.asin(d.y));
    rise = { t: 0, from, fromQ: aimAt(from, new Vector3(...pose.look), side, new Quaternion()) };
    setNear(MOUTH.near);
  }

  const find = () => {
    if (o.open && !o.open()) return -1;
    camera.getWorldDirection(view);
    ray.set(camera.position, view);
    for (const [i, jug] of o.jugs.entries()) {
      if (jug.capped || jug.body.held) continue;
      const f = jugFrame(jug);
      mouth.set(...f.origin);
      axis.set(...f.up);
      const to = mouth.clone().sub(camera.position);
      if (to.length() > MOUTH.reach || to.dot(view) <= 0) continue;
      if (view.angleTo(axis.clone().negate()) > MOUTH.cone) continue;
      if (ray.distanceToPoint(mouth) > JUG.mouth.radius * MOUTH.aim) continue;
      return i;
    }
    return -1;
  };

  const target = (jug: Jug, pos: Vector3, q: Quaternion) => {
    const f = jugFrame(jug);
    axis.set(...f.up);
    pos.set(...f.origin).addScaledVector(axis, -0.03);
    return aimAt(pos, axis.clone().negate(), new Vector3(...f.forward), q);
  };

  return {
    gate(input: MoveInput) {
      leaning = !dive && aimed >= 0 && input.z > 0;
      if (dive || leaning) Object.assign(input, { x: 0, z: 0, jump: false });
    },
    update(dt: number) {
      if (rise) {
        rise.t = Math.min(1, rise.t + dt / MOUTH.rise);
        const e = smooth(rise.t);
        camera.position.lerpVectors(rise.from, camera.position.clone(), e);
        camera.quaternion.slerpQuaternions(rise.fromQ, camera.quaternion.clone(), e);
        camera.updateMatrixWorld();
        if (rise.t >= 1) {
          rise = null;
          setNear(near);
        }
        return;
      }
      if (dive) {
        dive.t = Math.min(1, dive.t + dt / MOUTH.dive);
        const to = new Vector3();
        const toQ = target(o.jugs[dive.jug], to, new Quaternion());
        camera.position.lerpVectors(dive.from, to, dive.t * dive.t);
        camera.quaternion.slerpQuaternions(dive.fromQ, toQ, smooth(dive.t));
        camera.updateMatrixWorld();
        if (dive.t >= 1 && !dive.sent) {
          dive.sent = true;
          const jug = o.jugs[dive.jug];
          const velocity = to.clone().sub(dive.from).multiplyScalar(2 / MOUTH.dive);
          sessionStorage.setItem(KEY, String(dive.jug));
          out = scaled({ edge: "jug", ...relative(jugFrame(jug), { position: v3(to), look: v3(axis.clone().negate()), velocity: v3(velocity) }) }, JUG_SCALE);
        }
        return;
      }
      const i = find();
      pushing = leaning && i === aimed ? pushing + dt : 0;
      aimed = i;
      if (!pushing) return;
      mouth.set(...jugFrame(o.jugs[i]).origin);
      camera.position.lerp(mouth, (MOUTH.lean * pushing) / MOUTH.push);
      camera.updateMatrixWorld();
      if (pushing < MOUTH.push) return;
      dive = { t: 0, jug: i, from: camera.position.clone(), fromQ: camera.quaternion.clone(), sent: false };
      setNear(MOUTH.near);
    },
    after() {
      const h = out;
      out = null;
      return h;
    },
  };
}

export type JugMouth = ReturnType<typeof jugMouth>;
