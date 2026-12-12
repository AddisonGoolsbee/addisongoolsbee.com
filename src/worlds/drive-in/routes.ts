import { Matrix4, Vector3 } from "three";
import { COMET, LENS, cometDir } from "../lighthouse/routes";

const DEG = Math.PI / 180;

export const LIGHT = { pool: new Vector3(14, 0, 9.5), bearing: 80 * DEG, pitch: 6 * DEG, r: 0.9 };
export const lightDir = (out = new Vector3()) => out.set(Math.sin(LIGHT.bearing) * Math.cos(LIGHT.pitch), Math.sin(LIGHT.pitch), Math.cos(LIGHT.bearing) * Math.cos(LIGHT.pitch));

export const RIDE_UP = 1.065;
export const REACH = RIDE_UP / Math.sin(LIGHT.pitch);
export const landing = (out = new Vector3()) => out.copy(LIGHT.pool).addScaledVector(lightDir().setY(0).normalize(), -REACH * Math.cos(LIGHT.pitch));
const TURN = COMET.bearing - (LIGHT.bearing + Math.PI);

export function toLighthouse(out = new Matrix4()) {
  const axis = LIGHT.pool.clone().add(new Vector3(0, RIDE_UP, 0));
  const there = LENS.clone().addScaledVector(cometDir(), COMET.far);
  return out.makeTranslation(there.x, there.y, there.z).multiply(new Matrix4().makeRotationY(TURN)).multiply(new Matrix4().makeTranslation(-axis.x, -axis.y, -axis.z));
}
