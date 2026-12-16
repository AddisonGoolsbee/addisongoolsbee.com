// @vitest-environment jsdom
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { box, World, zone } from "../../src/engine/physics3d";
import type { Interact } from "../../src/engine/interact";
import { buildClaw } from "../../src/worlds/arcade/room/claw";
import type { Kit } from "../../src/worlds/arcade/room/cabinet";

const quiet = new Proxy({}, { get: () => () => {} });

function machine() {
  localStorage.clear();
  const physics = new World({ gravity: [zone.plane(new THREE.Vector3(0, -9.81, 0))] });
  physics.add({ shape: box(20, 1, 20), kind: "static", position: new THREE.Vector3(0, -0.5, 0) });
  const claw = buildClaw({
    physics,
    interact: { register: () => () => {} } as unknown as Interact,
    world: new THREE.Group(),
    scene: new THREE.Scene(),
    kit: { glow: new THREE.Texture() } as unknown as Kit,
    sound: quiet as never,
    walking: () => true,
    enter: () => {},
  });
  claw.viewing(true);
  return { physics, claw };
}

const H = 1 / 60;

describe("arcade claw", () => {
  it.each([
    ["dead on, so every catch is carried to the chute", 0],
    ["off centre, so catches slip at the top", 0.05],
  ])("drops ball after ball %s, and no ball ever jumps or leaves the cabinet", (_, off) => {
    const { physics, claw } = machine();
    const jumps: number[] = [];
    let catches = 0;
    let drops = 0;
    const last = new Map<number, THREE.Vector3>();
    const run = (seconds: number) => {
      for (let i = 0; i < seconds / H; i++) {
        claw.update(H);
        physics.step(H);
        claw.probe().prizes.forEach((p, k) => {
          const now = new THREE.Vector3(...p);
          const before = last.get(k);
          if (before && before.distanceTo(now) > 0.25) jumps.push(before.distanceTo(now));
          last.set(k, now);
        });
      }
    };
    run(1);
    for (let go = 0; go < 24 && claw.probe().prizes.length; go++) {
      const prizes = claw.probe().prizes;
      const floor = claw.floor();
      const pile = prizes.filter((p) => Math.abs(p[1] - floor) < 0.03);
      if (!pile.length) break;
      const target = pile[go % pile.length];
      claw.aimAt(new THREE.Vector3(target[0] + off, target[1], target[2]));
      for (let i = 0; i < 240 && claw.probe().phase !== "ready"; i++) run(H);
      run(2.5);
      claw.aimAt(null);
      expect(claw.drop()).toBe(true);
      drops++;
      for (let i = 0; i < 60 && !claw.probe().caught; i++) run(0.05);
      if (claw.probe().caught) catches++;
      for (let i = 0; i < 400 && claw.busy; i++) run(0.05);
      run(3);
    }
    expect(drops).toBeGreaterThanOrEqual(12);
    expect(catches).toBeGreaterThanOrEqual(drops / 2);
    expect(jumps).toEqual([]);
    if (off === 0) expect(claw.probe().won).toBe(catches);
    for (const [x, y, z] of claw.probe().prizes) {
      expect(Math.abs(x)).toBeLessThan(0.45);
      expect(Math.abs(z - 3.7)).toBeLessThan(0.45);
      expect(y).toBeGreaterThan(0.25);
      expect(y).toBeLessThan(claw.floor() + 0.05);
    }
  }, 60_000);
});
