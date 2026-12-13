import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { forget } from "./kit/capture";
import { walker } from "./kit/nav";
import { SEEDS, rng } from "./kit/driver";
import { moon, openMoon } from "./places/moon";

const fresh = () => {
  localStorage.clear();
  sessionStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  forget();
  return openMoon(0);
};

type MoonHook = { stand(p: number[], toward: number[]): void };
const hook = () => (window as unknown as { __moon: MoonHook }).__moon;

const leap = (seed: number) => {
  const r = rng(seed);
  const p = fresh();
  const w = walker(moon, p);
  const moonlet = p.state()!.world.bodies.find((b) => b.name === "moonlet")!;
  w.wait(r() * 8);
  const up = moonlet.position.clone().normalize();
  const top = moonlet.position.clone().addScaledVector(up, 1.2);
  const side = new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).projectOnPlane(up).normalize();
  hook().stand(top.toArray(), top.clone().add(side).toArray());
  w.wait(0.3);
  const keys = [["KeyW"], ["KeyW", "ShiftLeft"], ["KeyS"], ["KeyA", "ShiftLeft"], ["KeyD"]][Math.floor(r() * 5)];
  w.wait(0.15, () => false, () => keys);
  w.wait(0.1, () => false, () => [...keys, "Space"]);
  w.wait(12, () => !!w.violation, () => keys);
  const out = { start: top.length(), end: p.state()!.feet.length(), violation: w.violation, keys, frames: w.frame };
  p.dispose();
  return out;
};

describe("moon: nothing floats away", () => {
  // S1 (bugs-fuzz.md F1): the moon's gravity fades out from 39.2 m (MOON_RANGE 56), and the moonlet's top sits above that.
  it.fails("jumping off the moonlet anywhere on its orbit lands back on the moon", () => {
    const runs = (SEEDS ? [11, 12, 13, 14, 15, 16] : [11]).map((seed) => ({ seed, ...leap(seed) }));
    console.log("moonlet leaps", JSON.stringify(runs));
    expect(runs.filter((x) => x.violation)).toEqual([]);
  });

  it("a jump from the surface turns back down within two seconds and lands within five", () => {
    const p = fresh();
    const w = walker(moon, p);
    w.wait(0.5);
    const base = p.state()!.feet.length();
    const radial = () => p.state()!.body.velocity.dot(p.state()!.feet.clone().normalize());
    p.key("Space", true);
    w.tick();
    p.key("Space", false);
    const t0 = w.frame;
    w.wait(1, () => radial() > 0.5);
    w.wait(5, () => radial() <= 0);
    const apex = (w.frame - t0) / 60;
    w.wait(8, () => p.state()!.feet.length() < base + 0.05 && Math.abs(radial()) < 0.05);
    const land = (w.frame - t0) / 60;
    console.log("surface jump apex", apex.toFixed(2), "s, landed", land.toFixed(2), "s");
    p.dispose();
    expect(w.violation).toBeNull();
    expect(apex).toBeLessThan(2);
    expect(land).toBeLessThan(5);
  });
});
