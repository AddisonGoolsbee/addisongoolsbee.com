import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, Mesh, Quaternion, Vector3 } from "three";
import { box, type Body } from "../../engine/physics3d";
import { faceted, paint, withOutline } from "../../engine/style";
import { WALL, block, glow, lamp, painted, room, stub, world, type Build, type RoomSpec, type V3 } from "./kit";
import { DOOR_H, DOOR_W, MIRROR } from "./layout";

const DOOR: [number, number] = [DOOR_W, DOOR_H];
const RATE = 1.2;
const STUCK = 0.05;

export function buildMirror(b: Build, spec: RoomSpec, flip: 1 | -1) {
  const shell = room(b, { ...spec, floor: flip === 1 ? spec.floor : [spec.floor[1], spec.floor[0]] });
  const [west, glass, out] = spec.holes!;
  const frames = { west: shell.frames.get(west)!, glass: shell.frames.get(glass)!, out: out ? shell.frames.get(out)! : null };
  stub(b, frames.west, DOOR, "gold-deep");
  stub(b, frames.glass, MIRROR.size, "gold-deep");
  const [cx, , cz] = spec.center;
  const at = (dx: number, y: number, dz: number): V3 => [cx + dx, y, cz + dz * flip];
  const { y1 } = shell.inner;
  block(b, [1.4, 2.2, 0.6], at(1.5, 1.1, 3.6), "plum-deep", { outline: true });
  block(b, [1.5, 0.06, 0.62], at(1.5, 2.23, 3.6), "gold", { solid: false });
  block(b, [2.2, 0.45, 0.6], at(1.8, 0.225, -3.6), "dusk", { outline: true });
  block(b, [0.6, 0.6, 0.6], at(-2.8, 0.3, -2.6), "gold-deep", { outline: true });
  block(b, [0.45, 0.45, 0.45], at(-2.75, 0.825, -2.55), "turquoise", { outline: true });
  block(b, [3, 0.02, 2], at(-0.5, 0.01, 1), "plum", { solid: false });
  block(b, [1.2, 0.8, 0.05], at(-1.6, 1.8, 3.97), "gold-deep", { solid: false });
  block(b, [0.96, 0.56, 0.06], at(-1.6, 1.8, 3.96), "turquoise", { solid: false }).material = glow("turquoise");
  const pole = withOutline(new Mesh(paint(faceted(new CylinderGeometry(0.06, 0.12, 1.7, 6)), "ink", 0.03), painted()));
  pole.position.copy(world(b, at(2.9, 0.85, 1.9)));
  b.group.add(pole);
  lamp(b, [0.36, 0.3, 0.36], at(2.9, 1.85, 1.9), "gold");
  const plant = withOutline(new Mesh(paint(faceted(new IcosahedronGeometry(0.42, 0)), "lagoon", 0.08), painted()));
  plant.position.copy(world(b, at(-3.3, 0.95, 3.3)));
  b.group.add(plant);
  block(b, [0.5, 0.5, 0.5], at(-3.3, 0.25, 3.3), "dusk", { outline: true });
  lamp(b, [1.2, 0.05, 1.2], at(0, y1 - 0.03, 0), "paper");
  return { west: frames.west, glass: frames.glass, out: frames.out ? exit(b, frames.out) : null };
}

function exit(b: Build, at: Matrix4) {
  stub(b, at, DOOR, "gold-deep");
  const turn = new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(at));
  const water = new Mesh(new BoxGeometry(DOOR_W + 0.3, DOOR_H + 0.3, 0.05), glow("lagoon"));
  water.position.set(0, DOOR_H / 2, WALL / 2 - 0.95).applyMatrix4(at);
  water.quaternion.copy(turn);
  b.group.add(water);
  const closed = new Vector3(0, DOOR_H / 2, 0.07).applyMatrix4(at);
  const up = new Vector3(0, 1, 0).transformDirection(at);
  const slab = new Mesh(paint(faceted(new BoxGeometry(DOOR_W, DOOR_H, 0.08)), "gold-deep", 0.04), painted());
  slab.quaternion.copy(turn);
  b.group.add(slab);
  const body: Body = b.world.add({ shape: box(DOOR_W, DOOR_H, 0.08), kind: "kinematic", position: closed.clone(), quaternion: turn });
  const target = new Vector3();
  let lift = STUCK;
  const place = (h: number) => {
    target.copy(closed).addScaledVector(up, lift);
    body.drive(target, turn, h);
    slab.position.copy(target);
  };
  place(1);
  return {
    at,
    inverse: at.clone().invert(),
    get lift() {
      return lift;
    },
    step(h: number, open: boolean) {
      const goal = open ? DOOR_H : STUCK;
      lift = goal > lift ? Math.min(goal, lift + RATE * h) : Math.max(goal, lift - RATE * h);
      place(h);
    },
    dispose() {
      b.world.remove(body);
    },
  };
}

export function reflection(from: Matrix4, to: Matrix4) {
  return new Matrix4().multiplyMatrices(to, new Matrix4().makeScale(-1, 1, 1)).multiply(from.clone().invert());
}
