// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { Vector3 } from "three";
import { flight } from "../../src/engine/physics3d";
import { on } from "../../src/worlds/galaxy/kit/place";
import { BEAT, CALL, LODE, RUNG, rungLit } from "../../src/worlds/galaxy/planets/lodestone";
import { LODESTONE } from "../../src/worlds/galaxy/layout";
import { flag, leap, near, pound, run, setup, stand, until, waitFor, walk, type S } from "./galaxy-c-kit";

const top = (x: { center: Vector3; radius: number; up: Vector3 }) => on(x.center, x.radius, x.up);
const onPlanet = (s: S) => near(s, LODESTONE.center, LODESTONE.radius);

const phaseAt = (s: S, period: number, at: number) => until(s, s.runtime.t + ((((at - s.runtime.t) % period) + period) % period));

describe("Lodestone", () => {
  it("alternates the rungs with a short overlap at each hand-over", () => {
    for (let t = 0; t < RUNG.period; t += 0.05) {
      const lit = [0, 1].map((i) => rungLit(i, t).on);
      expect(lit.some(Boolean), `t ${t.toFixed(2)}`).toBe(true);
    }
    const both = Array.from({ length: 400 }, (_, i) => (i / 400) * RUNG.period).filter((t) => rungLit(0, t).on && rungLit(1, t).on);
    expect(both.length / 400).toBeCloseTo((2 * RUNG.overlap) / RUNG.period, 1);
  });

  it("leaves you standing under the glowing stone but catches a jump", () => {
    const s = setup();
    stand(s, "lodestone", on(LODESTONE.center, LODESTONE.radius, LODE.a.up));
    phaseAt(s, BEAT.period, 0.3);
    run(s, 0.4);
    expect(flag(s, "lodestoneA")).toBe(true);
    expect(onPlanet(s)).toBe(true);
    run(s, 0.1, { jump: true });
    run(s, 1.2);
    expect(s.character.grounded).toBe(true);
    expect(near(s, LODE.a.center, LODE.a.radius)).toBe(true);
    expect(walk(s, top(LODE.a).at, 0.6, 2)).toBe(true);
    expect(s.glints.has("lodestone:g0")).toBe(true);
    phaseAt(s, BEAT.period, BEAT.on + 1.5);
    expect(flag(s, "lodestoneA")).toBe(false);
    expect(near(s, LODE.a.center, LODE.a.radius)).toBe(true);
  });

  it("drops you home when the stone dims under you", () => {
    const s = setup();
    stand(s, "lodestone", on(LODESTONE.center, LODESTONE.radius, LODE.a.up));
    phaseAt(s, BEAT.period, 0.3);
    run(s, 0.1, { jump: true });
    run(s, 1.2);
    expect(near(s, LODE.a.center, LODE.a.radius)).toBe(true);
    phaseAt(s, BEAT.period, BEAT.on + 1.8);
    expect(onPlanet(s)).toBe(true);
    expect(s.runtime.dying).toBe(false);
  });

  it("climbs the rungs by jumping on each flicker", () => {
    const s = setup();
    const [r1, r2, r3] = LODE.rungs;
    stand(s, "lodestone", top(r1));
    for (const [from, to, i] of [
      [r1, r2, 1],
      [r2, r3, 2],
    ] as const) {
      expect(near(s, from.center, from.radius)).toBe(true);
      expect(waitFor(s, () => rungLit(i, s.runtime.t).on && !rungLit(i, s.runtime.t - 0.05).on, RUNG.period + 0.2)).toBe(true);
      expect(leap(s, to.center, { seconds: 2 })).toBe(true);
      expect(near(s, to.center, to.radius), `onto rung ${i}`).toBe(true);
      expect(walk(s, top(to).at, 0.5, 2)).toBe(true);
    }
    expect(s.glints.has("lodestone:g1")).toBe(true);
  });

  it("falls short when you jump for a dark rung", () => {
    const s = setup();
    const [r1, r2] = LODE.rungs;
    stand(s, "lodestone", top(r1));
    expect(waitFor(s, () => !rungLit(1, s.runtime.t).on && !rungLit(1, s.runtime.t + 1.2).on, RUNG.period)).toBe(true);
    leap(s, r2.center, { seconds: 2 });
    expect(near(s, r2.center, r2.radius)).toBe(false);
  });

  it("calls the anvil from the top rung and lights the lamp on its far side", () => {
    const s = setup();
    const anvil = LODE.anvil;
    stand(s, "lodestone", LODE.stud);
    leap(s, anvil.center, { seconds: 2.5 });
    expect(near(s, anvil.center, anvil.radius)).toBe(false);

    stand(s, "lodestone", LODE.stud);
    pound(s);
    expect(flag(s, "lodestoneAnvil")).toBe(true);
    expect(near(s, LODE.rungs[2].center, LODE.rungs[2].radius)).toBe(true);
    expect(leap(s, anvil.center, { seconds: 2.5 })).toBe(true);
    expect(near(s, anvil.center, anvil.radius)).toBe(true);
    const lamp = s.runtime.beacons.find((x) => x.id === "lodestone")!;
    walk(s, lamp.spot.at, 0.6, 4);
    expect(s.lit.has("lodestone")).toBe(true);
    until(s, s.runtime.t + CALL.window);
    expect(flag(s, "lodestoneAnvil")).toBe(false);
    expect(near(s, anvil.center, anvil.radius)).toBe(true);
  });

  it("takes a high jump from the top rung to miss the anvil with it dark", () => {
    const s = setup();
    stand(s, "lodestone", LODE.stud);
    leap(s, LODE.anvil.center, { high: true, seconds: 3 });
    expect(near(s, LODE.anvil.center, LODE.anvil.radius)).toBe(false);
  });

  it("flies the dark route's blooms to where they say", () => {
    const misses: string[] = [];
    for (const id of ["inkwell-on", "lodestone-home", "lodestone-on", "tick-home", "tick-wick"]) {
      const s = setup();
      const b = s.runtime.blooms.find((x) => x.id === id);
      if (!b) {
        misses.push(`${id}: missing`);
        continue;
      }
      s.runtime.last = b.planet;
      s.runtime.land(b.pad);
      run(s, 0.4);
      const from = s.character.body.position.clone();
      s.runtime.fly(b, from);
      const to = s.runtime.spotOf(b.to);
      const v = s.character.body.velocity.clone();
      const time = s.runtime.flying?.time ?? 0;
      const h = s.world.fixed / s.world.substeps;
      const late = flight(s.world.zones, from, v, time, h).sub(flight(s.world.zones, from, v, time - 0.15, h)).normalize();
      if (v.clone().normalize().dot(b.pad.up) < 0.3) misses.push(`${id}: leaves below the horizon`);
      if (-late.dot(to.up) < 0.25) misses.push(`${id}: skims in sideways`);
      run(s, time + 1);
      const off = s.character.feet.distanceTo(to.at);
      if (s.runtime.current !== to.planet || !s.character.grounded || off > 1.5) misses.push(`${id}: ${s.runtime.current} ${s.character.grounded} ${off.toFixed(1)}`);
    }
    expect(misses).toEqual([]);
  });
});
