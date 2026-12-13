import { CircleGeometry, Mesh, MeshBasicMaterial, Path, PlaneGeometry, Shape, ShapeGeometry, Vector3 } from "three";
import type { Ctx, Room, Sense } from "./context";
import { swingDoor } from "./door";
import { PORTHOLE, UPPER, WHITE } from "./layout";
import { bore } from "./porthole";

export const PAPER_WHITE = "#f6f4ee";
const FLOOR = "#e4e1d8";
const POSTER = "#e0202c";
const DOT = 0.025;

type Cut = { rect: [number, number, number, number] } | { circle: [number, number, number] };

function sheet(w: number, h: number, cuts: Cut[]) {
  const s = new Shape().moveTo(-w / 2, -h / 2).lineTo(w / 2, -h / 2).lineTo(w / 2, h / 2).lineTo(-w / 2, h / 2);
  for (const c of cuts) {
    const p = new Path();
    if ("rect" in c) {
      const [a, b, d, e] = c.rect;
      p.moveTo(a, d).lineTo(a, e).lineTo(b, e).lineTo(b, d);
    } else p.absarc(c.circle[0], c.circle[1], c.circle[2], 0, Math.PI * 2, true);
    s.holes.push(p);
  }
  return new ShapeGeometry(s, 24);
}

export function* buildWhite(ctx: Ctx): Generator<unknown, Room> {
  const { group, space } = ctx;
  const { x0, x1, z0, z1, door } = WHITE;
  const { y, ceiling: top } = UPPER;
  const paper = new MeshBasicMaterial({ color: PAPER_WHITE });
  const w = x1 - x0;
  const d = z1 - z0;
  const h = top - y;
  const cy = y + h / 2;
  const cz = (z0 + z1) / 2;
  const add = (m: Mesh) => (group.add(m), m);

  const leaf = { z0: door.z0 + 0.01, z1: door.z1 - 0.01, y0: y + 0.01, y1: y + door.h - 0.01 };
  add(new Mesh(sheet(d, h, [{ rect: [cz - leaf.z1, cz - leaf.z0, leaf.y0 - cy, leaf.y1 - cy] }]).rotateY(Math.PI / 2), paper)).position.set(x0 + 0.1005, cy, cz);
  const exit = bore("real");
  const pd = PORTHOLE.door;
  add(new Mesh(sheet(d, h, [{ rect: [pd.z0 - cz, pd.z1 - cz, -h / 2, y + pd.h - cy] }, { circle: [exit.to.z - cz, exit.to.y - cy, exit.clear] }]).rotateY(-Math.PI / 2), paper)).position.set(PORTHOLE.back - 0.08, cy, cz);
  add(new Mesh(new PlaneGeometry(w, h), paper)).position.set((x0 + x1) / 2, cy, z0 + 0.03);
  add(new Mesh(new PlaneGeometry(w, h).rotateY(Math.PI), paper)).position.set((x0 + x1) / 2, cy, z1 - 0.03);
  add(new Mesh(new PlaneGeometry(w, d).rotateX(Math.PI / 2), paper)).position.set((x0 + x1) / 2, top - 0.03, cz);
  add(new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: FLOOR }))).position.set((x0 + x1) / 2, y + 0.003, cz);
  ctx.kit.floor(x0 - 0.05, PORTHOLE.back, z0, z1, y, 0.2, null);
  yield;

  const dz = (door.z0 + door.z1) / 2;
  const dy = y + door.h / 2;
  add(new Mesh(new PlaneGeometry(door.z1 - door.z0, door.h).rotateY(-Math.PI / 2), new MeshBasicMaterial({ color: POSTER }))).position.set(PORTHOLE.back - 0.086, dy, dz);
  const ink = new MeshBasicMaterial({ color: "#111111" });
  add(new Mesh(new CircleGeometry(DOT, 16).rotateY(-Math.PI / 2), ink)).position.set(PORTHOLE.back - 0.09, dy, dz);
  add(new Mesh(new CircleGeometry(0.28, 24).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#d6d2c6" }))).position.set((x0 + x1) / 2, y + 0.006, dz);

  const hidden = swingDoor(ctx, { id: "white-door", hinge: new Vector3(x0 + 0.05, y, door.z0), size: [door.z1 - door.z0, door.h, 0.1], faces: [paper, paper, paper, paper, paper, paper], limit: -1.6, from: () => true, yaw: -Math.PI / 2 });
  const dot = new Mesh(new CircleGeometry(DOT, 16).rotateY(Math.PI), ink);
  dot.position.set(0, 0, -0.052);
  hidden.leaf.add(dot);
  return {
    frame(s: Sense) {
      hidden.frame(s.eye);
    },
    status: () => ({ white: hidden.state.opened ? 1 : 0 }),
    probe: {
      whiteSpot: () => space.point(new Vector3((x0 + x1) / 2, y, dz)).toArray(),
      whiteDoor: () => space.point(new Vector3(x0 + 0.05, dy, dz)).toArray(),
      whiteHandle: hidden.handle,
      whiteShades: () => ({ wall: paper.color.getHexString(), door: (hidden.leaf.material as MeshBasicMaterial[]).map((m) => m.color.getHexString()), outlined: hidden.leaf.children.some((c) => c !== dot) }),
      sill: () => space.point(new Vector3(-0.4, y, dz)).toArray(),
    },
  };
}
