import { describe, expect, it } from "vitest";
import meta from "../../src/worlds/arcade/games/tidewarden/meta";
import { BEACON_FILL, BEACON_LIFE, COMBO_TIME, create, HULL_START, IDLE, INVULN, MAGNET, PHASE, PICKUP_LIFE, phaseTitle, redShare, redSpeed, spawn, step, take, type Sim } from "../../src/worlds/arcade/games/tidewarden/sim";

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

  it("kills drop shards that only come to you up close, and shards, not kills, grow the multiplier", () => {
    const s = quiet();
    s.rocks = [];
    s.player.facing = 0;
    for (let i = 0; i < 12; i++) {
      const f = spawn(s, "drifter", [s.player.x + 90, s.player.y], 0);
      f.hp = 0.5;
      run(s, 0.2, { ...IDLE, fire: true, ax: 1, ay: 0 });
    }
    expect(s.mult).toBe(1);
    expect(s.pickups.filter((k) => k.kind === "shard").length).toBeGreaterThan(5);
    run(s, 0.6, { ...IDLE, mx: 1 });
    expect(s.mult).toBeGreaterThan(1);
    run(s, COMBO_TIME + 0.2);
    expect(s.mult).toBe(1);
    expect(s.pickups.filter((k) => k.kind === "shard")).toHaveLength(0);
  });

  it("standing in a beacon lights it: points, a gift, and a blast that clears the foes around it", () => {
    const s = quiet();
    s.rocks = [];
    s.t = 10;
    s.beacon = { x: s.player.x, y: s.player.y, charge: 0, life: BEACON_LIFE };
    const es = run(s, BEACON_FILL - 0.3);
    expect(es.some((e) => e.kind === "lit")).toBe(false);
    spawn(s, "orbiter", [s.player.x - 100, s.player.y], 0);
    const more = run(s, 0.5);
    expect(more.some((e) => e.kind === "lit")).toBe(true);
    expect(s.lit).toBe(1);
    expect(s.foes.filter((f) => f.kind === "orbiter")).toHaveLength(0);
    expect(more.some((e) => e.kind === "drop" && e.drop !== "shard")).toBe(true);
  });

  it("rocks block shots both ways and nothing ends up inside one", () => {
    const s = quiet();
    s.rocks = [{ x: s.player.x + 100, y: s.player.y, r: 30 }];
    const f = spawn(s, "splitter", [s.player.x + 200, s.player.y], 0);
    run(s, 0.6, { ...IDLE, fire: true, ax: 1, ay: 0 });
    expect(f.hp).toBe(f.max);
    s.bolts.push({ x: s.player.x + 160, y: s.player.y, vx: -200, vy: 0, life: 5, r: 5 });
    const hull = s.player.hull;
    run(s, 0.6);
    expect(s.player.hull).toBe(hull);
    run(s, 1.5, { ...IDLE, mx: 1 });
    for (const o of [s.player, ...s.foes]) expect(Math.hypot(o.x - s.rocks[0].x, o.y - s.rocks[0].y)).toBeGreaterThanOrEqual(s.rocks[0].r + o.r - 0.01);
  });

  it("sends a formation within the first 20 seconds and another every half minute or so", () => {
    const s = quiet(8);
    const forms: number[] = [];
    for (let i = 0; i < 80 * 60; i++) {
      s.player.hull = 5;
      s.player.invuln = 1;
      step(s, IDLE);
      for (const e of take(s)) if (e.kind === "formation") forms.push(s.t);
    }
    expect(forms[0]).toBeLessThan(20);
    for (let i = 1; i < forms.length; i++) expect(forms[i] - forms[i - 1]).toBeLessThanOrEqual(30);
    expect(forms.length).toBeGreaterThanOrEqual(3);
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
