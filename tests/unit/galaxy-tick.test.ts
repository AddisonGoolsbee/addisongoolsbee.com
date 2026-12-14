import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { on } from "../../src/worlds/galaxy/kit/place";
import { CLOCK, TOWER } from "../../src/worlds/galaxy/planets/tick";
import { TICK } from "../../src/worlds/galaxy/layout";
import { flag, leap, pound, run, setup, stand, until, walk, type S } from "./galaxy-c-kit";

const height = (s: S) => s.character.feet.clone().sub(TOWER.top.at).dot(TOWER.axis) + CLOCK.height;

describe("Tick", () => {
  it("raises the practice step while you or a tiny planet weigh down its plate", () => {
    const s = setup();
    stand(s, "tick", TOWER.pad);
    expect(flag(s, "tickStep")).toBe(true);
    stand(s, "tick", on(TICK.center, TICK.radius, TOWER.axis.clone().negate()), TOWER.window.practice + 0.3);
    expect(flag(s, "tickStep")).toBe(false);
    const tiny = s.world.bodies.filter((b) => b.name === "tiny-planet")[0];
    tiny.teleport(TOWER.pad.at.clone().addScaledVector(TOWER.pad.up, 0.4));
    run(s, 1);
    expect(flag(s, "tickStep")).toBe(true);
  });

  it("hops from the plate onto the step before it fades", () => {
    const s = setup();
    stand(s, "tick", TOWER.pad);
    expect(leap(s, TOWER.step.at)).toBe(true);
    expect(s.character.feet.distanceTo(TOWER.step.at)).toBeLessThan(1);
  });

  it("climbs the stairs to the gallery inside one pound's window", () => {
    const s = setup();
    stand(s, "tick", TOWER.button);
    pound(s);
    const opened = s.runtime.t;
    expect(flag(s, "tickStairs")).toBe(true);
    for (const f of [...TOWER.stairs, TOWER.gallery]) {
      expect(leap(s, f.at, { seconds: 2 }), `stair at ${height(s).toFixed(1)}`).toBe(true);
      walk(s, f.at, 0.4, 1);
    }
    expect(s.runtime.t - opened).toBeLessThan(TOWER.window.stairs);
    expect(height(s)).toBeGreaterThan(CLOCK.gallery - 0.2);
    until(s, opened + TOWER.window.stairs + 0.2);
    expect(flag(s, "tickStairs")).toBe(false);
  });

  it("can't reach the gallery or the crown with a high jump", () => {
    const s = setup();
    stand(s, "tick", { at: offset0(TOWER.gallery.at, 1.6), up: TOWER.axis.clone() });
    leap(s, TOWER.gallery.at, { high: true });
    expect(height(s)).toBeLessThan(CLOCK.gallery - 1);
    stand(s, "tick", TOWER.gallery);
    leap(s, TOWER.top.at, { high: true });
    expect(height(s)).toBeLessThan(CLOCK.gallery + 0.5);
  });

  it("turns the tower's wall into floor while the gallery plate is weighed, up to the crown", () => {
    const s = setup();
    stand(s, "tick", TOWER.wallPlate);
    expect(flag(s, "tickWall")).toBe(true);
    expect(walk(s, TOWER.top.at, 0.8, TOWER.window.wall)).toBe(true);
    expect(s.lit.has("tick")).toBe(true);
    run(s, TOWER.window.wall + 1);
    expect(flag(s, "tickWall")).toBe(false);
    expect(height(s)).toBeGreaterThan(CLOCK.height - 0.3);
  });

  it("holds the wall as floor for as long as a tiny planet sits on the gallery plate", () => {
    const s = setup();
    const tiny = s.world.bodies.filter((b) => b.name === "tiny-planet")[0];
    tiny.teleport(TOWER.wallPlate.at.clone().addScaledVector(TOWER.wallPlate.up, 0.4));
    run(s, 1);
    expect(flag(s, "tickWall")).toBe(true);
    run(s, TOWER.window.wall * 3);
    expect(flag(s, "tickWall")).toBe(true);
    tiny.teleport(on(TICK.center, TICK.radius, TOWER.axis.clone().negate()).at.clone().addScaledVector(TOWER.axis, -0.4));
    run(s, TOWER.window.wall + 0.5);
    expect(flag(s, "tickWall")).toBe(false);
  });

  it("drops you to the ground if the wall goes dark under you", () => {
    const s = setup();
    stand(s, "tick", TOWER.wallPlate);
    const side = TOWER.side.at.clone().addScaledVector(TOWER.axis, -2);
    walk(s, TOWER.gallery.at.clone().addScaledVector(TOWER.side.up, 0), 0.4, 2);
    walk(s, side, 0.6, 3);
    run(s, TOWER.window.wall + 2);
    expect(s.character.feet.distanceTo(TICK.center)).toBeLessThan(TICK.radius + 0.5);
    expect(s.runtime.dying).toBe(false);
  });
});

function offset0(p: Vector3, out: number) {
  return p.clone().addScaledVector(TOWER.axis, -CLOCK.gallery).addScaledVector(TOWER.frame.ex, out).sub(TICK.center).setLength(TICK.radius).add(TICK.center);
}
