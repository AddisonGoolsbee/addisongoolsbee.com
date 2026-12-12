import { Matrix3, Vector3 } from "three";
import { flight, solveLaunch, type GravityField } from "../../../engine/physics3d";

const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
const NUDGE = 0.01;

export function aim(fields: readonly GravityField[], from: Vector3, to: Vector3, time: number, h: number) {
  const v = solveLaunch(fields, from, to, time, h);
  const j = new Matrix3();
  for (let i = 0; i < 12; i++) {
    const at = flight(fields, from, v, time, h);
    const miss = to.clone().sub(at);
    if (miss.lengthSq() < 1e-6) break;
    const cols = AXES.map((a) => flight(fields, from, v.clone().addScaledVector(a, NUDGE), time, h).sub(at).divideScalar(NUDGE));
    j.set(cols[0].x, cols[1].x, cols[2].x, cols[0].y, cols[1].y, cols[2].y, cols[0].z, cols[1].z, cols[2].z);
    if (Math.abs(j.determinant()) < 1e-9) break;
    const step = miss.applyMatrix3(j.invert());
    if (step.length() > 6) step.setLength(6);
    v.add(step);
  }
  return v;
}
