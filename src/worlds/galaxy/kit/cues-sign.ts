import { BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, Group, Mesh } from "three";
import { shaded, type Kit } from "./art";

export const SIGN = { post: 0.8, wide: 1.05, tall: 0.78, deep: 0.08 };

export function sign(kit: Kit, tint = "lagoon") {
  const group = new Group();
  const mid = SIGN.post + SIGN.tall / 2;
  group.add(shaded(kit, new CylinderGeometry(0.05, 0.07, mid, 6).translate(0, mid / 2, -SIGN.deep / 2 - 0.06), "dusk", 0.05));
  group.add(shaded(kit, new BoxGeometry(SIGN.wide, SIGN.tall, SIGN.deep).translate(0, mid, 0), tint, 0.04));
  const face = new Group();
  face.position.set(0, mid, SIGN.deep / 2 + 0.005);
  group.add(face);
  return { group, face };
}

export function chevron(kit: Kit, tint: string, size = 0.12) {
  const g = new Group();
  for (const s of [-1, 1]) {
    const bar = new Mesh(new BoxGeometry(size * 1.1, size * 0.32, 0.01), kit.glow(tint));
    bar.position.set((s * size) / 2.6, 0, 0);
    bar.rotation.z = (-s * Math.PI) / 4;
    g.add(bar);
  }
  return g;
}

export function arrow(kit: Kit, tint: string, length = 0.3) {
  const g = new Group();
  const head = length * 0.4;
  const shaft = new Mesh(new BoxGeometry(length - head, head * 0.4, 0.01).translate((length - head) / 2, 0, 0), kit.glow(tint));
  const tip = new Mesh(new ConeGeometry(head * 0.55, head, 3).scale(1, 1, 0.15).rotateZ(-Math.PI / 2).translate(length - head / 2, 0, 0), kit.glow(tint));
  g.add(shaft, tip);
  return g;
}

export const dot = (kit: Kit, tint: string, radius = 0.08) => new Mesh(new CircleGeometry(radius, 8), kit.glow(tint));
