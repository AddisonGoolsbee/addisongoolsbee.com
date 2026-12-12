import { Box3, Group, Vector3, type Matrix4, type Object3D, type PerspectiveCamera, type Scene } from "three";
import { uniform, type Body, type CharacterController, type Grabber, type World } from "../../engine/physics3d";
import type { Interact } from "../../engine/interact";
import type { Look } from "../../engine/look";
import type { Portals } from "../../engine/portal";
import { createJug, type Jug } from "../../engine/props/jug";
import { disposeTree } from "../../engine/style";
import { buildAvatar } from "./avatar";
import { releaseKit, type Build } from "./kit";
import { buildLabDoor } from "./labDoor";
import { BOOTH_DOOR, LAB_DOOR, PEEP } from "./layout";
import { buildCorridor, buildFoyer, buildHall } from "./rooms";

export { PLACE } from "./place";

export interface ImpossibleHost {
  scene: Scene;
  world: World;
  portals: Portals;
  interact: Interact;
  grabber: Grabber;
  character: CharacterController;
  camera: PerspectiveCamera;
  look: Look;
  root: HTMLElement;
  origin: Vector3;
  door: Matrix4;
  cell: string;
  grab(body: Body, object: Object3D): void;
}

export const CELLS = ["foyer", "hall", "corridor"] as const;
export type Cell = (typeof CELLS)[number];

export function mountImpossible(h: ImpossibleHost) {
  const { world, portals, scene } = h;
  const groups = new Map<Cell, Group>();
  const bodies: Body[] = [];
  const build = (cell: Cell): Build => {
    const group = new Group();
    group.name = `fold-${cell}`;
    scene.add(group);
    groups.set(cell, group);
    return { world, group, origin: h.origin, bodies };
  };
  const field = Object.assign(uniform(new Vector3(0, -9.81, 0), new Box3(h.origin.clone().add(new Vector3(-34, -3, -34)), h.origin.clone().add(new Vector3(34, 12, 34))), 0.5), { name: "fold" });
  world.fields.push(field);

  const foyer = buildFoyer(build("foyer"));
  const hall = buildHall(build("hall"));
  const corridor = buildCorridor(build("corridor"));
  const offCells = [...groups].map(([name, g]) => portals.cell(name, [g]));

  const door = buildLabDoor(world, h.door);
  scene.add(door.group);
  const avatar = buildAvatar();
  avatar.group.visible = false;
  scene.add(avatar.group);

  const opened = () => door.open > 0.06;
  portals.pair("lab-door", { at: h.door, cell: h.cell }, { at: foyer.lab, cell: "foyer" }, LAB_DOOR, { open: opened });
  portals.pair("booth", { at: foyer.booth.front, cell: "foyer" }, { at: hall.front, cell: "hall" }, BOOTH_DOOR);
  portals.pair("booth-back", { at: foyer.booth.back, cell: "foyer" }, { at: hall.back, cell: "hall" }, BOOTH_DOOR);
  portals.pair("peep", { at: foyer.booth.peep, cell: "foyer" }, { at: hall.peep, cell: "hall" }, PEEP, { travel: false });
  portals.pair("corridor", { at: foyer.corridor, cell: "foyer" }, { at: corridor.start, cell: "corridor" }, [1.1, 2.3]);
  portals.pair("corridor-end", { at: corridor.end, cell: "corridor" }, { at: hall.corridor, cell: "hall" }, [1.1, 2.3]);
  portals.add({ id: "skip", at: corridor.skip.from, to: corridor.skip.to, size: corridor.skip.size, from: "corridor", into: "corridor" });

  const jugs: { id: string; jug: Jug; off: () => void }[] = [];
  const placeJug = (id: string, cell: Cell, at: Vector3, fill: number) => {
    const jug = createJug(world, portals.loose(cell), { position: at, fill, name: id });
    const untrack = portals.track(jug.body, jug.object, cell);
    const unregister = h.interact.register({ id, label: "Water jug", object: jug.object, enabled: () => !jug.body.held, act: () => h.grab(jug.body, jug.object) });
    jugs.push({
      id,
      jug,
      off: () => {
        unregister();
        untrack();
        jug.dispose();
      },
    });
  };
  placeJug("fold-jug-middle", "corridor", corridor.plinth, 1);

  const unregisterDoor = h.interact.register({
    id: "fold-door",
    label: "Door",
    object: door.leaf,
    grip: { motion: { kind: "turn", axis: new Vector3(0, -1, 0), center: door.hingeAt }, move: (a) => door.swing(a) },
  });

  const offStep = world.onStep((dt) => door.step(dt));
  const offPass = portals.onPass((pass) => {
    avatar.group.visible = pass.level > 0;
  });

  const route: string[] = [];
  const offCross = portals.onCross((c) => {
    if (!c.player) return;
    route.push(c.portal.id);
    if (route.length > 16) route.shift();
  });
  const d = h.root.dataset;
  return {
    get cell() {
      return portals.current;
    },
    update() {
      avatar.follow(h.character, world.alpha);
      d.foldCell = portals.current;
      d.foldDoor = door.open.toFixed(2);
      d.foldPasses = String(portals.renderer.passes);
      d.foldDepth = String(portals.renderer.deepest);
      d.foldRoute = route.join(" ");
    },
    probe: {
      cell: () => portals.current,
      open: (a: number) => door.swing(a - door.open),
      jug: (id: string) => jugs.find((j) => j.id === id)?.jug.body.position.toArray() ?? null,
      jugCell: (id: string) => {
        const j = jugs.find((x) => x.id === id);
        return j ? portals.where(j.jug.body) : null;
      },
      origin: () => h.origin.toArray(),
      stand: (x: number, y: number, z: number, cell: string) => {
        h.grabber.release();
        h.character.teleport(h.origin.clone().add(new Vector3(x, y, z)), new Vector3(0, 1, 0));
        portals.follow(h.character, h.grabber, h.look, cell);
      },
      face: (x: number, y: number, z: number) => {
        const c = h.character;
        const dd = h.origin.clone().add(new Vector3(x, y, z)).sub(c.eye(1));
        const fwd = c.forward.clone().projectOnPlane(c.up).normalize();
        const right = fwd.clone().cross(c.up).normalize();
        const vertical = dd.dot(c.up);
        const flat = dd.clone().addScaledVector(c.up, -vertical);
        h.look.set(Math.atan2(-flat.dot(right), flat.dot(fwd)), Math.atan2(vertical, flat.length()));
      },
    },
    dispose() {
      offStep();
      offPass();
      offCross();
      unregisterDoor();
      for (const j of jugs.splice(0)) j.off();
      for (const off of offCells) off();
      door.dispose();
      for (const b of bodies.splice(0)) world.remove(b);
      const i = world.fields.indexOf(field);
      if (i >= 0) world.fields.splice(i, 1);
      for (const g of [...groups.values(), door.group, avatar.group]) {
        g.removeFromParent();
        disposeTree(g);
      }
      releaseKit();
    },
  };
}

export type Impossible = ReturnType<typeof mountImpossible>;
