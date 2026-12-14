import { Box3, Group, Vector3, type Matrix4, type Object3D, type PerspectiveCamera, type Scene } from "three";
import { zone, type Body, type CharacterController, type Grabber, type World } from "../../engine/physics3d";
import type { Handoff } from "../../engine/handoff";
import type { Interact } from "../../engine/interact";
import type { Look } from "../../engine/look";
import { crossing, frame, resizeBody, type Portals } from "../../engine/portal";
import { createJug, type Jug } from "../../engine/props/jug";
import { disposeTree } from "../../engine/style";
import { hasKey } from "../../secrets/keys";
import { buildAvatar } from "./avatar";
import { buildBurrow, buildNiche } from "./burrow";
import { releaseKit, trim, type Build } from "./kit";
import { JUG_SCALE } from "../inside/layout";
import { buildLabDoor } from "./labDoor";
import { BOOTH_DOOR, DOOR_H, DOOR_W, LAB_DOOR, MIRROR, MIRROR_A, MIRROR_B, OVERLOOK_HOLES, PEEP, RING, SHELF, SQUARE_A, SQUARE_A_DOOR, SQUARE_B, SQUARE_B_DOOR } from "./layout";
import { buildMirror, reflection } from "./mirror";
import { buildOverlook } from "./overlook";
import { buildPlate } from "./plate";
import { buildSideways } from "./sideways";
import { buildCorridor, buildFoyer, buildHall } from "./rooms";
import { buildSquare } from "./square";
import { buildStairs } from "./stairs";
import { buildTorus } from "./torus";
import { buildWatched } from "./watched";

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
  depart(route: string, handoff: Handoff): void;
}

const CELLS = ["foyer", "hall", "corridor", "squareA", "squareB", "stairs", "overlook", "watched", "torus", "burrow", "sideways", "mirrorA", "mirrorB"] as const;
type Cell = (typeof CELLS)[number];

const DOOR: [number, number] = [DOOR_W, DOOR_H];
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const Y = new Vector3(0, 1, 0);
const TOUCH = 0.45;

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
  const reach = new Vector3(60, 3, 60);
  const field = zone.plane(new Vector3(0, -9.81, 0), new Box3(h.origin.clone().sub(reach), h.origin.clone().add(reach).setY(h.origin.y + 14)).expandByScalar(0.25), { priority: 2, name: "fold" });
  world.zones.push(field);

  const foyerBuild = build("foyer");
  const foyer = buildFoyer(foyerBuild);
  const plate = buildPlate(foyerBuild);
  const hallBuild = build("hall");
  const hall = buildHall(hallBuild);
  const niche = buildNiche(hallBuild);
  const corridor = buildCorridor(build("corridor"));
  const squareA = buildSquare(build("squareA"), SQUARE_A, SQUARE_A_DOOR, "paper");
  const squareB = buildSquare(build("squareB"), SQUARE_B, SQUARE_B_DOOR, "gold");
  const stairs = buildStairs(build("stairs"));
  const overlook = buildOverlook(build("overlook"));
  const watched = buildWatched(build("watched"));
  const torus = buildTorus(build("torus"));
  const burrow = buildBurrow(build("burrow"));
  const sideways = buildSideways(build("sideways"));
  world.zones.push(sideways.field);
  const mirrorA = buildMirror(build("mirrorA"), MIRROR_A, 1);
  const mirrorB = buildMirror(build("mirrorB"), MIRROR_B, -1);
  const out = mirrorB.out!;
  const offCells = [...groups].map(([name, g]) => portals.cell(name, [g]));

  const door = buildLabDoor(world, h.door);
  scene.add(door.group);
  const labBits: Build = { world, group: new Group(), origin: new Vector3(), bodies };
  labBits.group.name = "fold-lab-picture";
  scene.add(labBits.group);
  const shelf = frame(new Vector3(SHELF.x, SHELF.y, SHELF.z), Z.clone().negate(), Y);
  trim(labBits, shelf, SHELF.size, "gold", 0.1);
  const avatar = buildAvatar();
  avatar.group.visible = false;
  scene.add(avatar.group);
  const twins = [
    { seen: "mirrorB", group: buildAvatar().group, map: reflection(mirrorB.glass, mirrorA.glass), home: "mirrorA", near: mirrorB.glass.clone().invert() },
    { seen: "mirrorA", group: buildAvatar().group, map: reflection(mirrorA.glass, mirrorB.glass), home: "mirrorB", near: mirrorA.glass.clone().invert() },
  ] as const;
  for (const t of twins) {
    t.group.matrixAutoUpdate = false;
    groups.get(t.home)!.add(t.group);
  }

  const view = new Vector3();
  const facing = (dir: Vector3) => h.camera.getWorldDirection(view).dot(dir) > 0;

  portals.pair("lab-door", { at: h.door, cell: h.cell }, { at: foyer.lab, cell: "foyer" }, LAB_DOOR, { open: () => door.open > 0.06 });
  portals.pair("booth", { at: foyer.booth.front, cell: "foyer" }, { at: hall.front, cell: "hall" }, BOOTH_DOOR);
  portals.pair("booth-back", { at: foyer.booth.back, cell: "foyer" }, { at: hall.back, cell: "hall" }, BOOTH_DOOR);
  portals.pair("peep", { at: foyer.booth.peep, cell: "foyer" }, { at: hall.peep, cell: "hall" }, PEEP, { travel: false });
  portals.pair("corridor", { at: foyer.corridor, cell: "foyer" }, { at: corridor.start, cell: "corridor" }, DOOR);
  portals.pair("corridor-end", { at: corridor.end, cell: "corridor" }, { at: hall.corridor, cell: "hall" }, DOOR);
  portals.add({ id: "skip", at: corridor.skip.from, to: corridor.skip.to, size: corridor.skip.size, from: "corridor", into: "corridor" });
  portals.pair("square", { at: foyer.square, cell: "foyer" }, { at: squareA.door, cell: "squareA" }, DOOR);
  portals.pair("ring", { at: squareA.gate, cell: "squareA" }, { at: squareB.back, cell: "squareB" }, [RING.lane, RING.height]);
  portals.pair("onward", { at: squareB.door, cell: "squareB" }, { at: stairs.entry, cell: "stairs" }, DOOR);
  portals.add({ id: "loop", at: stairs.loop, to: stairs.head, size: stairs.size, from: "stairs", into: "stairs", open: () => facing(Z) });
  portals.pair("landing", { at: stairs.exit, cell: "stairs" }, { at: overlook.entry, cell: "overlook" }, DOOR);
  portals.add({ id: "window", at: overlook.window, to: overlook.above, size: OVERLOOK_HOLES.window.size, from: "overlook", into: "overlook", travel: false });
  portals.pair("picture", { at: overlook.picture, cell: "overlook" }, { at: shelf, cell: h.cell }, SHELF.size);
  portals.pair("watched", { at: foyer.watched, cell: "foyer" }, { at: watched.entry, cell: "watched" }, DOOR, { open: () => plate.lift > 0.04 });
  portals.pair("watched-out", { at: watched.exit, cell: "watched" }, { at: torus.entry, cell: "torus" }, DOOR);
  portals.pair("wrap-ns", { at: torus.n, cell: "torus" }, { at: torus.s, cell: "torus" }, DOOR);
  const [east] = portals.pair("wrap-ew", { at: torus.e, cell: "torus" }, { at: torus.w, cell: "torus" }, DOOR);
  const lost = () => !facing(X) && hasKey("lost");
  east.open = () => facing(X);
  portals.add({ id: "back-out", at: torus.e, to: foyer.square, size: DOOR, from: "torus", into: "foyer", open: () => !facing(X) && !hasKey("lost") });
  portals.pair("burrow", { at: hall.burrow, cell: "hall" }, { at: burrow.start, cell: "burrow" }, DOOR);
  portals.pair("mouse", { at: burrow.end, cell: "burrow" }, { at: hall.mouse, cell: "hall" }, DOOR);
  portals.pair("sideways", { at: foyer.sideways, cell: "foyer" }, { at: sideways.entry, cell: "sideways" }, DOOR);
  portals.pair("sideways-out", { at: sideways.exit, cell: "sideways" }, { at: mirrorA.west, cell: "mirrorA" }, DOOR);
  portals.pair("mirror", { at: mirrorA.glass, cell: "mirrorA" }, { at: mirrorB.glass, cell: "mirrorB" }, MIRROR.size);
  portals.add({ id: "mirror-back", at: mirrorB.west, to: sideways.exit, size: DOOR, from: "mirrorB", into: "sideways" });

  const jugs: { id: string; jug: Jug; untrack: () => void; unregister: () => void }[] = [];
  const placeJug = (id: string, cell: Cell, at: Vector3, scale = 1) => {
    const jug = createJug(world, portals.loose(cell), { position: at, fill: scale === 1 ? 1 : 0, name: id });
    if (scale !== 1) {
      resizeBody(jug.body, scale);
      jug.body.updateInertia();
      jug.object.scale.multiplyScalar(scale);
    }
    const untrack = portals.track(jug.body, jug.object, cell);
    const unregister = h.interact.register({ id, label: "Water jug", object: jug.object, enabled: () => !jug.body.held, act: () => h.grab(jug.body, jug.object) });
    jugs.push({ id, jug, untrack, unregister });
  };
  placeJug("fold-jug-middle", "corridor", corridor.plinth);
  placeJug("fold-jug-tiny", "hall", niche.jug, niche.scale);

  const unregisterDoor = h.interact.register({
    id: "fold-door",
    label: "Door",
    object: door.leaf,
    grip: { motion: { kind: "turn", axis: new Vector3(0, -1, 0), center: door.hingeAt }, move: (a) => door.swing(a) },
  });

  const loose = () => jugs.map((j) => j.jug.body);
  const offStep = world.onStep((dt) => {
    door.step(dt);
    plate.step(dt, jugs.filter((j) => j.jug.object.scale.x > 0.9).map((j) => j.jug.body));
    watched.step(dt, [h.character.feet, ...loose().map((b) => b.position)]);
    out.step(dt, hasKey("inside"));
  });
  let gone = false;
  const offEnd = world.onStepEnd(() => {
    for (const { jug } of jugs) {
      const k = jug.object.scale.x;
      if (k > 0.9 || jug.fill === 0) continue;
      jug.fill = 0;
      resizeBody(jug.body, k);
      jug.body.updateInertia();
    }
    const b = h.character.body;
    if (gone) return;
    if (portals.current === "mirrorB" && out.lift > DOOR_H - 0.2 && crossing(out.inverse, DOOR_W, DOOR_H, b.previous.position, b.position) >= 0) {
      gone = true;
      h.depart("/inside", { edge: "jug", offset: [0, -0.03 * JUG_SCALE, 0], yaw: 0, pitch: -1.2, velocity: [0, -3, -1.5] });
    }
    if (gone || portals.current !== "torus" || !lost()) return;
    if (crossing(east.inverse, east.width, east.height, b.previous.position, b.position) < 0) return;
    gone = true;
    h.depart("/lost", { edge: "claim-tag", offset: [0, 0, 0], yaw: 0, pitch: 0, velocity: [0, 0, 0], phase: "fall" });
  });
  const offPass = portals.onPass((pass) => {
    avatar.group.visible = pass.level > 0;
    if (pass.cell === "watched") watched.look(pass.camera, h.camera.projectionMatrix);
  });

  const route: string[] = [];
  const offCross = portals.onCross((c) => {
    if (!c.player) return;
    route.push(c.portal.id);
    if (route.length > 16) route.shift();
  });
  const d = h.root.dataset;
  const jugOf = (id: string) => jugs.find((j) => j.id === id) ?? null;
  return {
    get cell() {
      return portals.current;
    },
    update() {
      avatar.follow(h.character, world.alpha);
      avatar.group.updateMatrix();
      for (const t of twins) {
        t.group.visible = portals.current === t.seen && view.copy(avatar.group.position).applyMatrix4(t.near).z > TOUCH;
        if (t.group.visible) t.group.matrix.multiplyMatrices(t.map, avatar.group.matrix);
      }
      watched.reset();
      d.foldCell = portals.current;
      d.foldDoor = door.open.toFixed(2);
      d.foldPasses = String(portals.renderer.passes);
      d.foldDepth = String(portals.renderer.deepest);
      d.foldRoute = route.join(" ");
      d.foldLit = String(plate.lit);
      d.foldSlab = plate.lift.toFixed(2);
      d.foldLayout = watched.layout();
      d.foldSize = h.character.o.height.toFixed(3);
    },
    probe: {
      cell: () => portals.current,
      open: (a: number) => door.swing(a - door.open),
      jug: (id: string) => jugOf(id)?.jug.body.position.clone().sub(h.origin).toArray() ?? null,
      jugCell: (id: string) => {
        const j = jugOf(id);
        return j ? portals.where(j.jug.body) : null;
      },
      jugSize: (id: string) => jugOf(id)?.jug.object.scale.x ?? null,
      put: (id: string, x: number, y: number, z: number, cell: string, push: [number, number, number] = [0, 0, 0]) => {
        const j = jugOf(id)!;
        const b = j.jug.body;
        b.position.copy(h.origin).add(new Vector3(x, y, z));
        b.previous.position.copy(b.position);
        b.velocity.set(...push);
        b.angular.set(0, 0, 0);
        b.wake();
        j.untrack();
        j.untrack = portals.track(b, j.jug.object, cell);
      },
      origin: () => h.origin.toArray(),
      feet: () => h.character.feet.clone().sub(h.origin).toArray(),
      stand: (x: number, y: number, z: number, cell: string, up: [number, number, number] = [0, 1, 0]) => {
        h.grabber.release();
        h.character.teleport(h.origin.clone().add(new Vector3(x, y, z)), new Vector3(...up));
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
      layout: () => watched.layout(),
      up: () => h.character.up.toArray(),
      exit: () => out.lift,
    },
    dispose() {
      offStep();
      offEnd();
      offPass();
      offCross();
      unregisterDoor();
      for (const j of jugs.splice(0)) {
        j.unregister();
        j.untrack();
        j.jug.dispose();
      }
      for (const off of offCells) off();
      door.dispose();
      plate.dispose();
      out.dispose();
      for (const b of bodies.splice(0)) world.remove(b);
      for (const f of [field, sideways.field]) {
        const i = world.zones.indexOf(f);
        if (i >= 0) world.zones.splice(i, 1);
      }
      for (const g of [...groups.values(), door.group, avatar.group, labBits.group]) {
        g.removeFromParent();
        disposeTree(g);
      }
      releaseKit();
    },
  };
}
