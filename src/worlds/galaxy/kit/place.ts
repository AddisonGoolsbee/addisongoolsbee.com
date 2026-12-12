import { Quaternion, Vector3 } from "three";
import { planet, sphere } from "../../../engine/physics3d";
import { ball } from "./art";
import type { Builder, Spot } from "./types";

export const PULL = 13;
export const HOLD = 3;
export const RANGE = 10;

export const vec = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const dir = (x: number, y: number, z: number) => new Vector3(x, y, z).normalize();

export const on = (center: Vector3, radius: number, d: Vector3): Spot => {
  const up = d.clone().normalize();
  return { at: center.clone().addScaledVector(up, radius), up };
};

export const mix = (...parts: [Vector3, number][]) => parts.reduce((s, [v, k]) => s.addScaledVector(v, k), new Vector3()).normalize();

export const toward = (from: Vector3, to: Vector3) => to.clone().sub(from).normalize();

export const lift = (s: Spot, h: number): Spot => ({ at: s.at.clone().addScaledVector(s.up, h), up: s.up.clone() });

export const turned = (up: Vector3, angle: number, hint = new Vector3(1, 0, 0)) => {
  const side = Math.abs(hint.dot(up)) > 0.9 ? new Vector3(0, 0, 1) : hint;
  return side.clone().projectOnPlane(up).normalize().applyAxisAngle(up, angle);
};

export const rotateDir = (d: Vector3, axis: Vector3, angle: number) => d.clone().applyAxisAngle(axis.clone().normalize(), angle).normalize();

export const frame = (up: Vector3, spin = 0) => new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), up.clone().normalize()).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), spin));

export interface Globe {
  center: Vector3;
  radius: number;
  tint: string;
  floor: string;
  seed: number;
  pull?: number;
  hold?: number;
  range?: number;
  detail?: number;
}

export function globe(b: Builder, g: Globe) {
  b.field(planet(g.center, g.radius + (g.hold ?? HOLD), g.pull ?? PULL, g.radius + (g.range ?? RANGE), b.planet.id));
  const body = b.still(sphere(g.radius), g.center);
  const mesh = ball(b.kit, g.center, g.radius, g.tint, g.floor, g.seed, g.detail ?? 2);
  b.add(mesh);
  return { body, mesh };
}

export const perpendicular = (d: Vector3, hint = new Vector3(0, 1, 0)) => {
  const p = d.clone().cross(hint);
  return p.lengthSq() > 1e-4 ? p.normalize() : d.clone().cross(new Vector3(1, 0, 0)).normalize();
};

export const beside = (center: Vector3, radius: number, d: Vector3, metres: number, hint?: Vector3) => on(center, radius, rotateDir(d, perpendicular(d, hint), metres / radius));

export const facing = (center: Vector3, target: Vector3, lean = 0.3) => mix([toward(center, target), 1], [new Vector3(0, 1, 0), lean]);
