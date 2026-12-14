import { DoubleSide, Group, Mesh, Vector3 } from "three";
import { toon } from "../../engine/style";
import { assemble, chamferBox, lathe, part, ring, rgb, strut } from "../../engine/style/shapes";
import { DOOR, ROOM, WINDOWS, segmentAngle } from "./layout";

export const HALL_SCALE = 0.3;

export function hallGeometry() {
  const { radius, thick, wall, apex, oculus } = ROOM;
  const outer = radius + thick;
  const parts = [
    part(lathe([[outer + 0.9, -4], [outer + 0.9, -0.6], [outer + 0.45, -0.25], [outer + 0.45, 0], [outer, 0], [outer, wall], [outer + 0.1, wall], [outer + 0.1, wall + 0.24], [outer, wall + 0.24]], 24), rgb("paper-dim"), { jitter: 0.05, seed: 1 }),
    part(ring(outer + 0.05, 0.14, 4, 32), rgb("turquoise"), { rot: [Math.PI / 2, 0, 0], at: [0, 0.4, 0], seed: 2 }),
  ];
  const dome: [number, number][] = [];
  for (let k = 0; k <= 6; k++) {
    const t = k / 6;
    dome.push([oculus + (outer - oculus) * Math.cos((t * Math.PI) / 2), wall + 0.2 + (apex - wall) * Math.sin((t * Math.PI) / 2)]);
  }
  parts.push(part(lathe(dome, 24), rgb("gold"), { jitter: 0.06, seed: 3 }));
  parts.push(part(ring(oculus + 0.05, 0.16, 4, 20), rgb("gold-hi"), { rot: [Math.PI / 2, 0, 0], at: [0, apex + 0.1, 0], seed: 4 }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pts = dome.map(([r, y]) => new Vector3(Math.sin(a) * (r + 0.08), y + 0.06, Math.cos(a) * (r + 0.08)));
    for (let k = 0; k < pts.length - 1; k++) parts.push(part(strut(pts[k], pts[k + 1], 0.12, 4), rgb("gold-lo"), { seed: 10 + i * 7 + k }));
  }
  for (const i of [0, ...WINDOWS]) {
    const a = segmentAngle(i);
    const h = i ? ROOM.head - ROOM.sill : DOOR.height;
    const y = i ? (ROOM.sill + ROOM.head) / 2 : DOOR.height / 2;
    const g = part(chamferBox(1.5, h, 0.2, 0.05), rgb(i ? "night" : "ink"), { seed: 80 + i });
    g.rotateY(a).translate(Math.sin(a) * (outer + 0.02), y, Math.cos(a) * (outer + 0.02));
    parts.push(g);
  }
  return assemble(parts);
}

export function buildHallExterior() {
  const material = toon("#ffffff", { vertexColors: true });
  material.side = DoubleSide;
  const group = new Group();
  group.add(new Mesh(hallGeometry(), material));
  group.scale.setScalar(HALL_SCALE);
  return group;
}
