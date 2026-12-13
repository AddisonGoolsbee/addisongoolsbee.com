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

describe("moon moonlet and henge", () => {
  it("standing in the dip and jumping onto the moonlet tags it, rides it, and a click plants the flag on it", () => {
    const s = fresh("none");
    const dip = v(DIP).normalize().multiplyScalar(surfaceRadius(DIP));
    const there = s.w.walkTo(dip, 0.6, 20);
    let rode = false;
    for (let k = 0; k < (SEEDS ? 90 : 30) && !rode; k++) {
      s.p.key("Space", true);
      s.w.tick();
      s.w.tick();
      s.p.key("Space", false);
      rode = s.w.wait(1.5, () => s.p.status!().riding === "true");
      if (!rode && s.p.status!().grounded === "true" && s.w.flat(dip) > 1.5) s.w.walkTo(dip, 0.6, 5);
    }
    const tagged = pocket.found(FIND.orbit);
    let tries = 0;
    const hovers = new Set<string>();
    const planted = s.w.wait(4, () => {
      if (s.p.status!().flag === "moonlet") return true;
      if (s.p.status!().riding === "true" && tries++ % 10 === 0) {
        s.p.aim!(s.p.view!().yaw, 1.2);
        hovers.add(s.p.hovered!()?.id ?? "none");
        s.p.mouse!("down");
        s.w.tick(true);
        s.p.mouse!("up");
      }
      return false;
    });
    console.log("moonlet", { there, rode, tagged, planted, tries, hovers: [...hovers], flag: s.p.status!().flag, grounded: s.p.status!().grounded, found: pocket.discovered().filter((x) => x.startsWith("moon-")), violation: s.w.violation, frames: s.w.frame });
    s.p.dispose();
    expect(s.w.violation).toBeNull();
    expect([there, rode, tagged, planted, pocket.found(FIND.claim)]).toEqual([true, true, true, true, true]);
  });

  it("dropping a henge jug lights its stone, and every stone lit gives the Brass Key", () => {
    const s = fresh("none");
    const jugs = s.p.targets!().filter((t) => /^jug-\d+$/.test(t.id));
    const lit = () => Number(s.p.status!().lit);
    const want = SEEDS ? 7 : 1;
    for (const jug of jugs) {
      if (lit() >= want) break;
      const before = lit();
      nearMoon(s.p)(s.w.point(jug));
      if (!s.w.walkTo(s.w.point(jug), 1.4, 15) || !s.w.use(jug) || !s.w.wait(1, () => s.p.status!().held === "jug")) continue;
      s.p.key("KeyQ", true);
      s.w.tick();
      s.p.key("KeyQ", false);
      s.w.wait(2, () => lit() > before);
    }
    const key = want === 7 ? s.w.wait(3, () => pocket.has(FIND.key)) : null;
    const final = lit();
    console.log("henge", { lit: final, key, violation: s.w.violation, frames: s.w.frame });
    s.p.dispose();
    expect(s.w.violation).toBeNull();
    expect(final).toBeGreaterThanOrEqual(want);
    if (want === 7) expect(key).toBe(true);
  });
});
