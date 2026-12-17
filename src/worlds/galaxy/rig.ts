import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from "three";
import { cast, frameQuaternion, type Body, type CharacterController, type World } from "../../engine/physics3d";
import type { Look } from "../../engine/look";
import type { Watch } from "./kit/types";

export const WATCH = { back: 3.4, rise: 3.6, ahead: 2, ease: 0.6, turn: 3, slow: 0.05 };

export const watchSeat = (at: Vector3, up: Vector3, ahead: Vector3, out: Vector3) => out.copy(at).addScaledVector(up, 0.3 + WATCH.rise).addScaledVector(ahead, -WATCH.back);
export const RIG = { distance: 5.4, flight: 8.5, height: 0.35, near: 0.9, rate: 7, fov: 62, sprint: 6, flightFov: 8, side: 0.9, rise: 0.3, ease: 0.25, clear: 0.12, ball: 0.2, hide: 1.1, room: 1.4, swing: 0.1, steep: 1.45 };

const Y = new Vector3(0, 1, 0);
const XAXIS = new Vector3(1, 0, 0);
const tmp = new Quaternion();

export function createRig(camera: PerspectiveCamera, character: CharacterController, world: World, look: Look) {
  const frame = frameQuaternion(character.up, character.forward);
  const target = new Quaternion();
  const view = new Quaternion();
  const pivot = new Vector3();
  const back = new Vector3();
  const want = new Vector3();
  const offset = new Vector3();
  const side = new Vector3();
  const up = new Vector3();
  const shifted = new Vector3();
  const pushed = new Vector3();
  const base = new Vector3();
  const eye = new Vector3();
  const line = new Vector3();
  let distance = RIG.distance;
  let fov = RIG.fov;
  let shoulder = 0;
  let pull: number = RIG.distance;
  let tilt = 0;
  const probe = new Quaternion();
  const dir = new Vector3();
  const spot = new Vector3();
  let watched = 0;
  let watching = false;
  const watchAt = new Vector3();
  const watchUp = new Vector3();
  const watchDir = new Vector3();
  const travel = new Vector3();
  const seat = new Vector3();
  const sightAt = new Vector3();
  const lookTo = new Vector3();
  const aimAt = new Matrix4();
  const watchView = new Quaternion();
  const mine = (b: Body) => b !== character.body && b !== character.legs && b.kind !== "dynamic";

  const follow = (dt: number, w: Watch | null, reduced: boolean, snap: boolean) => {
    if (w) {
      world.gravityAt(w.at, watchUp).negate().normalize();
      travel.copy(w.ahead).projectOnPlane(watchUp);
      const fresh = !watching || snap || reduced;
      watchDir.projectOnPlane(watchUp).normalize();
      if (travel.length() > WATCH.slow) {
        travel.normalize();
        if (fresh) watchDir.copy(travel);
        else watchDir.applyAxisAngle(watchUp, Math.atan2(lookTo.crossVectors(watchDir, travel).dot(watchUp), watchDir.dot(travel)) * (1 - Math.exp(-WATCH.turn * dt)));
      } else if (fresh) watchDir.copy(back).negate().projectOnPlane(watchUp).normalize();
      watchAt.copy(w.at);
      watching = true;
    }
    watched = snap || reduced ? (w ? 1 : 0) : Math.min(1, Math.max(0, watched + (w ? dt : -dt) / WATCH.ease));
    if (!watched) {
      watching = false;
      return;
    }
    sightAt.copy(watchAt).addScaledVector(watchUp, 0.3);
    watchSeat(watchAt, watchUp, watchDir, seat).sub(sightAt);
    const span = seat.length();
    const wall = cast(world, sightAt, seat.divideScalar(span), span, RIG.ball, mine);
    seat.multiplyScalar(wall === null ? span : Math.max(RIG.near, wall)).add(sightAt);
    aimAt.lookAt(seat, lookTo.copy(watchAt).addScaledVector(watchDir, WATCH.ahead), watchUp);
    watchView.setFromRotationMatrix(aimAt);
    const e = watched * watched * (3 - 2 * watched);
    camera.position.lerp(seat, e);
    camera.quaternion.slerp(watchView, e);
  };

  const aimed = (pitch: number, out: Quaternion) => out.copy(frame).multiply(tmp.setFromAxisAngle(Y, look.yaw)).multiply(tmp.setFromAxisAngle(XAXIS, pitch));
  const reachAt = (pitch: number, flying: boolean) => (flying ? RIG.flight : RIG.distance) * (1 - 0.4 * Math.max(0, pitch));

  const opens = (pitch: number) => {
    dir.set(0, 0, 1).applyQuaternion(aimed(pitch, probe));
    spot.copy(pivot).addScaledVector(dir, reachAt(pitch, false)).sub(eye);
    const span = spot.length();
    const t = cast(world, eye, spot.divideScalar(span), span, RIG.ball, mine);
    return t === null || t >= Math.min(span, RIG.room);
  };

  const swing = (k: number, flying: boolean) => {
    if (k > 0 || flying) return 0;
    const low = -RIG.steep;
    for (let p = look.pitch; ; p = Math.max(low, p - RIG.swing)) {
      if (opens(p)) return p - look.pitch;
      if (p <= low) return 0;
    }
  };

  const update = (dt: number, o: { alpha: number; fov: number; flying: boolean; sprinting: boolean; reduced: boolean; snap?: boolean; shoulder?: boolean; watch?: Watch | null }) => {
    frameQuaternion(character.up, character.forward, target);
    if (o.snap) frame.copy(target);
    else frame.slerp(target, 1 - Math.exp(-RIG.rate * dt));
    up.copy(Y).applyQuaternion(frame);
    character.eye(o.alpha, pivot).addScaledVector(up, RIG.height - 0.6);
    character.eye(o.alpha, eye);
    const goal = o.shoulder ? 1 : 0;
    shoulder = o.snap || o.reduced ? goal : shoulder + Math.sign(goal - shoulder) * Math.min(Math.abs(goal - shoulder), dt / RIG.ease);
    const k = shoulder * shoulder * (3 - 2 * shoulder);
    const lift = swing(k, o.flying);
    tilt = o.snap || o.reduced ? lift : tilt + (lift - tilt) * Math.min(1, dt * (lift < tilt ? 8 : 3));
    const pitch = look.pitch + tilt;
    aimed(pitch, view);
    offset.set(0, 0, 0);
    if (k > 0) {
      side.set(RIG.side, 0, 0).applyQuaternion(view).addScaledVector(up, RIG.rise).multiplyScalar(k);
      const length = side.length();
      side.divideScalar(length);
      const wall = world.raycast(pivot, side, length + 0.3, mine);
      offset.copy(side).multiplyScalar(wall ? Math.max(0, wall.distance - 0.3) : length);
    }
    back.set(0, 0, 1).applyQuaternion(view);
    const reach = reachAt(pitch, o.flying);
    const hit = world.raycast(shifted.addVectors(pivot, offset), back, reach + 0.3, mine);
    const plain = k > 0 && world.raycast(pivot, back, reach + 0.3, mine);
    const room = Math.min(hit ? Math.max(RIG.near, hit.distance - 0.3) : reach, plain ? Math.max(RIG.near, plain.distance - 0.3) : reach);
    distance = room < distance || o.snap ? room : distance + (room - distance) * Math.min(1, dt * 3);
    want.copy(shifted).addScaledVector(back, distance);
    if (k > 0) {
      line.subVectors(want, character.eye(o.alpha, eye));
      const span = line.length();
      const near = world.raycast(eye, line.divideScalar(span), span, mine);
      if (near) {
        const width = offset.length() * (near.distance / span);
        base.subVectors(want, offset).sub(eye).multiplyScalar(near.distance / span).add(eye);
        const edge = world.raycast(base, line.copy(offset).normalize(), width, mine);
        const keep = edge ? Math.max(0, edge.distance - RIG.clear) / width : 0;
        want.addScaledVector(offset, keep - 1);
        offset.multiplyScalar(keep);
      }
      world.clearance(want, RIG.clear, mine, pushed);
      offset.add(pushed.sub(want));
      want.add(pushed);
    }
    line.subVectors(want, character.eye(o.alpha, eye));
    const span = line.length();
    if (span > 1e-6) {
      line.divideScalar(span);
      const t = cast(world, eye, line, span, RIG.ball, mine);
      const free = t === null ? span : t;
      pull = free < pull || o.snap ? free : pull + (free - pull) * Math.min(1, dt * 3);
      if (pull < span) want.copy(eye).addScaledVector(line, pull);
    }
    camera.position.copy(want);
    camera.quaternion.copy(view);
    follow(dt, o.watch ?? null, o.reduced, !!o.snap);
    const f = o.fov + (o.flying && !o.reduced ? RIG.flightFov : 0) + (o.sprinting && !o.reduced ? RIG.sprint : 0);
    fov += (f - fov) * Math.min(1, dt * 6);
    if (Math.abs(camera.fov - fov) > 0.02) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  };

  const sight = (from: Vector3, forward: Vector3, eye: Vector3, cross: Vector3, head: Vector3) => {
    cross.copy(from).addScaledVector(forward, Math.max(0, pushed.subVectors(eye, from).dot(forward)));
    base.subVectors(from, offset);
    head.copy(base).addScaledVector(forward, Math.max(0, pushed.subVectors(eye, base).dot(forward)));
  };

  return {
    update,
    sight,
    pivot,
    offset,
    match(value: number) {
      fov = value;
    },
    get distance() {
      return distance;
    },
    get watched() {
      return watched;
    },
  };
}

export type Rig = ReturnType<typeof createRig>;
