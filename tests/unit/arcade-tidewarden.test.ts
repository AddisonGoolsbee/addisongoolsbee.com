import { describe, expect, it } from "vitest";
import meta from "../../src/worlds/arcade/games/tidewarden/meta";
import { COMBO_TIME, create, HULL_START, IDLE, INVULN, MAGNET, PHASE, PICKUP_LIFE, phaseTitle, redShare, redSpeed, spawn, step, take, type Sim } from "../../src/worlds/arcade/games/tidewarden/sim";

const quiet = (seed = 3) => {
  const s = create(seed);
  s.spawnT = 1e9;
  return s;
};
const run = (s: Sim, seconds: number, input = IDLE) => {
  const out = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    step(s, input);
    out.push(...take(s));
  }
  return out;
};

describe("tidewarden rules", () => {
  it("a hit costs one hull pip, knocks you back and gives a moment of safety", () => {
    const s = quiet();
    const f = spawn(s, "drifter", [s.player.x + 40, s.player.y], 0);
    f.vx = -200;
    const es = run(s, 0.5);
    expect(es.some((e) => e.kind === "hit")).toBe(true);
    expect(s.player.hull).toBe(HULL_START - 1);
    expect(s.over).toBe(false);
    expect(s.player.invuln).toBeGreaterThan(INVULN - 0.6);
    spawn(s, "drifter", [s.player.x + 5, s.player.y], 0);
    run(s, 0.1);
    expect(s.player.hull).toBe(HULL_START - 1);
  });

  it("ends only when the last pip goes", () => {
    const s = quiet();
    let hits = 0;
    while (!s.over && hits < 10) {
      spawn(s, "hunter", [s.player.x + 2, s.player.y], 0);
      run(s, INVULN + 0.1);
      hits++;
    }
    expect(hits).toBe(HULL_START);
    expect(s.over).toBe(true);
  });

  it("pulls in a pickup within reach and lets one far away wait, then fade", () => {
    const s = quiet();
    s.player.hull = 2;
    s.pickups.push({ id: 99, kind: "hull", x: s.player.x + MAGNET - 10, y: s.player.y, vx: 0, vy: 0, life: PICKUP_LIFE, pulled: false });
    s.pickups.push({ id: 98, kind: "power", x: 20, y: 20, vx: 0, vy: 0, life: PICKUP_LIFE, pulled: false });
    const es = run(s, 1);
    expect(es.some((e) => e.kind === "pickup" && e.drop === "hull")).toBe(true);
    expect(s.player.hull).toBe(3);
    expect(s.pickups).toHaveLength(1);
    expect(s.pickups[0]).toMatchObject({ x: 20, y: 20 });
    run(s, PICKUP_LIFE - 2.5);
    expect(s.pickups).toHaveLength(1);
    run(s, 2);
    expect(s.pickups).toHaveLength(0);
  });

  it("brings the red hunters in gradually, by share and by speed", () => {
    expect(redShare(89)).toBe(0);
    let last = 0;
    for (let t = 90; t <= 600; t += PHASE) {
      const now = redShare(t);
      expect(now - last).toBeLessThanOrEqual(0.06);
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
    expect(redShare(600)).toBeLessThanOrEqual(0.4);
    expect(redSpeed(90)).toBeLessThan(redSpeed(300));
    expect(redSpeed(300) - redSpeed(270)).toBeLessThan(0.1);
  });

  it("announces something new every 30 seconds", () => {
    const s = quiet(5);
    const phases: number[] = [];
    for (let i = 0; i < 125 * 60; i++) {
      s.player.hull = 5;
      step(s, IDLE);
      for (const e of take(s)) if (e.kind === "phase") phases.push(e.phase);
    }
    expect(phases).toEqual([0, 1, 2, 3, 4]);
    expect(new Set(Array.from({ length: 12 }, (_, i) => phaseTitle(i))).size).toBeGreaterThanOrEqual(11);
  });

  it("drops a mine where you stand still", () => {
    const s = quiet();
    s.t = 20;
    const es = run(s, 3.5);
    expect(es.some((e) => e.kind === "mine")).toBe(true);
    const later = run(s, 1.3);
    expect(later.some((e) => e.kind === "boom")).toBe(true);
    expect(s.player.hull).toBe(HULL_START - 1);
  });

  it("grows a combo multiplier on quick kills and lets it lapse", () => {
    const s = quiet();
    s.player.facing = 0;
    for (let i = 0; i < 12; i++) {
      const f = spawn(s, "drifter", [s.player.x + 60, s.player.y], 0);
      f.hp = 0.5;
      run(s, 0.2, { ...IDLE, fire: true, ax: 1, ay: 0 });
    }
    expect(s.mult).toBeGreaterThan(1);
    run(s, COMBO_TIME + 0.2);
    expect(s.mult).toBe(1);
  });

  it("a bomb wipes enemy fire", () => {
    const s = quiet();
    s.bolts.push({ x: 100, y: 100, vx: 10, vy: 0, life: 5, r: 5 });
    run(s, 0.05, { ...IDLE, bomb: true });
    expect(s.bolts).toHaveLength(0);
    expect(s.player.bombs).toBe(0);
  });

  it("has a short legend in the frame's shape", () => {
    const legend = (meta as unknown as { legend: { goal: string; keys: { input: string[]; does: string }[] } }).legend;
    expect(legend.goal.length).toBeLessThanOrEqual(80);
    expect(legend.keys.length).toBeLessThanOrEqual(6);
  });
});
