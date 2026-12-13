import { Box3, Group, Quaternion, Vector3, type Matrix4 } from "three";
import { createSynth } from "../../engine/rig/synth";
import { createJug, type Jug } from "../../engine/props/jug";
import { uniform } from "../../engine/physics3d";
import { disposeTree } from "../../engine/style";
import type { Ctx, Host, Room } from "./context";
import { buildAtrium } from "./atrium";
import { buildCorridor } from "./corridor";
import { buildHall } from "./hall";
import { bakedLight, Kit, Space } from "./kit";
import { buildDrift } from "./drift";
import { ATRIUM, DRIFT, GALLERY_LAMPS, GRAVITY, LAMPS, LEVEL, LOCK, MIRROR, SHELL, SILL, UPPER, WHITE, WING_LAMPS } from "./layout";
import { buildLock } from "./lock";
import { buildLoft } from "./loft";
import { buildMirror, MIRROR_LAMPS } from "./mirror";
import { buildPorthole } from "./porthole";
import { buildShell, inside } from "./shell";
import { buildShop } from "./shop";
import { buildWhite } from "./white";

export type { Host } from "./context";

export interface IllusionsOptions {
  host: Host;
  root: HTMLElement;
  frame: Matrix4;
  reduced: boolean;
  own(fn: () => void): void;
}

declare global {
  interface Window {
    __illusions?: Record<string, (...a: never[]) => unknown>;
  }
}

const AREAS: [string, (p: Vector3) => boolean][] = [
  ["loft", (p) => p.y > LEVEL.l3 - 0.3],
  ["attic", (p) => p.y > 9.6 && p.x < -1.5],
  ["ledge", (p) => p.y > 9.6],
  ["ames", (p) => p.x < -1.6 && p.y > 5.5],
  ["balcony", (p) => p.y > LEVEL.balcony - 0.2 && p.x < 2.4],
  ["sill", (p) => p.y > UPPER.y - 0.2 && p.x < SILL.x1 && p.z < ATRIUM.z1],
  ["white", (p) => p.y > UPPER.y - 0.2 && p.z < UPPER.z1 + 0.05 && p.x < WHITE.x1 + 0.05],
  ["porthole", (p) => p.y > UPPER.y - 0.2 && p.z < DRIFT.wall],
  ["drift", (p) => p.y > UPPER.y - 0.2 && p.z < UPPER.z1 + 0.05],
  ["shop", (p) => p.y > LEVEL.shop - 0.2],
  ["atrium", (p) => p.x < ATRIUM.x1 && p.z < ATRIUM.z1],
  ["hall", (p) => p.y > LEVEL.l1 - 1],
  ["corridor", (p) => p.x < 0.2 && p.z < -4.8],
  ["mirror", (p) => p.x < LOCK.x0 && p.z > MIRROR.z0 && p.z < -6.5],
  ["twin", (p) => p.x < LOCK.x0 && p.z < MIRROR.z0],
  ["lock", (p) => p.z < LOCK.z1 + 0.1],
  ["mask", (p) => p.z < -6.5],
  ["cellar", () => true],
];

export function* buildIllusions(o: IllusionsOptions) {
  const { host } = o;
  const space = new Space(o.frame);
  const root = new Group();
  root.matrixAutoUpdate = false;
  root.matrix.copy(o.frame);
  const outer = new Group();
  const inner = new Group();
  root.add(outer, inner);
  host.scene.add(root);
  const synth = createSynth(host.audio, 0.4);
  const cleanups: (() => void)[] = [];
  const jugs: Jug[] = [];
  const kit = new Kit(space, host.world, bakedLight(LAMPS));
  const shellKit = new Kit(space, host.world);
  const mirrorKit = new Kit(space, host.world, bakedLight(MIRROR_LAMPS));
  const wingKit = new Kit(space, host.world, bakedLight(WING_LAMPS));
  const galleryKit = new Kit(space, host.world, bakedLight(GALLERY_LAMPS));
  const kits = [kit, shellKit, mirrorKit, wingKit, galleryKit];
  let probe: Record<string, (...a: never[]) => unknown> = {};
  o.own(() => {
    if (import.meta.env.DEV && window.__illusions === probe) delete window.__illusions;
    for (const fn of cleanups.splice(0).reverse()) fn();
    for (const j of jugs) j.dispose();
    for (const k of kits) k.dispose();
    synth.dispose();
    root.removeFromParent();
    disposeTree(root);
  });

  const box = new Box3();
  for (const x of [SHELL.x0, SHELL.x1]) for (const y of [SHELL.bottom, SHELL.top]) for (const z of [SHELL.z0, SHELL.z1]) box.expandByPoint(space.point(new Vector3(x, y, z)));
  const centre = box.getCenter(new Vector3());
  const extra = new Vector3(0, -GRAVITY, 0).applyQuaternion(space.q).sub(host.world.gravityAt(centre));
  const field = uniform(extra, box, 0.3);
  host.world.fields.push(field);
  cleanups.push(() => host.world.fields.splice(host.world.fields.indexOf(field), 1));

  const ctx: Ctx = {
    host,
    space,
    kit,
    group: inner,
    synth,
    reduced: o.reduced,
    own: (...fn) => cleanups.push(...fn),
    jugs,
    jug(name, at, fill, j = {}) {
      const jug = createJug(host.world, host.scene, { position: space.point(at), quaternion: space.turn(j.q ?? new Quaternion()), fill, capped: j.capped ?? false, name, tint: j.tint });
      jugs.push(jug);
      cleanups.push(host.interact.register({ id: name, label: "Water jug", object: jug.object, enabled: () => !jug.body.held, act: () => void host.grabber.grab(jug.body, jug.body.position.clone(), host.camera.position.clone()) }));
      return jug;
    },
  };

  yield* buildShell(shellKit);
  const wing = { ...ctx, kit: wingKit };
  const gallery = { ...ctx, kit: galleryKit };
  const rooms: Room[] = [];
  for (const build of [buildLoft(ctx), buildShop(ctx), buildHall(ctx), buildMirror({ ...ctx, kit: mirrorKit }), buildCorridor(wing), buildAtrium(wing), buildLock(wing), buildDrift(gallery), buildPorthole(gallery), buildWhite(gallery)]) rooms.push(yield* build);
  yield* shellKit.build(outer);
  for (const k of [kit, mirrorKit, wingKit, galleryKit]) yield* k.build(inner);
  root.updateMatrixWorld(true);

  const eye = new Vector3();
  const gaze = new Vector3();
  const feet = new Vector3();
  const sense = { eye, gaze, feet, dt: 0 };
  let area = "";
  let shown = true;

  const show = (on: boolean) => {
    if (on === shown) return;
    shown = on;
    inner.visible = on;
    for (const j of jugs) j.object.visible = on;
  };

  probe = {
    area: () => area,
    toWorld: (x: number, y: number, z: number) => space.point(new Vector3(x, y, z)).toArray(),
    jug: (name: string) => {
      const j = jugs.find((x) => x.body.name === name)!;
      const b = new Box3().setFromObject(j.object);
      return { at: j.body.position.toArray(), min: b.min.toArray(), max: b.max.toArray(), fill: j.fill };
    },
    putJug: (name: string, x: number, y: number, z: number, tilt = 0) =>
      jugs.find((j) => j.body.name === name)!.body.teleport(new Vector3(x, y, z), tilt ? space.turn(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), tilt)) : undefined),
    abandon: (steps: number) => {
      const world = host.world as unknown as { bodies: unknown[]; fields: unknown[]; stepListeners: Set<unknown>; stepEndListeners: Set<unknown> };
      const count = () => ({ bodies: world.bodies.length, fields: world.fields.length, steps: world.stepListeners.size + world.stepEndListeners.size, scene: host.scene.children.length });
      const before = count();
      const owned: (() => void)[] = [];
      const build = buildIllusions({ ...o, own: (fn) => owned.push(fn) });
      for (let i = 0; i < steps; i++) build.next();
      const during = count();
      for (const fn of owned.reverse()) fn();
      return { before, during, after: count() };
    },
  };
  for (const r of rooms) Object.assign(probe, r.probe);
  if (import.meta.env.DEV) window.__illusions = probe;

  return {
    probe,
    area: () => area,
    frame(dt: number) {
      space.local(host.camera.position, eye);
      space.localDir(host.camera.getWorldDirection(gaze), gaze);
      space.local(host.character.feet, feet);
      sense.dt = dt;
      const near = inside(eye, 7);
      show(near);
      area = inside(feet, 0) ? AREAS.find(([, test]) => test(feet))![0] : "";
      const d = o.root.dataset;
      d.ilArea = area;
      if (!near) return;
      for (const r of rooms) {
        r.frame?.(sense);
        const s = r.status?.();
        if (s) for (const k in s) d[`il${k[0].toUpperCase()}${k.slice(1)}`] = String(s[k]);
      }
    },
    setMuted: (m: boolean) => synth.setMuted(m),
  };
}

export function mountIllusions(o: IllusionsOptions) {
  const build = buildIllusions(o);
  for (;;) {
    const step = build.next();
    if (step.done) return step.value;
  }
}

export type Illusions = ReturnType<typeof mountIllusions>;
