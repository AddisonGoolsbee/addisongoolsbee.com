import { Quaternion, Vector3 } from "three";
import { sphere, zone, type Body, type SphereZone } from "../../../engine/physics3d";
import { ball } from "./art";
import { G, lift, on } from "./place";
import type { Builder, Spot } from "./types";

export interface MoonOptions {
  name: string;
  radius: number;
  range: number;
  tint: string;
  floor: string;
  seed: number;
  at: Vector3;
}

export interface Moonlet {
  readonly body: Body;
  readonly field: SphereZone;
  readonly center: Vector3;
  readonly radius: number;
  readonly turn: Quaternion;
  pin(d: Vector3, h?: number): Spot;
  move(to: Vector3, h: number, turn?: Quaternion): void;
}

export function moonlet(b: Builder, o: MoonOptions): Moonlet {
  const center = o.at.clone();
  const body = b.body({ shape: sphere(o.radius), kind: "kinematic", position: center.clone(), friction: 0.9, restitution: 0.05, grabbable: false, name: o.name });
  const mesh = ball(b.kit, new Vector3(), o.radius, o.tint, o.floor, o.seed, 1);
  b.add(mesh);
  b.world.bind(body, mesh);
  const field = b.zone(zone.sphere(center.clone(), o.radius, { g: G, range: o.range, name: b.planet.id }));
  const turn = new Quaternion();
  const pins: { spot: Spot; offset: Vector3; up: Vector3 }[] = [];
  const place = () => {
    field.center.copy(center);
    for (const p of pins) {
      p.spot.up.copy(p.up).applyQuaternion(turn);
      p.spot.at.copy(p.offset).applyQuaternion(turn).add(center);
    }
  };
  return {
    body,
    field,
    center,
    radius: o.radius,
    turn,
    pin(d, h = 0) {
      const local = d.clone().normalize().applyQuaternion(turn.clone().invert());
      const spot = lift(on(center, o.radius, d), h);
      pins.push({ spot, offset: local.clone().multiplyScalar(o.radius + h), up: local });
      return spot;
    },
    move(to, h, q) {
      if (q) turn.copy(q);
      body.drive(to, turn, h);
      center.copy(to);
      place();
    },
  };
}

export function orbit(origin: Vector3, normal: Vector3, radius: number) {
  const n = normal.clone().normalize();
  const u = new Vector3(1, 0, 0).projectOnPlane(n);
  if (u.lengthSq() < 0.1) u.set(0, 0, 1).projectOnPlane(n);
  u.normalize();
  const v = n.clone().cross(u);
  return {
    u,
    v,
    n,
    at: (angle: number, out = new Vector3()) => out.copy(origin).addScaledVector(u, Math.cos(angle) * radius).addScaledVector(v, Math.sin(angle) * radius),
    angleOf: (d: Vector3) => Math.atan2(d.dot(v), d.dot(u)),
    dir: (angle: number) => u.clone().multiplyScalar(Math.cos(angle)).addScaledVector(v, Math.sin(angle)).normalize(),
  };
}
