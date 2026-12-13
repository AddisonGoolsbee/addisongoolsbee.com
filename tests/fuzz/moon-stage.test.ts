import { describe, expect, it } from "vitest";
import { Vector3, type Object3D } from "three";
import type { Target } from "../../src/engine/interact";
import { pocket } from "../../src/pocket";
import { grant, KEYS } from "../../src/secrets/keys";
import { FIND } from "../../src/worlds/moon/finds/defs";
import { LEAF, ROOM } from "../../src/worlds/moon/finds/stage";
import { LOFT } from "../../src/worlds/moon/scene/loft";
import { DIP, surfaceRadius } from "../../src/worlds/moon/terrain";
import { forget } from "./kit/capture";
import { SEEDS } from "./kit/driver";
import { walker } from "./kit/nav";
import { awayFromMoonlet, moon, nearMoon, openMoon } from "./places/moon";

type Finds = { open: boolean; rattles: number; leaf: number[]; star: number[]; tag: number[] };
type Loft = { foot: number[] };
const hook = () => (window as unknown as { __moon: { finds(): Finds; loft(): Loft; loose(kind: "jug", i: number): number[] | undefined } }).__moon;

const fresh = (keys: "none" | "all-but-backstage") => {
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

const v = (a: number[]) => new Vector3(a[0], a[1], a[2]);

const toLoft = (s: ReturnType<typeof fresh>) => {
  const { p, w, target } = s;
  const foot = target("line-foot");
  const walked = w.walkTo(w.point(foot), 1.4, 40);
  const used = w.use(foot);
  const up = w.wait(20, () => p.status!().place === "loft" && p.status!().mode === "play");
  return { walked, used, up };
};

const stageFrame = (s: ReturnType<typeof fresh>) => {
  const pivot = s.target("stage-door").object.parent as Object3D;
  const group = pivot.parent as Object3D;
  group.updateMatrixWorld(true);
  const edge = pivot.position.y + LEAF.face;
  return (x: number, sAlong: number, a: number) => new Vector3(x, edge - sAlong, -a).applyMatrix4(group.matrixWorld);
};

const cardLocal = (s: ReturnType<typeof fresh>, p: Vector3) => {
  const pivot = s.target("stage-door").object.parent as Object3D;
  const group = pivot.parent as Object3D;
  const l = p.clone().applyMatrix4(group.matrixWorld.clone().invert());
  return [l.x, pivot.position.y + LEAF.face - l.y, -l.z].map((n) => n.toFixed(2)).join(" ");
};

const inRoom = (s: ReturnType<typeof fresh>) => {
  const [x, along, a] = cardLocal(s, s.p.state()!.feet).split(" ").map(Number);
  return Math.abs(x) < ROOM.half && along < 0.2 && along > -LOFT.room && a < LOFT.deck + ROOM.height;
};

const realTime = (ms: number) => new Promise((done) => setTimeout(done, ms));

describe("moon stage door and price tag from spawn", () => {
  it("the stage door rattles and stays shut without the Brass Key; with it the door opens, and only then can you take the Top Billing star", async () => {
    const s = fresh("all-but-backstage");
    const loft = toLoft(s);
    const door = s.target("stage-door");
    const star = s.target("top-billing");
    const reached = s.w.walkTo(v(hook().finds().leaf), 1.4, 30);
    const before = hook().finds().rattles;
    const knocked = s.w.use(door);
    s.w.wait(1.5);
    const locked = hook().finds();
    const throughShut = s.w.hover(star, 2);
    const sneaked = s.w.wait(3, () => inRoom(s), () => (s.w.face(v(hook().finds().star), false), ["KeyW"]));
    const sneak = { sneaked, open: hook().finds().open, at: cardLocal(s, s.p.state()!.feet), star: cardLocal(s, v(hook().finds().star)), leaf: cardLocal(s, v(hook().finds().leaf)) };
    pocket.give(FIND.key);
    const keyed = s.w.use(door);
    await realTime(1200);
    const opened = s.w.wait(4, () => hook().finds().open);
    const inside = s.w.wait(10, () => inRoom(s) && s.p.state()!.feet.distanceTo(v(hook().finds().star)) < 2, () => (s.w.face(v(hook().finds().star), false), ["KeyW"]));
    const took = s.w.use(star) && s.w.wait(1, () => pocket.has(FIND.star));
    const feet = s.p.state()!.feet;
    console.log("stage door", { ride: loft, reached, knocked, rattles: [before, locked.rattles], shut: !locked.open, throughShut, sneak, keyed, opened, inside, took, toStar: feet.distanceTo(v(hook().finds().star)).toFixed(2), toLeaf: feet.distanceTo(v(hook().finds().leaf)).toFixed(2), found: pocket.discovered().filter((x) => x.startsWith("moon-")), violation: s.w.violation, frames: s.w.frame });
    s.p.dispose();
    expect(s.w.violation).toBeNull();
    expect([loft.walked, loft.used, loft.up, reached, knocked]).toEqual([true, true, true, true, true]);
    expect([locked.rattles > before, locked.open, throughShut, sneaked]).toEqual([true, false, false, false]);
    expect([keyed, opened, inside, took, pocket.found(FIND.door)]).toEqual([true, true, true, true, true]);
  });

  it("climbing the crate stacks onto the room roof and the back of the howdy sign reaches the price tag", () => {
    const s = fresh("all-but-backstage");
    const loft = toLoft(s);
    const at = stageFrame(s);
    const x = -LOFT.half + 0.05 + ROOM.crate / 2;
    const c = ROOM.crate;
    const steps: [string, Vector3][] = [
      ["one crate", at(x, 0.72 + 2.5 * c, LOFT.deck + c + 0.1)],
      ["two crates", at(x, 0.72 + 1.5 * c, LOFT.deck + 2 * c + 0.1)],
      ["three crates", at(x, 0.72 + 0.5 * c, LOFT.deck + 3 * c + 0.1)],
      ["room roof", at(x, -1, LOFT.deck + ROOM.height + ROOM.wall + 0.1)],
      ["roof back edge", at(x, -LOFT.room - ROOM.wall + 0.2, LOFT.deck + ROOM.height + ROOM.wall + 0.1)],
    ];
    const route: Record<string, boolean> = {};
    for (const [name, point] of steps) {
      route[name] = s.w.walkTo(point, 0.6, 15);
      if (!route[name]) break;
    }
    const reached = route["roof back edge"] && s.w.walkTo(v(hook().finds().tag), 1.4, 60);
    const took = reached && s.w.use(s.target("price-tag")) && s.w.wait(1, () => pocket.has(FIND.tag));
    console.log("price tag", { ...loft, route, reached, took, feet: s.p.state()!.feet.toArray().map((n) => n.toFixed(2)), tag: hook().finds().tag.map((n) => n.toFixed(2)), violation: s.w.violation, frames: s.w.frame });
    s.p.dispose();
    expect(s.w.violation).toBeNull();
    expect([loft.up, reached, took]).toEqual([true, true, true]);
  });

});
