import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { DRUM, DRUM_SPOTS, SHELF_STEP, SHELF_TOP, SLOSH, TRAIL, around, drumPoint, floorSpot, ground, handleTop, handleTrail, onHandle, railHit, sloshAt } from "../../src/worlds/galaxy/planets/ewer";
import { EWER } from "../../src/worlds/galaxy/layout";
import type { Spot } from "../../src/worlds/galaxy/kit/types";
import { leap, run, setup, stand, tick, waitFor, walk, wish } from "./galaxy-c-kit";

const axisR = (p: Vector3) => Math.hypot(p.y - DRUM_SPOTS.axis.y, p.z - DRUM_SPOTS.axis.z);
const onFloor = (p: Vector3) => Math.abs(axisR(p) - (DRUM.inner - DRUM.deck)) < 0.35;
const onAxle = (p: Vector3) => axisR(p) < DRUM.axle + 0.35;

describe("Ewer", () => {
  it("drowns the jug's low ground only where the sloshing sea covers it", () => {
    const s = setup();
    const sea = s.runtime.hazards.find((h) => h.planet === "ewer" && h.kind === "sea")!;
    const valley = [around(95, 75), around(60, 200), around(120, 310)].map((d) => ground(d).at);
    let wet = 0;
    let dry = 0;
    for (let i = 0; i < 240; i++) {
      run(s, 1 / 12);
      const { center, radius } = sloshAt(s.runtime.t, false);
      for (const p of valley) {
        const covered = p.distanceTo(center) < radius - SLOSH.sunk;
        expect(sea.hit(p)).toBe(covered);
        if (covered) wet++;
        else dry++;
      }
    }
    expect(wet).toBeGreaterThan(150);
    expect(dry).toBeGreaterThan(150);
  });

  it("keeps the rim, handle, spout, checkpoints and drum mouth safe through a whole slosh", () => {
    const s = setup();
    const spout = s.runtime.blooms.find((b) => b.id === "ewer-on")!.pad;
    const safe: [string, Spot][] = [
      ["arrival", s.runtime.spotOf("ewer")],
      ["tide landing", s.runtime.spotOf("ewer:tide")],
      ["handle", handleTop(1)],
      ["spout", spout],
      ["handle's low end", handleTop(4)],
      ...s.runtime.checkpoints.filter((c) => c.planet === "ewer").map((c, i): [string, Spot] => [`checkpoint ${i}`, c.spot]),
    ];
    for (const [name, spot] of safe) {
      stand(s, "ewer", spot);
      let died = false;
      for (let i = 0; i < SLOSH.period * 60 && !died; i++) {
        tick(s);
        died = s.runtime.dying;
      }
      expect(died, name).toBe(false);
      expect(s.runtime.current, name).toBe("ewer");
    }
  });

  it("floats the jug's water jugs up on the sea", () => {
    const s = setup();
    const jugs = s.runtime.jugs.filter((j) => j.home.distanceTo(EWER.center) < EWER.radius + 3).map((j) => j.jug.body);
    expect(jugs.length).toBe(2);
    const heights = jugs.map(() => [Infinity, -Infinity]);
    for (let i = 0; i < SLOSH.period * 2 * 60; i++) {
      tick(s);
      jugs.forEach((b, k) => {
        const r = b.position.distanceTo(EWER.center);
        heights[k][0] = Math.min(heights[k][0], r);
        heights[k][1] = Math.max(heights[k][1], r);
      });
    }
    for (const [lo, hi] of heights) {
      expect(hi - lo).toBeGreaterThan(0.25);
      expect(hi).toBeLessThan(EWER.radius + 4);
    }
  });

  it("beaches a water jug on the shelf at the handle's foot, dry at least 6 s a slosh, and lets it settle back after it floats", () => {
    const s = setup();
    const jug = s.runtime.jugs.map((j) => j.jug.body).find((b) => b.position.distanceTo(SHELF_TOP.at) < 1);
    expect(jug).toBeDefined();
    let dry = 0;
    let best = 0;
    let high = 0;
    let back = Infinity;
    for (let i = 0; i < SLOSH.period * 2 * 60; i++) {
      tick(s);
      const { center, radius } = sloshAt(s.runtime.t, false);
      dry = SHELF_TOP.at.distanceTo(center) > radius - SLOSH.sunk ? dry + 1 / 60 : 0;
      best = Math.max(best, dry);
      const off = jug!.position.distanceTo(SHELF_TOP.at);
      high = Math.max(high, off);
      if (i > SLOSH.period * 60) back = Math.min(back, off);
    }
    expect(best).toBeGreaterThan(6);
    expect(high).toBeGreaterThan(0.4);
    expect(back).toBeLessThan(0.4);
  });

  it("arrives on the lid facing toward the handle, and its lamps lead down to the low end through any part of the slosh without drowning", () => {
    const ts = Array.from({ length: TRAIL.pairs }, (_, k) => TRAIL.from + ((TRAIL.to - TRAIL.from) * k) / (TRAIL.pairs - 1));
    expect(handleTrail().length).toBe(TRAIL.pairs * 2);
    for (const delay of [0, 2.5, 5, 7.5]) {
      const s = setup();
      run(s, delay);
      stand(s, "ewer", s.runtime.spotOf("ewer"), 0.2);
      const toHandle = handleTop(1).at.clone().sub(s.character.feet).projectOnPlane(s.character.up).normalize();
      expect(s.character.heading().dot(toHandle), `facing within 40 deg of the handle at ${delay} s`).toBeGreaterThan(Math.cos((40 * Math.PI) / 180));
      for (const t of ts) expect(walk(s, onHandle(t).at, 0.8, 6), `lamp at ${t.toFixed(2)} after ${delay} s`).toBe(true);
      expect(s.runtime.dying).toBe(false);
      expect(s.character.feet.distanceTo(handleTop(4).at)).toBeLessThan(1.5);
    }
  });

  it("marks the open edge of the shelf, and a walker the sea catches there comes back on the handle facing it", () => {
    for (const m of SHELF_STEP) expect(m.at.distanceTo(SHELF_TOP.at)).toBeLessThan(1.6);
    const s = setup();
    stand(s, "ewer", onHandle(TRAIL.rest), 0.5);
    expect(s.runtime.checkpoint).toBe("ewer:c2");
    expect(waitFor(s, () => {
      const { center, radius } = sloshAt(s.runtime.t, false);
      return SHELF_TOP.at.distanceTo(center) < radius - SLOSH.sunk - 0.5;
    }, SLOSH.period)).toBe(true);
    s.runtime.land(SHELF_TOP);
    expect(waitFor(s, () => s.runtime.dying, 1)).toBe(true);
    expect(waitFor(s, () => !s.runtime.dying, 2)).toBe(true);
    expect(s.character.feet.distanceTo(onHandle(TRAIL.rest).at)).toBeLessThan(0.5);
    const toShelf = SHELF_TOP.at.clone().sub(s.character.feet).projectOnPlane(s.character.up).normalize();
    expect(s.character.heading().dot(toShelf)).toBeGreaterThan(0.95);
  });

  it("walks off the jug's foot onto the drum and over its lip into the turning floor", () => {
    const s = setup();
    stand(s, "ewer", ground(around(150, 20)));
    const top = DRUM_SPOTS.rim.at;
    for (let i = 0; i < 60 * 6 && s.character.feet.distanceTo(top) > 1; i++) tick(s, wish(s, top));
    expect(s.character.feet.distanceTo(top)).toBeLessThan(1.2);
    const ring = drumPoint(DRUM.back + DRUM.length + 0.3, 0, 3);
    const inside = () => s.character.grounded && onFloor(s.character.feet) && s.world.zoneAt(s.character.body.position)?.name === "ewer-spin";
    for (let i = 0; i < 60 * 8 && !inside(); i++) tick(s, wish(s, ring));
    expect(inside()).toBe(true);
    run(s, 1);
    expect(s.lit.has("ewer")).toBe(false);
    expect(s.runtime.dying).toBe(false);
  });

  it("carries you on the turning floor into a thorn rail unless you hop it", () => {
    const s = setup();
    const ahead = DRUM_SPOTS.rails[0] - 0.9;
    stand(s, "ewer", floorSpot(DRUM.back + 3, ahead), 0.1);
    expect(waitFor(s, () => s.runtime.dying, 6)).toBe(true);
    expect(s.runtime.deathReason).toMatch(/^ewer:thistle/);
    const t = setup();
    stand(t, "ewer", floorSpot(DRUM.back + 3, ahead), 0.1);
    let hops = 0;
    for (let i = 0; i < 60 * 10 && !t.runtime.dying; i++) {
      const p = t.character.feet;
      const d = p.clone().sub(DRUM_SPOTS.axis);
      const a = Math.atan2(d.z, d.y);
      const near = DRUM_SPOTS.rails.some((r) => {
        const gap = Math.atan2(Math.sin(r - a), Math.cos(r - a));
        return gap > 0 && gap * axisR(p) < 0.9;
      });
      if (near && t.character.grounded) {
        hops++;
        for (let k = 0; k < 24; k++) tick(t, { jump: true });
      } else tick(t);
    }
    expect(t.runtime.dying).toBe(false);
    expect(hops).toBeGreaterThan(0);
  });

  it("floats a plain jump high but short of the axle, while a standing high jump is caught by it", () => {
    const s = setup();
    const between = floorSpot(DRUM.back + 3, DRUM_SPOTS.rails[0] - 1.2);
    const inward = between.at.clone().add(new Vector3(-5, 0, 0));
    stand(s, "ewer", between, 0.2);
    leap(s, inward, { steer: false, hold: 0.5, seconds: 4 });
    expect(onFloor(s.character.feet)).toBe(true);
    stand(s, "ewer", between, 0.2);
    leap(s, inward, { high: true, steer: false, seconds: 4 });
    expect(onAxle(s.character.feet), `${axisR(s.character.feet)}`).toBe(true);
  });

  it("walks the axle out to its tip and lights the lamp, then a hop drops you to the floor", () => {
    const s = setup();
    stand(s, "ewer", { at: drumPoint(DRUM.back + 2, Math.PI, DRUM.axle), up: new Vector3(0, -1, 0) });
    for (let i = 0; i < 60 * 6 && !s.lit.has("ewer"); i++) tick(s, wish(s, DRUM_SPOTS.lamp.at));
    expect(s.lit.has("ewer")).toBe(true);
    expect(walk(s, drumPoint(DRUM.back + 4, Math.PI, DRUM.axle), 0.6, 4)).toBe(true);
    for (let k = 0; k < 30; k++) tick(s, { jump: true });
    expect(waitFor(s, () => s.character.grounded && onFloor(s.character.feet), 4)).toBe(true);
  });

  it("only stings on a rail", () => {
    expect(railHit(floorSpot(DRUM.back + 3, DRUM_SPOTS.rails[1]).at)).toBe(true);
    expect(railHit(floorSpot(DRUM.back + 3, DRUM_SPOTS.rails[1] + 0.4).at)).toBe(false);
    expect(railHit(DRUM_SPOTS.mouth.at)).toBe(false);
  });
});
