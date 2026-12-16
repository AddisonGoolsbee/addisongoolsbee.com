// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { HENGE, RADIUS, SPAWN, surfaceRadius } from "../../src/worlds/moon/terrain";
import { GUIDE } from "../../src/worlds/moon/guide";
import { BEACON } from "../../src/worlds/lighthouse/routes";
import { walker } from "./kit/nav";
import { moon, openMoon } from "./places/moon";

const probe = () => (window as unknown as { __moon: { guide(): number[][] } }).__moon;
const v = (a: readonly number[]) => new Vector3(a[0], a[1], a[2]);
const hengeUp = v(HENGE).normalize();
const hengeFoot = hengeUp.clone().multiplyScalar(surfaceRadius([hengeUp.x, hengeUp.y, hengeUp.z]));

const PLAYER_RADIUS = 0.3;
const SIGN_RADIUS = 0.12;
const CLEAR = 0.5;
const WALK = 5;
const HALF_VIEW = 30;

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

  it("run on clear ground: a player 0.3 m wide walking light to light keeps 0.5 m from every prop and lip, at knee and chest height", () => {
    const p = fresh(2);
    p.tick(1 / 60, false);
    const lights = probe().guide().map(v);
    const world = p.state()!.world;
    const blocked: string[] = [];
    const reach = PLAYER_RADIUS + CLEAR;
    for (let i = 1; i < lights.length; i++) {
      const last = i === lights.length - 1;
      const up = lights[i - 1].clone().add(lights[i]).normalize();
      const along = lights[i].clone().sub(lights[i - 1]);
      const across = along.clone().cross(up).normalize();
      for (const lift of [-0.5, 0.4]) {
        for (const side of last ? [0] : [-reach, -reach / 2, 0, reach / 2, reach]) {
          const a = lights[i - 1].clone().addScaledVector(lights[i - 1].clone().normalize(), lift).addScaledVector(across, side);
          const b = lights[i].clone().addScaledVector(lights[i].clone().normalize(), lift).addScaledVector(across, side);
          const d = b.clone().sub(a);
          const hit = world.raycast(a, d.clone().normalize(), d.length(), () => true);
          const rise = hit && hit.point.length() - surfaceRadius([hit.point.x / hit.point.length(), hit.point.y / hit.point.length(), hit.point.z / hit.point.length()]);
          if (hit && !hit.body && Math.abs(rise!) < 0.15) continue;
          if (hit) blocked.push(`${i - 1}->${i} at ${lift} side ${side.toFixed(1)}: ${hit.body?.name || "mesh"} ${(hit.point.clone().normalize().angleTo(hengeUp) * RADIUS).toFixed(1)} m from henge, ${rise!.toFixed(2)} up`);
        }
      }
    }
    const [from, to] = [lights.at(-2)!, lights.at(-1)!].map((l) => l.clone().projectOnPlane(hengeUp).sub(hengeFoot.clone().projectOnPlane(hengeUp)));
    const t = Math.max(0, Math.min(1, -from.dot(to.clone().sub(from)) / to.clone().sub(from).lengthSq()));
    const nearSign = from.clone().lerp(to, t).length();
    p.dispose();
    console.log("guide clearance", JSON.stringify({ lights: lights.length, nearSign: nearSign.toFixed(2) }));
    expect(blocked).toEqual([]);
    expect(nearSign - SIGN_RADIUS - PLAYER_RADIUS).toBeGreaterThan(0.15);
  });

  it("from each light, a one second key hold toward it still leaves the next light inside the view at 1280 and 390", () => {
    const p = fresh(2);
    p.tick(1 / 60, false);
    const lights = probe().guide().map(v);
    p.dispose();
    const seq = [v(SPAWN).multiplyScalar(surfaceRadius(SPAWN) + GUIDE.height), ...lights];
    const out: string[] = [];
    let worst = 0;
    for (let i = 1; i < seq.length - 1; i++) {
      const up = seq[i].clone().normalize();
      const u = seq[i].clone().sub(seq[i - 1]).projectOnPlane(up).normalize();
      for (const hold of [WALK * 0.9, WALK]) {
        const at = seq[i - 1].clone().addScaledVector(u, hold);
        const next = seq[i + 1].clone().sub(at).projectOnPlane(up);
        if (next.length() < 0.5) continue;
        const angle = (u.angleTo(next) * 180) / Math.PI;
        worst = Math.max(worst, angle);
        if (angle > HALF_VIEW) out.push(`${i - 1}/${seq.length - 1}: ${angle.toFixed(0)} deg`);
      }
    }
    console.log("guide hold", JSON.stringify({ worst: worst.toFixed(1), out }));
    expect(out).toEqual([]);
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
    expect(last.angleTo(hengeUp) * RADIUS).toBeCloseTo(GUIDE.end.off, 1);
    expect(GUIDE.end.off).toBeLessThan(BEACON.radius);
  });
});
