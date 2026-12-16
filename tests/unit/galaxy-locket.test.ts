// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { on } from "../../src/worlds/galaxy/kit/place";
import { FRAME, HOLE_AXIS, LOCKET_SPOTS, SHELL, insideAt } from "../../src/worlds/galaxy/planets/locket";
import { WARPS } from "../../src/worlds/galaxy/planets/warp";
import { LOCKET } from "../../src/worlds/galaxy/layout";
import { leap, run, setup, stand, tick, waitFor, wish } from "./galaxy-c-kit";

const C = LOCKET.center;
const r = (p: Vector3) => p.distanceTo(C);
const onCore = (p: Vector3) => r(p) < SHELL.core + 0.3;
const onFloor = (p: Vector3) => Math.abs(r(p) - SHELL.inner) < 0.3;

describe("Locket", () => {
  it("drops you through the hole onto the core", () => {
    const s = setup();
    const lip = new Vector3().addScaledVector(HOLE_AXIS, Math.cos(0.36)).add(new Vector3(Math.sin(0.36), 0, 0));
    stand(s, "locket", on(C, LOCKET.radius, lip));
    const top = C.clone().addScaledVector(HOLE_AXIS, LOCKET.radius);
    for (let i = 0; i < 90; i++) tick(s, wish(s, top));
    expect(waitFor(s, () => s.character.grounded && onCore(s.character.feet), 4)).toBe(true);
    expect(s.runtime.dying).toBe(false);
  });

  it("throws any jump off the core out to the inner floor", () => {
    const s = setup();
    stand(s, "locket", on(C, SHELL.core, new Vector3(1, -0.3, 0.4)));
    leap(s, C, { seconds: 4, steer: false, hold: 0.5 });
    expect(onFloor(s.character.feet)).toBe(true);
    expect(s.runtime.current).toBe("locket");
  });

  it("can't jump the frame's walls from the floor, but a high jump falls back to the core", () => {
    const s = setup();
    const beside = insideAt((FRAME.half + FRAME.wall + 0.6) / SHELL.inner, 0.2);
    stand(s, "locket", beside);
    leap(s, LOCKET_SPOTS.frame.at, { high: true, seconds: 4 });
    run(s, 3);
    expect(s.lit.has("locket")).toBe(false);
    expect(s.runtime.dying).toBe(false);
    const open = insideAt(1.0, 3.0);
    stand(s, "locket", open);
    leap(s, C, { seconds: 3, steer: false, hold: 0.5 });
    expect(onFloor(s.character.feet)).toBe(true);
    leap(s, C, { high: true, seconds: 4, steer: false });
    expect(onCore(s.character.feet)).toBe(true);
  });

  it("lands a jump from the core's bottom mark inside the frame and lights the lamp", () => {
    const s = setup();
    stand(s, "locket", LOCKET_SPOTS.compass);
    leap(s, LOCKET_SPOTS.frame.at, { seconds: 4, steer: false, hold: 0.5 });
    expect(s.character.feet.distanceTo(LOCKET_SPOTS.frame.at)).toBeLessThan(FRAME.half);
    expect(s.lit.has("locket")).toBe(true);
  });

  it("stings you on a thistle bed and brings you back inside", () => {
    const s = setup();
    stand(s, "locket", LOCKET_SPOTS.checkpoint, 0.3);
    run(s, 0.5);
    expect(s.runtime.checkpoint).not.toBe("");
    stand(s, "locket", LOCKET_SPOTS.beds[0], 0.1);
    expect(waitFor(s, () => s.runtime.dying, 1)).toBe(true);
    s.runtime.respawn();
    run(s, 0.5);
    expect(s.character.feet.distanceTo(LOCKET_SPOTS.checkpoint.at)).toBeLessThan(0.5);
  });

  it("keeps the bottled echo on the core and lands a deep ring arrival safely", () => {
    const s = setup();
    const echo = s.runtime.finds.get("sky-echo");
    expect(echo && onCore(echo.body.position.clone().addScaledVector(echo.body.position.clone().sub(C).normalize(), -0.3))).toBe(true);
    const a = WARPS.gust;
    s.character.teleport(a.at.clone().addScaledVector(a.normal, -0.6).addScaledVector(a.up, -s.character.ride), a.up);
    s.character.launch(a.normal.clone().multiplyScalar(6), 0.4);
    run(s, 0.3);
    expect(s.character.body.position.distanceTo(WARPS.locket.at)).toBeLessThan(2.5);
    expect(waitFor(s, () => s.character.grounded, 4)).toBe(true);
    expect(onCore(s.character.feet) || onFloor(s.character.feet)).toBe(true);
    expect(s.runtime.dying).toBe(false);
  });
});
