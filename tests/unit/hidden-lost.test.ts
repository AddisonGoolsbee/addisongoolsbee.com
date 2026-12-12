import { beforeEach, describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { createPhysics } from "../../src/worlds/lost/physics";
import { END_Z, SPAWN } from "../../src/worlds/lost/layout";
import { DEN, GLASS, LEDGE, mountHidden } from "../../src/worlds/lost/hidden";
import { sim } from "./hidden-harness";

const lost = (feet: Vector3) => sim({ world: createPhysics().world, gravity: [], feet, mount: mountHidden });

beforeEach(() => localStorage.clear());

describe("past the end of the universe", () => {
  it("is a walk along glass nobody drew", () => {
    const s = lost(new Vector3(6, 0, END_Z + 3));
    s.run(0.3);
    const path = [new Vector3(6, 0, END_Z - 4.3), new Vector3(1.4, 0, END_Z - 4.3), LEDGE];
    for (const p of path) expect(s.walkTo(p, { seconds: 6 })).toBe(true);
    s.run(0.3);
    expect(s.feet().y).toBeGreaterThan(-0.05);
    expect(s.reached("lost-void")).toBe(true);
    s.act("hidden-find-lost-void");
  });

  it("drops you if you walk or run straight at it from the sign", () => {
    for (const run of [false, true]) {
      const s = lost(new Vector3(LEDGE.x, 0, END_Z + 2));
      s.run(0.3);
      s.walkTo(LEDGE, { seconds: 4, run });
      s.run(1);
      expect(s.feet().y).toBeLessThan(-1);
      expect(s.reached("lost-void")).toBe(false);
    }
    for (const run of [false, true]) {
      const s = lost(new Vector3(LEDGE.x, 0, END_Z + 1));
      s.run(0.3);
      s.walkTo(new Vector3(LEDGE.x, 0, END_Z + 0.35), { seconds: 2, run });
      s.hop(LEDGE, { seconds: 3, run });
      s.run(1);
      expect(s.feet().y).toBeLessThan(-1);
      expect(s.reached("lost-void")).toBe(false);
    }
  });

  it("catches a thrown jug, which is the only way to see it", () => {
    const s = lost(new Vector3(6, 0, END_Z + 0.8));
    const [x0, x1, z0, z1] = GLASS[1];
    s.world.add({ shape: { type: "sphere", radius: 0.15 }, position: new Vector3((x0 + x1) / 2, 1, (z0 + z1) / 2), mass: 1, name: "pebble" });
    s.run(2);
    expect(s.body("pebble").position.y).toBeGreaterThan(0);
  });
});

describe("inside the unclaimed crates", () => {
  it("lets you walk through the one crate that is only a picture", () => {
    const s = lost(new Vector3(SPAWN.x, 0, SPAWN.z));
    s.run(0.3);
    const door = (DEN.door + DEN.z1) / 2;
    expect(s.walkTo(new Vector3(DEN.x0 - 2, 0, door), { seconds: 6 })).toBe(true);
    expect(s.walkTo(new Vector3(DEN.x0 + 1.2, 0, door), { seconds: 4 })).toBe(true);
    s.run(0.3);
    expect(s.reached("lost-den")).toBe(true);
  });

  it("is solid everywhere else around the pile", () => {
    for (const [from, to] of [
      [new Vector3(DEN.x0 - 2, 0, DEN.z0 + 0.5), new Vector3(DEN.x0 + 1, 0, DEN.z0 + 0.5)],
      [new Vector3(10, 0, DEN.z0 - 3), new Vector3(10, 0, DEN.z0 + 1)],
    ]) {
      const s = lost(from);
      s.run(0.3);
      s.walkTo(to, { seconds: 4 });
      expect(s.reached("lost-den")).toBe(false);
    }
  });
});
