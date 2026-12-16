// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { MOONLET, MOONLET_SIDE, orbitCenter } from "../../src/worlds/moon/moonlet";
import { DIP, RADIUS, surfaceRadius } from "../../src/worlds/moon/terrain";
import { surfacePoint } from "../../src/worlds/moon/vec";
import { walker } from "./kit/nav";
import { awayFromMoonlet, moon, openMoon } from "./places/moon";

const v = (a: readonly number[]) => new Vector3(a[0], a[1], a[2]);
const moonlet = () => (window as unknown as { __moon: { moonlet(): number[] } }).__moon.moonlet();

const board = (lead: number, chase = true, tap = false, still = false) => {
  localStorage.clear();
  sessionStorage.clear();
  const p = openMoon(1);
  const w = walker(moon, p, { hop: awayFromMoonlet(p), sprint: false });
  w.wait(0.3);
  const stepDir = v(surfacePoint(DIP, MOONLET_SIDE, MOONLET.step / RADIUS)).normalize();
  const top = stepDir.clone().multiplyScalar(surfaceRadius([stepDir.x, stepDir.y, stepDir.z]) + 1.3 * 1.3);
  const low = v(orbitCenter(0));
  const back = top.clone().addScaledVector(top.clone().sub(low).projectOnPlane(stepDir).normalize(), 0.6);
  const onStep = (still ? w.walkTo(top, 0.25, 30) : w.walkTo(back, 0.5, 30)) && w.wait(1, () => p.status!().grounded === "true" && p.state()!.feet.length() > top.length() - 0.5);
  const eta = () => {
    const m = moonlet();
    const vel = v(m.slice(3));
    const speed = vel.length();
    const d = low.clone().sub(v(m));
    return d.dot(vel) > 0 ? d.length() / Math.max(speed, 1e-6) : -d.length() / Math.max(speed, 1e-6);
  };
  const ready = w.wait(90, () => {
    const e = eta();
    return e > 0 && e < lead;
  }, () => {
    w.face(low, false);
    return [];
  });
  let jumped = 0;
  let air = false;
  if (tap || still) w.face(v(moonlet()), false);
  const rode = w.wait(3, () => p.status!().riding === "true" || ((tap || still) && air && p.status!().grounded === "true"), () => {
    jumped++;
    air ||= (still || jumped > 12) && p.status!().grounded !== "true";
    if (still) return jumped <= 3 ? ["Space"] : [];
    if (!tap) w.face(chase ? v(moonlet()) : low, false);
    return tap ? (jumped === 12 ? ["KeyW", "Space"] : ["KeyW"]) : jumped > 12 && jumped < 16 ? ["KeyW", "Space"] : ["KeyW"];
  }) && p.status!().riding === "true";
  const result = { lead, onStep, ready, rode, eta: eta().toFixed(2), lift: (p.state()!.feet.length() - top.length()).toFixed(2), grounded: p.status!().grounded };
  p.dispose();
  return result;
};

describe("moon moonlet boarding", () => {
  it("a plain run and jump off the boulder beside the low pass lands on the moonlet most times", () => {
    const leads = [0.4, 0.8, 1.2, 1.6, 2.0];
    const runs = leads.map((l) => board(l));
    console.log("board", JSON.stringify(runs));
    expect(runs.every((r) => r.onStep && r.ready)).toBe(true);
    expect(runs.filter((r) => r.rode).length).toBeGreaterThanOrEqual(4);
  });

  it("a short run and one tap of jump toward it, with no steering after, lands on it whenever you go from 0.2 to 2.6 s before it reaches its low point", () => {
    const leads = [0.2, 0.7, 1.2, 1.7, 2.2, 2.6];
    const runs = leads.map((l) => board(l, false, true));
    console.log("board tap", JSON.stringify(runs));
    expect(runs.every((r) => r.onStep && r.ready)).toBe(true);
    expect(runs.filter((r) => r.rode).length).toBeGreaterThanOrEqual(5);
  });

  it("standing on the very top of the boulder and jumping straight up as it comes by, anywhere from 0.1 to 1.8 s before its low point, lands on it", () => {
    const leads = [0.1, 0.5, 0.9, 1.3, 1.8];
    const runs = leads.map((l) => board(l, false, false, true));
    console.log("board still", JSON.stringify(runs));
    expect(runs.every((r) => r.onStep && r.ready)).toBe(true);
    expect(runs.filter((r) => r.rode).length).toBe(leads.length);
  });
});
