// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { createPhysics } from "../../src/worlds/lost/physics";
import { END_Z, FLOOR, SPAWN } from "../../src/worlds/lost/layout";
import { DEN, DRUM, GLASS, ISLAND, LEDGE, RACK, SLIDE, mountHidden } from "../../src/worlds/lost/hidden";
import { sim } from "./hidden-harness";

const lost = (feet: Vector3) => sim({ world: createPhysics().world, gravity: [], feet, mount: mountHidden });

beforeEach(() => localStorage.clear());

describe("past the end of the universe", () => {
  it("is a walk along glass nobody drew", () => {
    const s = lost(new Vector3(6, 0, END_Z + 3));
    s.run(0.3);
    const path = [new Vector3(6, 0, END_Z - 4.3), new Vector3(LEDGE.x, 0, END_Z - 4.3), LEDGE];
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

describe("the luggage off the left side", () => {
  const island = new Vector3((ISLAND.x0 + ISLAND.x1) / 2, ISLAND.top, ISLAND.z);

  it("is where the covered slide throws you, walking or running in", () => {
    for (const run of [false, true]) {
      const s = lost(new Vector3(FLOOR.x0 + 4, 0, SLIDE.z));
      s.run(0.3);
      s.until(6, () => s.reached("lost-island"), () => {
        s.face(new Vector3(-60, 0, SLIDE.z));
        return { z: s.feet().x > -20 ? 1 : 0, run };
      });
      s.run(1);
      expect(s.reached("lost-island")).toBe(true);
      expect(s.feet().y).toBeGreaterThan(ISLAND.top - 0.1);
    }
  });

  it("is far past any running jump from the floor", () => {
    for (const dz of [-2.4, 2.4, -6]) {
      const s = lost(new Vector3(FLOOR.x0 + 6, 0, SLIDE.z + dz));
      s.run(0.3);
      const target = island.clone().setZ(SLIDE.z + dz);
      s.until(3, () => s.feet().x < FLOOR.x0 + 0.35, () => {
        s.face(target);
        return { z: 1, run: true };
      });
      s.hop(target, { seconds: 3, run: true });
      s.run(1);
      expect(s.reached("lost-island")).toBe(false);
      expect(s.feet().y).toBeLessThan(ISLAND.top - 2);
    }
  });
});

describe("the parcel rack up the return pipe", () => {
  const drum = new Vector3(DRUM.x, DRUM.h, DRUM.z);
  const rack = new Vector3(RACK.x, RACK.y, RACK.z);
  const pump = (s: ReturnType<typeof lost>, bounces: number, timed: boolean) => {
    let top = 0;
    let falling = false;
    let landed = 0;
    const t0 = s.time;
    s.until(14, () => landed >= bounces, () => {
      const f = s.feet();
      top = Math.max(top, f.y);
      const vy = s.character.body.velocity.y;
      if (vy < -1) falling = true;
      const press = s.time - t0 < 0.05 || (timed && falling && f.y < DRUM.h + 0.9);
      if (vy > 1 && falling) {
        falling = false;
        landed++;
      }
      s.face(drum);
      return { jump: press, z: Math.min(1, s.distance(drum)) };
    });
    return top;
  };

  it("takes timed bounces on the drum to climb up to", () => {
    const s = lost(new Vector3(DRUM.x, 0, DRUM.z - 2.4));
    s.run(0.3);
    s.hop(drum, { seconds: 2 });
    expect(pump(s, 4, true)).toBeLessThan(RACK.y);
    let falling = false;
    let high = false;
    const t0 = s.time;
    s.until(12, () => s.character.grounded && s.feet().y > RACK.y - 0.2, () => {
      const f = s.feet();
      const vy = s.character.body.velocity.y;
      if (vy < -1) falling = true;
      if (vy > 1) falling = false;
      if (vy > 0 && f.y > RACK.y + 0.2) high = true;
      const target = high ? rack : drum;
      s.face(target);
      return { jump: s.time - t0 < 0.05 || (falling && f.y < DRUM.h + 0.9), z: Math.min(1, s.distance(target)) };
    });
    s.walkTo(rack, { seconds: 2, within: 0.3 });
    s.run(0.5);
    expect(s.feet().y).toBeGreaterThan(RACK.y - 0.1);
    expect(s.reached("lost-rack")).toBe(true);
  });

  it("dies away if you do not time the bounces, and no jump from the floor gets close", () => {
    const s = lost(new Vector3(DRUM.x, 0, DRUM.z - 2.4));
    s.run(0.3);
    s.hop(drum, { seconds: 2 });
    expect(pump(s, 6, false)).toBeLessThan(DRUM.h + 2);
    for (const from of [new Vector3(RACK.x, 0, RACK.z - 2), new Vector3(RACK.x + 1.6, 0, RACK.z)]) {
      const f = lost(from);
      f.run(0.3);
      f.hop(rack, { seconds: 3, run: true });
      f.run(0.5);
      expect(f.reached("lost-rack")).toBe(false);
      expect(f.feet().y).toBeLessThan(2);
    }
  });
});
