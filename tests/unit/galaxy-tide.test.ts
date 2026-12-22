// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { on } from "../../src/worlds/galaxy/kit/place";
import type { Spot } from "../../src/worlds/galaxy/kit/types";
import { HIGH_GLINT, LANE, MOON, MOON_DIR, SKERRY, SKERRY_SPOTS, THORNS, thornDir, tideAt } from "../../src/worlds/galaxy/planets/tide";
import { TIDE } from "../../src/worlds/galaxy/layout";
import { run, setup, stand, tick, waitFor, type S } from "./galaxy-c-kit";

const at = (s: S, phase: number) => waitFor(s, () => Math.abs(tideAt(s.runtime.t, false) - phase) < 1e-6 && tideAt(s.runtime.t + 0.5, false) === phase, 30);

const hop = (s: S, from: Spot, phase: number, high = false) => {
  at(s, phase);
  stand(s, "tide", from, 0.3);
  if (high) run(s, 0.1, { crouch: true });
  run(s, 0.4, { jump: true, crouch: high });
  waitFor(s, () => s.character.grounded, 4);
  run(s, 0.3);
  expect(s.runtime.dying).toBe(false);
  return s.character.feet.distanceTo(MOON.center) < s.character.feet.distanceTo(TIDE.center) ? "moon" : "tide";
};

describe("Tide", () => {
  it("loosens Tide's hold at high tide and tightens it at low tide", () => {
    const s = setup();
    const under = on(TIDE.center, TIDE.radius, MOON_DIR).at.addScaledVector(MOON_DIR, 0.9);
    const atMoon = on(MOON.center, MOON.radius, MOON_DIR.clone().negate()).at.addScaledVector(MOON_DIR, -0.9);
    const pull = (p: Vector3) => s.world.gravityAt(p).length();
    const toTide = (p: Vector3) => s.world.gravityAt(p).dot(TIDE.center.clone().sub(p).normalize());
    run(s, 0.1);
    const low = { under: pull(under), moon: toTide(atMoon) };
    waitFor(s, () => tideAt(s.runtime.t, false) === 1, 20);
    const high = { under: pull(under), moon: toTide(atMoon) };
    expect(low.under).toBeGreaterThan(11);
    expect(high.under).toBeLessThan(3);
    expect(low.moon).toBeGreaterThan(-3);
    expect(high.moon).toBeLessThan(-15);
  });

  it("rings the moon's far pole with thistles, open only down the lane", () => {
    const s = setup();
    const thorns = s.runtime.hazards.filter((h) => h.planet === "tide" && h.kind === "thistle");
    expect(thorns.length).toBe(THORNS.slots - 1);
    const across = MOON_DIR.clone().cross(LANE);
    for (let deg = 0; deg < 360; deg += 3) {
      const a = (deg * Math.PI) / 180;
      const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      const open = off < 0.1;
      if (!open && off < 0.3) continue;
      const d = MOON_DIR.clone().multiplyScalar(Math.cos(THORNS.polar)).addScaledVector(LANE, Math.sin(THORNS.polar) * Math.cos(a)).addScaledVector(across, Math.sin(THORNS.polar) * Math.sin(a)).normalize();
      expect(thorns.some((h) => h.hit(on(MOON.center, MOON.radius, d).at)), `${deg} deg`).toBe(!open);
    }
    expect(thornDir(1).angleTo(MOON_DIR)).toBeCloseTo(THORNS.polar, 5);
  });

  it("carries a jump across to the moon at high tide and holds it close at low tide", () => {
    const s = setup();
    const near = on(TIDE.center, TIDE.radius, MOON_DIR);
    expect(hop(s, near, 0)).toBe("tide");
    expect(hop(s, near, 0, true)).toBe("tide");
    expect(hop(s, near, 1)).toBe("moon");
    const back = on(MOON.center, MOON.radius, MOON_DIR.clone().negate());
    expect(hop(s, back, 1)).toBe("moon");
    expect(hop(s, back, 0)).toBe("tide");
  });

  it("only lets a jump reach the glint over Tide's moon face at high tide", () => {
    const s = setup();
    const best = (phase: number, high: boolean) => {
      at(s, phase);
      stand(s, "tide", HIGH_GLINT.from, 0.3);
      if (high) run(s, 0.1, { crouch: true });
      let closest = Infinity;
      for (let i = 0; i < 90; i++) {
        tick(s, { jump: i < 24, crouch: high && i < 24 });
        closest = Math.min(closest, s.character.body.position.distanceTo(HIGH_GLINT.at));
      }
      return closest;
    };
    expect(best(0, true)).toBeGreaterThan(1.2);
    expect(best(1, false)).toBeLessThan(1.0);
  });

  it("drops you onto the skerry's floor at high tide and up onto its lamp ceiling when the tide turns", () => {
    const s = setup();
    at(s, 1);
    stand(s, "tide", SKERRY_SPOTS.floor, 0.3);
    expect(s.character.grounded).toBe(true);
    expect(s.lit.has("tide")).toBe(false);
    expect(waitFor(s, () => tideAt(s.runtime.t, false) === 0, 14)).toBe(true);
    run(s, 1);
    expect(s.runtime.dying).toBe(false);
    expect(s.character.grounded).toBe(true);
    expect(s.character.feet.distanceTo(SKERRY_SPOTS.lamp.at)).toBeLessThan(1.5);
    expect(s.lit.has("tide")).toBe(true);
  });

  it("reaches the skerry from Tide only with a jump at high tide", () => {
    const s = setup();
    const from = on(TIDE.center, TIDE.radius, SKERRY.at.clone().add(new Vector3(0, 1.5, 0)).sub(TIDE.center));
    const reach = (phase: number, high: boolean) => {
      at(s, phase);
      stand(s, "tide", from, 0.3);
      if (high) run(s, 0.1, { crouch: true });
      run(s, 0.5, { jump: true, crouch: high });
      waitFor(s, () => s.character.grounded, 5);
      run(s, 0.2);
      return s.world.zoneAt(s.character.body.position)?.name === "tide-skerry";
    };
    expect(reach(0, true)).toBe(false);
    expect(s.character.feet.distanceTo(TIDE.center)).toBeLessThan(TIDE.radius + 0.5);
    expect(reach(1, false)).toBe(true);
  });

  it("keeps the lamp out of reach of any jump from the floor at high tide", () => {
    const s = setup();
    at(s, 1);
    for (const high of [false, true]) {
      stand(s, "tide", SKERRY_SPOTS.floor, 0.3);
      if (high) run(s, 0.1, { crouch: true });
      run(s, 0.5, { jump: true, crouch: high });
      run(s, 1.5);
      expect(s.lit.has("tide"), high ? "high jump" : "jump").toBe(false);
    }
  });

  it("can't stand on the lamp ceiling at high tide", () => {
    const s = setup();
    at(s, 1);
    stand(s, "tide", SKERRY_SPOTS.lamp, 0.1);
    run(s, 1.5);
    expect(s.character.feet.distanceTo(SKERRY_SPOTS.floor.at)).toBeLessThan(2.5);
  });
});
