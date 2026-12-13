import { Quaternion, Vector3 } from "three";

export const LINE = { time: 9, join: 0.8, side: 0.12, hang: 0.8 };

export interface LineEnds {
  top: Vector3;
  foot: Vector3;
  side: Vector3;
  topUp: Vector3;
  footUp: Vector3;
}

export function linePoint(ends: LineEnds, down: boolean, t: number) {
  const u = Math.min(1, t / LINE.time);
  const e = u * u * u * (u * (u * 6 - 15) + 10);
  const span = ends.top.distanceTo(ends.foot);
  const high = 1.4 / span;
  const low = 1 - 0.4 / span;
  const w = down ? high + (low - high) * e : low + (high - low) * e;
  const along = ends.foot.clone().sub(ends.top).normalize();
  const below = new Vector3().crossVectors(ends.side, along).normalize();
  if (below.dot(ends.topUp.clone().add(ends.footUp)) > 0) below.negate();
  return {
    done: u >= 1,
    up: ends.topUp.clone().lerp(ends.footUp, w).normalize(),
    at: ends.top.clone().lerp(ends.foot, w).addScaledVector(ends.side, LINE.side).addScaledVector(below, LINE.hang),
  };
}

const FORWARD = new Vector3(0, 0, -1);
const UP = new Vector3(0, 1, 0);
const turn = new Quaternion();

export function steer(view: Quaternion, dir: Vector3, up: Vector3, dt: number) {
  view.premultiply(turn.setFromUnitVectors(FORWARD.clone().applyQuaternion(view), dir));
  const want = up.clone().projectOnPlane(dir);
  const level = Math.min(1, Math.max(0, (want.length() - 0.25) / 0.5));
  if (level === 0) return view;
  want.normalize();
  const have = UP.clone().applyQuaternion(view);
  const roll = Math.atan2(have.clone().cross(want).dot(dir), have.dot(want));
  return view.premultiply(turn.setFromAxisAngle(dir, roll * level * Math.min(1, 4 * dt))).normalize();
}
