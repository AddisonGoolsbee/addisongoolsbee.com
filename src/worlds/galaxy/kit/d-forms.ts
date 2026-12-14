import { Mesh, Vector3 } from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { convex, sphere, zone } from "../../../engine/physics3d";
import { color, faceted, paint, withOutline } from "../../../engine/style";
import { ball } from "./art";
import { G, frame } from "./place";
import type { Builder } from "./types";

export interface Moonlet {
  center: Vector3;
  radius: number;
  range: number;
  priority: number;
  tint: string;
  floor: string;
  seed: number;
}

export function moonlet(b: Builder, m: Moonlet) {
  const field = b.zone(zone.sphere(m.center, m.radius, { g: G, range: m.range, priority: m.priority, name: b.planet.id }));
  const body = b.still(sphere(m.radius), m.center);
  const mesh = ball(b.kit, m.center, m.radius, m.tint, m.floor, m.seed, 1);
  b.add(mesh);
  return { field, body, mesh };
}

export interface Disc {
  mid: Vector3;
  up: Vector3;
  half: number;
  edge: number;
  range: number;
  tint: string;
  rim: string;
  mark?: Vector3;
}

export function disc(b: Builder, d: Disc) {
  const q = frame(d.up);
  const rim: Vector3[] = [];
  for (let i = 0; i < 16; i++)
    for (let j = 0; j <= 4; j++) {
      const a = (i / 16) * Math.PI * 2;
      const t = -Math.PI / 2 + (j / 4) * Math.PI;
      const w = d.half - d.edge + Math.cos(t) * d.edge;
      rim.push(new Vector3(Math.cos(a) * w, Math.sin(t) * d.edge, Math.sin(a) * w));
    }
  const hull = convex(rim);
  const body = b.still(hull.shape, d.mid.clone().add(hull.center.clone().applyQuaternion(q)), q);
  const mark = d.mark?.clone().applyQuaternion(q.clone().invert()).setY(0).normalize();
  const geometry = paint(faceted(new ConvexGeometry(rim)), d.tint, 0.06, (p) => {
    const r = Math.hypot(p.x, p.z);
    if (mark && r > d.half - d.edge - 0.3 && (p.x * mark.x + p.z * mark.z) / Math.max(r, 1e-6) > 0.97) return color("gold");
    return r > d.half - d.edge * 0.6 ? color(d.rim) : null;
  });
  const mesh = withOutline(new Mesh(geometry, b.kit.lit));
  mesh.position.copy(d.mid);
  mesh.quaternion.copy(q);
  b.add(mesh);
  const field = b.zone(zone.cylinder(d.mid.clone().addScaledVector(d.up, -d.edge), d.mid.clone().addScaledVector(d.up, d.edge), d.half, { g: G, range: d.range, round: d.edge, priority: 1, name: b.planet.id }));
  return { body, field, mesh };
}
