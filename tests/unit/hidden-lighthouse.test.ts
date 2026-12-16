// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { World, zone } from "../../src/engine/physics3d";
import { DEG, TOWER, at, buildIsland } from "../../src/worlds/lighthouse/build";
import { BRACKET, BRACKETS, BUOY, CONE, SHELF, mountHidden } from "../../src/worlds/lighthouse/hidden";
import { sim } from "./hidden-harness";

const lighthouse = (feet: Vector3) => {
  const world = new World({ gravity: [zone.plane(new Vector3(0, -9.8, 0))] });
  buildIsland(world);
  return sim({ world, gravity: [], feet, mount: mountHidden });
};

const DECK = at(225 * DEG, TOWER.outer + 0.55, TOWER.floor);
const mid = (BRACKET.r0 + BRACKET.r1) / 2;

beforeEach(() => localStorage.clear());

describe("the finial on the lantern roof", () => {
  it("climbs the brass brackets from the gallery and hops onto the roof", () => {
    const s = lighthouse(DECK.clone());
    s.run(0.5);
    expect(s.feet().y).toBeGreaterThan(TOWER.floor - 0.1);
    s.walkTo(at(242 * DEG, mid, TOWER.floor), { seconds: 3 });
    for (const b of BRACKETS) {
      expect(s.hop(at(b.a, mid, b.y), { seconds: 3 })).toBe(true);
      expect(s.feet().y).toBeGreaterThan(b.y - 0.1);
    }
    s.hop(at(276 * DEG, 2.2, CONE.base + 0.5), { seconds: 3 });
    expect(s.feet().y).toBeGreaterThan(CONE.base);
    s.walkTo(new Vector3(0, CONE.apex, 0), { seconds: 4, within: 0.5 });
    s.run(0.5);
    expect(s.reached("lighthouse-finial")).toBe(true);
    s.act("hidden-find-lighthouse-finial");
  });

  it("cannot be jumped to from the gallery", () => {
    for (const run of [false, true]) {
      const s = lighthouse(DECK.clone());
      s.run(0.5);
      s.hop(new Vector3(0, CONE.apex, 0), { seconds: 3, run });
      s.run(1);
      expect(s.feet().y).toBeLessThan(CONE.base);
      expect(s.reached("lighthouse-finial")).toBe(false);
    }
  });

  it("needs the brackets: the top one is out of reach from the deck, and the roof from the bottom one", () => {
    const s = lighthouse(DECK.clone());
    s.run(0.5);
    s.walkTo(at(242 * DEG, mid, TOWER.floor), { seconds: 3 });
    s.hop(at(BRACKETS[2].a, mid, BRACKETS[2].y), { seconds: 3, run: true });
    s.run(0.5);
    expect(s.feet().y).toBeLessThan(BRACKETS[2].y - 0.2);
    const t = lighthouse(at(BRACKETS[0].a, mid, BRACKETS[0].y + 0.05));
    t.run(0.5);
    t.hop(at(276 * DEG, 2.2, CONE.base + 0.5), { seconds: 3, run: true });
    t.run(1);
    expect(t.feet().y).toBeLessThan(CONE.base);
    expect(t.reached("lighthouse-finial")).toBe(false);
  });
});

describe("the bird shelf on the tower", () => {
  const under = at(SHELF.a, SHELF.r1 + BUOY.radius + 0.05, 0);
  const shelf = at(SHELF.a, (SHELF.r0 + SHELF.r1) / 2, SHELF.top);

  it("is a jump from the buoy once it is shoved under", () => {
    const s = lighthouse(at(BUOY.a, BUOY.r + 1, 0));
    s.run(0.5);
    const buoy = s.body("lighthouse-buoy");
    const flat = (v: Vector3) => new Vector3(v.x, 0, v.z);
    s.until(30, () => flat(buoy.position).distanceTo(under) < 0.3, () => {
      const d = under.clone().sub(flat(buoy.position)).normalize();
      const behind = flat(buoy.position).addScaledVector(d, -(BUOY.radius + 0.5));
      const toward = flat(buoy.position).sub(flat(s.feet())).normalize();
      const lined = toward.dot(d) > 0.97 && flat(s.feet()).distanceTo(behind) < 0.4;
      s.face(lined ? flat(buoy.position).addScaledVector(d, 2) : behind);
      return { z: lined ? 0.5 : Math.min(1, flat(s.feet()).distanceTo(behind) * 2) };
    });
    expect(Math.hypot(buoy.position.x - under.x, buoy.position.z - under.z)).toBeLessThan(0.35);
    s.walkTo(at(SHELF.a, Math.hypot(buoy.position.x, buoy.position.z) + 1, 0), { seconds: 3, within: 0.2 });
    s.hop(new Vector3(buoy.position.x, BUOY.h, buoy.position.z), { seconds: 3, within: 0.1 });
    expect(s.feet().y).toBeGreaterThan(BUOY.h - 0.1);
    s.hop(shelf, { seconds: 3 });
    s.run(0.5);
    expect(s.feet().y).toBeGreaterThan(SHELF.top - 0.1);
    expect(s.reached("lighthouse-shelf")).toBe(true);
  });

  it("is out of reach from the grass, walking or running", () => {
    for (const run of [false, true]) {
      const s = lighthouse(at(SHELF.a, SHELF.r1 + 2, 0));
      s.run(0.5);
      s.hop(shelf, { seconds: 3, run });
      s.run(0.5);
      expect(s.reached("lighthouse-shelf")).toBe(false);
      expect(s.feet().y).toBeLessThan(SHELF.top - 0.5);
    }
  });

  it("is too far to jump to from the buoy where it starts", () => {
    for (const run of [false, true]) {
      const s = lighthouse(at(BUOY.a, BUOY.r + 1, 0));
      s.run(0.5);
      const buoy = s.body("lighthouse-buoy").position.clone();
      s.hop(new Vector3(buoy.x, BUOY.h, buoy.z), { seconds: 3, within: 0.1 });
      expect(s.feet().y).toBeGreaterThan(BUOY.h - 0.1);
      s.walkTo(at(BUOY.a, BUOY.r + 0.3, BUOY.h), { seconds: 2, within: 0.1 });
      s.hop(shelf, { seconds: 3, run });
      s.run(0.5);
      expect(s.reached("lighthouse-shelf")).toBe(false);
    }
  });

  it("will not let you pick the buoy up; it only moves when shoved", () => {
    const s = lighthouse(at(BUOY.a, BUOY.r + 1, 0));
    s.run(0.5);
    expect([...s.targets.keys()].filter((id) => id.includes("buoy"))).toEqual([]);
    s.grab("lighthouse-buoy");
    s.run(1.5);
    expect(s.body("lighthouse-buoy").position.y).toBeLessThan(BUOY.h / 2 + 0.15);
  });
});
