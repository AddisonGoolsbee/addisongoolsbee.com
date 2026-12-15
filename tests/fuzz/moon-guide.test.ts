import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { HENGE, RADIUS, surfaceRadius } from "../../src/worlds/moon/terrain";
import { GUIDE } from "../../src/worlds/moon/guide";
import { BEACON } from "../../src/worlds/lighthouse/routes";
import { walker } from "./kit/nav";
import { moon, openMoon } from "./places/moon";

const probe = () => (window as unknown as { __moon: { guide(): number[][] } }).__moon;
const v = (a: readonly number[]) => new Vector3(a[0], a[1], a[2]);
const hengeUp = v(HENGE).normalize();
const hengeFoot = hengeUp.clone().multiplyScalar(surfaceRadius([hengeUp.x, hengeUp.y, hengeUp.z]));

const fresh = (seed: number) => {
  localStorage.clear();
  sessionStorage.clear();
  return openMoon(seed);
};

describe("moon guide lights", () => {
  it("are hidden without the lighthouse word and shown with it", () => {
    const off = fresh(1);
    off.tick(1 / 60, false);
    expect(off.status!().guide).toBe("");
    off.dispose();
    const on = fresh(2);
    on.tick(1 / 60, false);
    expect(Number(on.status!().guide)).toBeGreaterThan(10);
    on.dispose();
  });

  it("run on clear ground: nothing solid between one light and the next at knee or chest height", () => {
    const p = fresh(2);
    p.tick(1 / 60, false);
    const lights = probe().guide().map(v);
    const world = p.state()!.world;
    const blocked: string[] = [];
    for (let i = 1; i < lights.length; i++) {
      for (const lift of [-0.5, 0.4]) {
        const a = lights[i - 1].clone().addScaledVector(lights[i - 1].clone().normalize(), lift);
        const b = lights[i].clone().addScaledVector(lights[i].clone().normalize(), lift);
        const d = b.clone().sub(a);
        const hit = world.raycast(a, d.clone().normalize(), d.length(), () => true);
        if (hit) blocked.push(`${i - 1}->${i} at ${lift}: ${hit.body?.name ?? "mesh"}`);
      }
    }
    p.dispose();
    expect(blocked).toEqual([]);
  });

  it("walking from light to light from the arrival reaches the beacon foot without getting stuck, and the beacon lifts you", () => {
    const p = fresh(2);
    let hops = 0;
    const w = walker(moon, p, { hop: () => (hops++, true), sprint: false });
    w.wait(0.5);
    const lights = probe().guide().map(v);
    const reached = lights.map((l) => w.walkTo(l, 0.9, 12));
    const atFoot = w.walkTo(hengeFoot, 0.3, 8);
    let rose = 0;
    w.wait(6, () => (rose = Math.max(rose, p.state()!.feet.length() - hengeFoot.length())) > 2, () => ["KeyW"]);
    const end = p.state()!.feet.clone().normalize().angleTo(hengeUp) * RADIUS;
    p.dispose();
    console.log("guide walk", JSON.stringify({ lights: lights.length, missed: reached.flatMap((r, i) => (r ? [] : [i])), hops, atFoot, rose: rose.toFixed(2), end: end.toFixed(2) }));
    expect(reached.every(Boolean)).toBe(true);
    expect(hops).toBe(0);
    expect(rose).toBeGreaterThan(2);
  });

  it("ends inside the beacon ring at its foot", () => {
    const p = fresh(2);
    p.tick(1 / 60, false);
    const last = v(probe().guide().at(-1)!).normalize();
    p.dispose();
    expect(last.angleTo(hengeUp) * RADIUS).toBeCloseTo(GUIDE.end, 1);
    expect(GUIDE.end).toBeLessThan(BEACON.radius);
  });
});
