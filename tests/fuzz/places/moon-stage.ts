import { Vector3, type Object3D } from "three";
import type { Target } from "../../../src/engine/interact";
import { grant, KEYS } from "../../../src/secrets/keys";
import { LEAF, ROOM } from "../../../src/worlds/moon/finds/stage";
import { LOFT } from "../../../src/worlds/moon/scene/loft";
import { forget } from "../kit/capture";
import { walker } from "../kit/nav";
import { awayFromMoonlet, moon, openMoon } from "./moon";

export type Finds = { open: boolean; rattles: number; leaf: number[]; star: number[]; tag: number[] };
export type Loft = { foot: number[] };
export const hook = () => (window as unknown as { __moon: { finds(): Finds; loft(): Loft; loose(kind: "jug", i: number): number[] | undefined } }).__moon;

export const fresh = (keys: "none" | "all-but-backstage") => {
  localStorage.clear();
  sessionStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  forget();
  if (keys === "all-but-backstage") grant(...KEYS.filter((k) => k !== "backstage"));
  const p = openMoon(1);
  const w = walker(moon, p, { hop: awayFromMoonlet(p), sprint: false });
  w.wait(0.3);
  const target = (id: string) => p.targets!().find((t) => t.id === id) as Target;
  return { p, w, target };
};

export type Stage = ReturnType<typeof fresh>;

export const v = (a: number[]) => new Vector3(a[0], a[1], a[2]);

export const toLoft = (s: Stage) => {
  const { p, w, target } = s;
  const foot = target("line-foot");
  const walked = w.walkTo(w.point(foot), 1.4, 40);
  const used = w.use(foot);
  const up = w.wait(20, () => p.status!().place === "loft" && p.status!().mode === "play");
  return { walked, used, up };
};

export const stageFrame = (s: Stage) => {
  const pivot = s.target("stage-door").object.parent as Object3D;
  const group = pivot.parent as Object3D;
  group.updateMatrixWorld(true);
  const edge = pivot.position.y + LEAF.face;
  return (x: number, sAlong: number, a: number) => new Vector3(x, edge - sAlong, -a).applyMatrix4(group.matrixWorld);
};

export const cardLocal = (s: Stage, p: Vector3) => {
  const pivot = s.target("stage-door").object.parent as Object3D;
  const group = pivot.parent as Object3D;
  group.updateMatrixWorld(true);
  const l = p.clone().applyMatrix4(group.matrixWorld.clone().invert());
  return [l.x, pivot.position.y + LEAF.face - l.y, -l.z].map((n) => n.toFixed(2)).join(" ");
};

export const inRoom = (s: Stage) => {
  const [x, along, a] = cardLocal(s, s.p.state()!.feet).split(" ").map(Number);
  return Math.abs(x) < ROOM.half && along < 0.2 && along > -LOFT.room && a < LOFT.deck + ROOM.height;
};

export const roofRoute = (s: Stage): [string, Vector3][] => {
  const at = stageFrame(s);
  const roof = LOFT.deck + ROOM.height + ROOM.wall;
  return [
    ["railing", at(-LOFT.half, 1.25, LOFT.deck + 1.25)],
    ["facade top", at(-1.15, 0.45, LOFT.deck + LOFT.wall + 0.1)],
    ["room roof", at(-0.5, -1, roof + 0.1)],
    ["roof back edge", at(-0.5, -LOFT.room - ROOM.wall + 0.2, roof + 0.1)],
  ];
};

export const climbToRoof = (s: Stage) => {
  const route: Record<string, [boolean, number]> = {};
  for (const [name, point] of roofRoute(s)) {
    if (name === "facade top") {
      s.w.face(point, false);
      s.w.wait(0.12, () => false, () => ["Space"]);
      s.w.wait(0.5, () => false, () => ["KeyW"]);
    }
    const ok = s.w.walkTo(point, name === "railing" ? 0.12 : 0.5, 20);
    route[name] = [ok, s.w.frame];
    if (!ok) return { ok: false, route };
  }
  return { ok: true, route };
};
