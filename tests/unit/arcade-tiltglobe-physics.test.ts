import { describe, expect, it } from "vitest";
import { advance, create, step, take, STEP, type Input, type Sim } from "../../src/worlds/arcade/games/tiltglobe/sim";
import { BALL, Builder, build, cage, gutter, ROD, type Track } from "../../src/worlds/arcade/games/tiltglobe/track";
import { tracks } from "../../src/worlds/arcade/games/tiltglobe/tracks";
import { speeds, steer } from "../../src/worlds/arcade/games/tiltglobe/bot";
import { dist, dot, len, madd, sub, type V } from "../../src/worlds/arcade/games/tiltglobe/vec";

function seeded(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RING = 2.2;

function ring(prof = cage()): Track {
  const b = new Builder([0, 0, RING], [1, 0, 0]);
  b.use(prof).arc(2 * Math.PI, RING, 0, false).gate();
  b.finishAt = { rim: [0, -40, 0], bottom: [0, -40.5, 0], u: [0, 1, 0], h: [1, 0, 0], radius: 1, depth: 0.5, node: b.nodes.length - 1 };
  return build(b, "ring", "Ring", 6, 7);
}

function wander(rnd: () => number, hold = 0.4, scale = 1) {
  let x = 0;
  let y = 0;
  let left = 0;
  return (): Input => {
    left -= STEP;
    if (left <= 0) {
      left = rnd() * hold * 2;
      x = (rnd() * 2 - 1) * scale;
      y = (rnd() * 2 - 1) * scale;
    }
    return { x, y };
  };
}

const finite = (s: Sim) => [...s.p, ...s.v, ...s.q].every(Number.isFinite);

describe("tiltglobe ball physics", () => {
  it("never leaves a closed cage loop over ten minutes of random full tilts", () => {
    const track = ring();
    const sim = create(track);
    const input = wander(seeded(7));
    let worst = 0;
    let fastest = 0;
    for (let i = 0; i < 600 / STEP; i++) {
      step(sim, input());
      expect(finite(sim)).toBe(true);
      const flat: V = [sim.p[0], 0, sim.p[2]];
      const axis = madd([0, 0, 0], flat, RING / Math.max(1e-9, len(flat)));
      const off = dist(sim.p, madd(axis, [0, 1, 0], 0.32));
      worst = Math.max(worst, off);
      fastest = Math.max(fastest, len(sim.v));
    }
    expect(sim.falls).toBe(0);
    expect(worst).toBeLessThan(0.37 - BALL - ROD + 0.04);
    expect(fastest).toBeGreaterThan(1.5);
    console.log(`cage loop: 10 min, farthest from the tube axis ${worst.toFixed(3)} m, top speed ${fastest.toFixed(2)} m/s`);
  });

  it("stays on a railed gutter loop under gentle random tilts", () => {
    const track = ring(gutter(1.4));
    const sim = create(track);
    const input = wander(seeded(11), 0.6, 0.45);
    for (let i = 0; i < 300 / STEP; i++) {
      step(sim, input());
      expect(finite(sim)).toBe(true);
    }
    expect(sim.falls).toBe(0);
  });

  it("never tunnels through a rod, a rail or a floor at 15, 30, 60 and 144 fps", () => {
    const track = ring(cage());
    const results: Record<number, number> = {};
    for (const fps of [15, 30, 60, 144]) {
      let escaped = 0;
      for (let k = 0; k < 48; k++) {
        const sim = create(track);
        const a = (k / 48) * Math.PI * 2;
        const tube: V = [0, 0.32, RING];
        sim.p = [...tube];
        sim.v = [0.4 * Math.cos(a * 3), 7 * Math.cos(a), 7 * Math.sin(a)];
        const runner = { acc: 0 };
        for (let f = 0; f < fps * 1.5; f++) {
          advance(sim, runner, 1 / fps, { x: 0, y: 0 });
          const flat: V = [sim.p[0], 0, sim.p[2]];
          const axis = madd([0, 0, 0], flat, RING / Math.max(1e-9, len(flat)));
          if (dist(sim.p, madd(axis, [0, 1, 0], 0.32)) > 0.37 - BALL) escaped++;
        }
      }
      results[fps] = escaped;
    }
    expect(results).toEqual({ 15: 0, 30: 0, 60: 0, 144: 0 });
  });

  const bold = (t: number): Input => ({ x: 0.3 * Math.sin(t * 1.3), y: 0.9 });
  
  function drive(fps: number, seconds: number, perStep: boolean, script = bold) {
    const sim = create(tracks()[0]);
    const runner = { acc: 0 };
    let t = 0;
    const path: V[] = [];
    while (sim.steps < seconds / STEP) {
      const held = script(t);
      advance(sim, runner, 1 / fps, perStep ? (s) => script(s.steps * STEP) : held, (s) => {
        if (s.steps % 12 === 0) path.push([...s.p]);
      });
      t += 1 / fps;
    }
    while (sim.steps > seconds / STEP && path.length > (seconds / STEP) / 12) path.pop();
    return { sim, path };
  }

  it("gives the identical run at 15, 30, 60 and 144 fps when input is read per step", () => {
    const runs = [15, 30, 60, 144].map((fps) => drive(fps, 12, true));
    const n = Math.min(...runs.map((r) => r.path.length));
    let worst = 0;
    for (const r of runs.slice(1)) for (let i = 0; i < n; i++) worst = Math.max(worst, dist(r.path[i], runs[0].path[i]));
    console.log(`per-step input at 15/30/60/144 fps: paths apart by at most ${worst.toExponential(2)} m over ${n} samples, gates ${runs.map((r) => r.sim.cp).join("/")}`);
    expect(worst).toBeLessThan(1e-9);
    expect(dist(runs[0].path[n - 1], tracks()[0].gates[0].p)).toBeGreaterThan(3);
  });

  it("finishes in the same time at 15, 30, 60 and 144 fps when a player reads the screen once per frame", () => {
    const track = tracks()[0];
    const times: Record<number, number> = {};
    const table = speeds(track);
    for (const fps of [15, 30, 60, 144]) {
      const sim = create(track);
      const runner = { acc: 0 };
      while (!sim.done && sim.t < 120) advance(sim, runner, 1 / fps, steer(sim, table, 1, 0.45));
      expect(sim.done, `${fps} fps`).toBe(true);
      expect(sim.falls, `${fps} fps`).toBe(0);
      times[fps] = sim.t;
    }
    const all = Object.values(times);
    console.log(`near perfect run, input read once per frame: ${Object.entries(times).map(([f, t]) => `${f} fps ${t.toFixed(2)} s`).join(", ")}`);
    expect(Math.max(...all) - Math.min(...all)).toBeLessThan(1.5);
  });

  it("comes to rest in a cup", () => {
    const track = tracks()[0];
    const sim = create(track);
    const g = track.gates[0];
    sim.p = madd(madd(g.p, track.nodes[g.node].h, 0.9), g.n, 0.25);
    for (let i = 0; i < 30 / STEP; i++) step(sim, { x: 0, y: 0 });
    expect(len(sim.v)).toBeLessThan(0.02);
    expect(dist(sim.p, g.p)).toBeLessThan(0.12);
    expect(sim.falls).toBe(0);
  });

  it("sits still on a level gutter and rolls downhill on a tilt", () => {
    const track = tracks()[0];
    const sim = create(track);
    for (let i = 0; i < 2 / STEP; i++) step(sim, { x: 0, y: 0 });
    const rest = [...sim.p] as V;
    expect(len(sim.v)).toBeLessThan(0.02);
    for (let i = 0; i < 1.5 / STEP; i++) step(sim, { x: 0, y: 1 });
    const h = track.nodes[track.gates[0].node].h;
    expect(dot(sub(sim.p, rest), h)).toBeGreaterThan(0.5);
  });

  it("sends a fall back to the last gate at once", () => {
    const track = tracks()[0];
    const sim = create(track);
    sim.cp = 1;
    sim.p = [0, -3, 0];
    sim.v = [0, 0, 0];
    sim.touchAge = 1;
    step(sim, { x: 0, y: 0 });
    expect(sim.falls).toBe(1);
    expect(dist(sim.p, track.gates[1].p)).toBeLessThan(0.05);
    expect(take(sim).map((e) => e.kind)).toContain("fall");
  });
});
