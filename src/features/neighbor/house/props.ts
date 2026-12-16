import { Mesh, Quaternion, Vector3, type Scene } from "three";
import { box, sphere, type Body, type World } from "../../../engine/physics3d";
import { rock, toon, withOutline } from "../../../engine/style";
import { part } from "../../../engine/style/shapes";
import { at, CAIRN, facing, HOOKS, SHELF, SLIPPERS } from "./layout";
import { bookGeometry, SCARF, scarf, shelfBooks, slippers } from "./room";
import { mix } from "./tint";

export interface Prop {
  body: Body;
  mesh: Mesh;
  size: number;
}

const Y = new Vector3(0, 1, 0);
const yawQ = (a: number) => new Quaternion().setFromAxisAngle(Y, a);
const onWall = (angle: number, r: number, local: Vector3) => {
  const q = yawQ(facing(angle));
  return { position: local.clone().applyQuaternion(q).add(at(angle, r)), quaternion: q };
};

export function* growProps(world: World, scene: Scene, o: { belongings: boolean }): Generator<unknown, Prop[]> {
  const mat = toon("#ffffff", { vertexColors: true });
  const props: Prop[] = [];
  const add = (name: string, mesh: Mesh, body: Body, size: number) => {
    body.name = name;
    scene.add(mesh);
    world.bind(body, mesh);
    props.push({ body, mesh, size });
  };

  shelfBooks()
    .filter((b) => b.loose && o.belongings)
    .forEach((b, i) => {
      const { position, quaternion } = onWall(SHELF.angle, SHELF.r, new Vector3(b.x, b.y, 0.02));
      const body = world.add({ shape: box(b.w, b.h, b.d), position, quaternion, mass: 0.45, friction: 0.7, restitution: 0.05, sleeping: true });
      add(`book-${i}`, withOutline(new Mesh(bookGeometry(b), mat)), body, 0.45);
    });
  yield;

  const hung = onWall(HOOKS.angle, HOOKS.r, SCARF.at);
  if (o.belongings) add("scarf", withOutline(new Mesh(scarf(), mat)), world.add({ shape: box(SCARF.size.x, SCARF.size.y, SCARF.size.z), position: hung.position, quaternion: hung.quaternion, mass: 0.25, friction: 0.9, restitution: 0, sleeping: true }), 0.3);

  for (const side of o.belongings ? [-1, 1] : []) {
    const q = yawQ(facing(SLIPPERS.angle) + SLIPPERS.turn + side * 0.06);
    const position = new Vector3(side * 0.08, 0.03, 0).applyQuaternion(q).add(at(SLIPPERS.angle, SLIPPERS.r));
    const geometry = slippers(1).translate(0, -0.03, 0);
    add(`slipper-${side < 0 ? "left" : "right"}`, withOutline(new Mesh(geometry, mat)), world.add({ shape: box(0.1, 0.06, 0.26), position, quaternion: q, mass: 0.2, friction: 0.8, restitution: 0.1, sleeping: true }), 0.3);
  }
  yield;

  [0, 1, 2].forEach((i) => {
    const r = 0.055 + 0.01 * i;
    const a = 2.2 + i * 0.7;
    const mesh = withOutline(new Mesh(part(rock(r, 120 + i, 1, 0.2, 0.7), mix("moonlit-lo", "dusk", 0.3 + 0.15 * i), { jitter: 0.08 }), mat));
    add(`pebble-${i}`, mesh, world.add({ shape: sphere(r * 0.8), position: new Vector3(CAIRN.x + Math.cos(a) * 0.85, 0.1, CAIRN.z + Math.sin(a) * 0.85), mass: 0.35 }), 0.3);
  });
  return props;
}
