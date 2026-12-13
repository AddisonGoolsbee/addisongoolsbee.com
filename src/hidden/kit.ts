import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Quaternion, Vector3, type BufferGeometry, type Material, type Object3D } from "three";
import { box, type Body, type CharacterController, type Grabber, type Shape, type World } from "../engine/physics3d";
import type { Interact } from "../engine/interact";
import { disposeTree, faceted, toon, withOutline } from "../engine/style";
import { createJug, type Jug, type JugOptions } from "../engine/props/jug";
import { pocket } from "../pocket";
import { buildModel } from "../pocket/ui/models";
import { SPOT, SPOTS } from "./catalog";
import { EVERYWHERE, findFor } from "./finds";
import { isReached, markReached, reachedIds } from "./reached";

export interface Host {
  scene: Object3D;
  world: World;
  character: CharacterController;
  interact: Interact;
  grabber: Grabber;
}

export interface Zone {
  center: Vector3;
  size: Vector3;
}

export interface SolidOptions {
  q?: Quaternion;
  outline?: boolean;
  collide?: boolean;
  visible?: boolean;
  friction?: number;
  material?: Material;
  geometry?: BufferGeometry;
  shape?: Shape;
  name?: string;
}

const Y = new Vector3(0, 1, 0);

const inside = (p: Vector3, z: Zone) => Math.abs(p.x - z.center.x) <= z.size.x / 2 && Math.abs(p.y - z.center.y) <= z.size.y / 2 && Math.abs(p.z - z.center.z) <= z.size.z / 2;

export const within = inside;

export function createKit(host: Host) {
  const { world, character, interact, grabber } = host;
  const group = new Group();
  group.name = "hidden";
  host.scene.add(group);
  const bodies: Body[] = [];
  const offs: (() => void)[] = [];
  const jugs: Jug[] = [];
  let alive = true;

  const mesh = (geometry: BufferGeometry, material: Material, outline = true) => {
    const m = new Mesh(geometry, material);
    return outline ? withOutline(m) : m;
  };

  const solid = (size: [number, number, number], at: Vector3, tint: string, o: SolidOptions = {}) => {
    const q = o.q ?? new Quaternion();
    const visible = o.visible ?? true;
    const m = mesh(o.geometry ?? faceted(new BoxGeometry(...size)), o.material ?? toon(tint), visible && (o.outline ?? true));
    m.position.copy(at);
    m.quaternion.copy(q);
    m.visible = visible;
    group.add(m);
    const body = o.collide === false ? null : world.add({ shape: o.shape ?? box(...size), kind: "static", position: at, quaternion: q, friction: o.friction ?? 0.8, name: o.name });
    if (body) bodies.push(body);
    return { mesh: m, body };
  };

  const moving = (size: [number, number, number], at: Vector3, tint: string, o: SolidOptions = {}) => {
    const q = o.q ?? new Quaternion();
    const m = mesh(o.geometry ?? faceted(new BoxGeometry(...size)), o.material ?? toon(tint), o.outline ?? true);
    group.add(m);
    const body = world.add({ shape: o.shape ?? box(...size), kind: "kinematic", position: at, quaternion: q, friction: o.friction ?? 0.9, name: o.name });
    bodies.push(body);
    world.bind(body, m);
    world.keepAwake(body);
    m.position.copy(at);
    m.quaternion.copy(q);
    return { mesh: m, body };
  };

  const loose = (shape: Shape, object: Object3D, at: Vector3, o: { mass: number; label: string; name: string; q?: Quaternion; friction?: number; grab?: boolean }) => {
    group.add(object);
    const body = world.add({ shape, position: at, quaternion: o.q, mass: o.mass, friction: o.friction ?? 0.7, name: o.name });
    bodies.push(body);
    world.bind(body, object);
    object.position.copy(at);
    if (o.grab ?? true) grabbable(body, object, o.label, o.name);
    return body;
  };

  const eye = new Vector3();
  const grabbable = (body: Body, object: Object3D, label: string, id: string) => {
    offs.push(
      interact.register({
        id: `hidden-${id}`,
        label,
        object,
        enabled: () => !body.held,
        act: () => void grabber.grab(body, body.position.clone(), character.eye(1, eye)),
      }),
    );
  };

  const jug = (name: string, o: Omit<JugOptions, "name">) => {
    const j = createJug(world, group, { ...o, name: `hidden-${name}` });
    jugs.push(j);
    grabbable(j.body, j.object, "Water jug", name);
    return j;
  };

  const step = (fn: (h: number) => void) => {
    offs.push(world.onStep(fn));
  };

  const spot = (id: string, zone: Zone, findAt: Vector3, o: { stand?: boolean; up?: Vector3 } = {}) => {
    const def = SPOT[id];
    const find = findFor(id);
    const model = buildModel(find.model);
    const up = (o.up ?? Y).clone().normalize();
    const base = new Quaternion().setFromUnitVectors(Y, up);
    const spin = new Quaternion();
    model.root.position.copy(findAt);
    model.root.scale.setScalar(0.9);
    group.add(model.root);
    const proxy = new Mesh(new BoxGeometry(0.5, 0.5, 0.5), new MeshBasicMaterial({ visible: false }));
    model.root.add(proxy);
    let t = 0;
    let seen = isReached(id);
    offs.push(
      interact.register({
        id: `hidden-find-${id}`,
        label: find.name,
        object: model.root,
        enabled: () => !pocket.has(find.id) && inside(character.feet, zone),
        act: () => void pocket.give(find.id),
      }),
    );
    const feet = new Vector3();
    step((h) => {
      t += h;
      model.root.visible = !pocket.has(find.id);
      model.root.quaternion.copy(base).multiply(spin.setFromAxisAngle(Y, t * 0.8));
      model.root.position.copy(findAt).addScaledVector(up, Math.sin(t * 1.7) * 0.04);
      if (seen) return;
      feet.copy(character.feet);
      if (inside(feet, zone) && (!(o.stand ?? true) || character.grounded)) {
        seen = true;
        markReached(id);
        if (reachedIds().length >= SPOTS.length) pocket.unlock(EVERYWHERE);
      }
    });
    if (import.meta.env.DEV) {
      const hook = (window as unknown as { __hidden?: { zones: Map<string, unknown> } }).__hidden;
      hook?.zones.set(id, { center: zone.center.toArray(), size: zone.size.toArray(), find: findAt.toArray(), world: def.world });
      offs.push(() => hook?.zones.delete(id));
    }
  };

  const dispose = () => {
    if (!alive) return;
    alive = false;
    offs.splice(0).forEach((off) => off());
    jugs.splice(0).forEach((j) => j.dispose());
    for (const b of bodies.splice(0)) world.remove(b);
    group.removeFromParent();
    disposeTree(group);
  };
  offs.push(world.onClear(dispose));

  return { group, world, character, interact, grabber, solid, moving, loose, jug, step, spot, mesh, dispose, get alive() {
    return alive;
  } };
}

export type Kit = ReturnType<typeof createKit>;

export function mountSpots(host: Host, ...builders: ((k: Kit) => void)[]) {
  const kit = createKit(host);
  for (const b of builders) b(kit);
  return kit.dispose;
}
