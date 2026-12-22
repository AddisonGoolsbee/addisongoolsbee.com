// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { createPhysics, setGravity } from "../../src/worlds/desk/physics";
import { DESK, LAMP, MONITOR, MOUSE, MUG, PAD, SPAWN } from "../../src/worlds/desk/layout";
import { CORD_FOOT, CORD_TOP, DRAWER, MONITOR_TOP, NOTE, SHADE, mountHidden } from "../../src/worlds/desk/hidden";
import { sim, type Sim } from "./hidden-harness";

const desk = (feet: Vector3, g = 9.8) => {
  const p = createPhysics();
  setGravity(p, g);
  return sim({ world: p.world, gravity: [], feet, mount: mountHidden });
};

beforeEach(() => localStorage.clear());

describe("on top of the giant's monitor", () => {
  it("is reached by a low gravity jump chain up the back", () => {
    const s = desk(new Vector3(MONITOR.x, 0.8, MONITOR.z - 4), 1);
    s.run(0.5);
    s.hop(new Vector3(MONITOR.x, 14, MONITOR.z - 1.75), { seconds: 14 });
    expect(s.feet().y).toBeGreaterThan(13.9);
    s.hop(new Vector3(NOTE.x, NOTE.y, NOTE.z), { seconds: 14, delay: 3.5 });
    expect(s.feet().y).toBeGreaterThan(NOTE.y - 0.1);
    s.hop(new Vector3(NOTE.x, MONITOR_TOP, MONITOR.z), { seconds: 14, delay: 3.5 });
    s.run(0.5);
    expect(s.feet().y).toBeGreaterThan(MONITOR_TOP - 0.1);
    expect(s.reached("desk-monitor")).toBe(true);
  });

  it("is out of reach from the desk, the lamp and the front, even in low gravity", () => {
    for (const [from, g] of [
      [new Vector3(MONITOR.x, 0, MONITOR.z + 3), 1],
      [new Vector3(34, 16, -15), 1],
      [new Vector3(MONITOR.x, 0.8, MONITOR.z - 4), 9.8],
    ] as const) {
      const s = desk(from.clone(), g);
      s.run(0.5);
      s.hop(new Vector3(MONITOR.x, MONITOR_TOP, MONITOR.z), { seconds: 16, run: true });
      s.run(1);
      expect(s.reached("desk-monitor")).toBe(false);
      expect(s.feet().y).toBeLessThan(MONITOR_TOP - 1);
    }
  });

  it("only gets you onto the neck from behind in low gravity", () => {
    const s = desk(new Vector3(MONITOR.x, 0.8, MONITOR.z - 4), 9.8);
    s.run(0.5);
    s.hop(new Vector3(MONITOR.x, 14, MONITOR.z - 1.75), { seconds: 4 });
    expect(s.feet().y).toBeLessThan(2);
  });
});

describe("the drawer under the desk", () => {
  it("takes a drop off the front edge and climbs back out on the coins", () => {
    const s = desk(new Vector3(-9, 0, DESK.d / 2 - 1.5));
    s.run(0.5);
    s.walkTo(new Vector3(-9, 0, DESK.d / 2 + 1.2), { seconds: 3 });
    s.run(2);
    expect(s.feet().y).toBeLessThan(-4);
    s.walkTo(new Vector3(-6, DRAWER.floor, 16), { seconds: 6 });
    s.run(0.3);
    expect(s.reached("desk-drawer")).toBe(true);
    s.walkTo(new Vector3(DRAWER.x1 - 0.4, DRAWER.floor, DRAWER.front - 0.6), { seconds: 8 });
    s.walkTo(new Vector3(DRAWER.x1 - 0.4 - 11 * 0.55, DRAWER.floor, DRAWER.front - 0.6), { seconds: 10 });
    expect(s.feet().y).toBeGreaterThan(DRAWER.lip - 0.15);
    s.hop(new Vector3(-7, 0, DESK.d / 2 - 1), { seconds: 3 });
    s.run(0.3);
    expect(s.feet().y).toBeGreaterThan(-0.1);
  });

  it("is a fall to the floor anywhere else along the edge", () => {
    const s = desk(new Vector3(SPAWN.x, 0, DESK.d / 2 - 1.5));
    s.run(0.5);
    s.walkTo(new Vector3(SPAWN.x, 0, DESK.d / 2 + 2), { seconds: 3 });
    s.run(2);
    expect(s.feet().y).toBeLessThan(-7);
    expect(s.reached("desk-drawer")).toBe(false);
  });
});

describe("on top of the lamp shade", () => {
  const cap = new Vector3(SHADE.x, SHADE.y, SHADE.z);

  it("is a walk up the lamp cord at full gravity", () => {
    const s = desk(new Vector3(CORD_FOOT.x + 2.5, 0, CORD_FOOT.z - 0.3));
    s.run(0.5);
    expect(s.walkTo(CORD_FOOT.clone().setZ(CORD_FOOT.z - 0.3), { seconds: 4, within: 0.1 })).toBe(true);
    let low = 99;
    expect(
      s.until(14, () => s.distance(CORD_TOP) < 0.3, () => {
        s.face(CORD_TOP);
        low = Math.min(low, s.feet().y - (CORD_FOOT.z - s.feet().z) * Math.tan((35 * Math.PI) / 180));
        return { z: 1 };
      }),
    ).toBe(true);
    expect(low).toBeGreaterThan(-0.3);
    s.walkTo(cap, { seconds: 3 });
    s.run(0.5);
    expect(s.feet().y).toBeGreaterThan(SHADE.y);
    expect(s.reached("desk-cord")).toBe(true);
  });

  it("is out of jumping reach from the desk, the lamp, the mouse and the mug, even at the lowest gravity", () => {
    const rim = new Vector3(MUG.x + MUG.r - MUG.wall / 2, MUG.h, MUG.z);
    for (const [from, g] of [
      [new Vector3(SHADE.x, 0, SHADE.z + 3), 1],
      [new Vector3(SHADE.x, 0, SHADE.z + 3), 9.8],
      [new Vector3(LAMP.x - 1.2, 1.2, LAMP.z + 1.2), 1],
      [new Vector3(PAD.x, PAD.h + MOUSE.h, PAD.z), 1],
      [rim, 1],
    ] as const) {
      const s = desk(from.clone(), g);
      s.run(0.5);
      s.hop(cap, { seconds: 16, run: true });
      s.run(1);
      expect([from.toArray(), g, s.reached("desk-cord")]).toEqual([from.toArray(), g, false]);
    }
  });

  it("cannot be reached at the lowest gravity by dropping or jumping onto the cord by the door", () => {
    const top = SHADE.y + SHADE.thick / 2;
    const door = (dz: number) => new Vector3(SHADE.x, top, SHADE.z + SHADE.r + dz);
    const tries: [Vector3, (s: Sim) => void][] = [];
    for (const dz of [0.25, 0.55, 0.85, 1.15])
      for (const dx of [0, 0.6]) tries.push([new Vector3(SHADE.x + dx, top + 6, SHADE.z + SHADE.r + dz), (s) => s.run(8)]);
    for (const from of [new Vector3(LAMP.x, 16, LAMP.z), new Vector3(MONITOR.x + MONITOR.w / 2 - 0.5, MONITOR_TOP, MONITOR.z)])
      for (const dz of [0.5, 2])
        for (const delay of [0, 3]) tries.push([from, (s) => s.hop(door(dz), { seconds: 25, run: true, delay })]);
    for (const [from, go] of tries) {
      localStorage.clear();
      const s = desk(from.clone(), 1);
      s.run(0.5);
      go(s);
      s.walkTo(door(0.3), { seconds: 4 });
      s.walkTo(cap, { seconds: 4 });
      s.run(0.5);
      expect([from.toArray(), s.reached("desk-cord")]).toEqual([from.toArray(), false]);
    }
  });
});
