import { describe, expect, it } from "vitest";
import Matter from "matter-js";
import { createStage, type Stage } from "../../src/engine/physics2d";
import type { FacetSet } from "../../src/features/portrait/sampler";
import { DYN_STRIDE, FALL, FLY, HOME, PortraitSim, REST } from "../../src/features/portrait/simulation";

function seeded(seed = 7) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function grid(n: number): FacetSet {
  const count = n * n;
  const home = new Float32Array(count * 2);
  const shape = new Float32Array(count * 8);
  const order = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    home[2 * i] = ((i % n) + 0.5) / n;
    home[2 * i + 1] = (Math.floor(i / n) + 0.5) / n;
    order[i] = home[2 * i + 1];
    shape.set([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5].map((v) => v / n), i * 8);
  }
  return { count, aspect: 1, home, shape, color: new Float32Array(count * 3).fill(0.5), order };
}

const stages = new WeakMap<PortraitSim, { stage: Stage; active: number }>();

function staged(sim: PortraitSim) {
  sim.setView(1000, 800);
  const stage = createStage(Matter);
  stage.bounds(1000, 800);
  const { field } = stage.particles(sim.capacity, { radius: 4, restitution: 0.25, friction: 0.3 });
  sim.attach(field);
  const box = { stage, active: 0 };
  stage.onStep((dt) => {
    box.active = sim.step(dt);
  });
  stages.set(sim, box);
  return stage;
}

function setup(opts: { loose?: number } = {}) {
  const sim = new PortraitSim({ portraitCap: 400, looseCount: opts.loose ?? 0, random: seeded() });
  staged(sim);
  sim.setRect({ x: 100, y: 200, w: 400, h: 400 });
  return sim;
}

function step(sim: PortraitSim) {
  const box = stages.get(sim)!;
  box.stage.step(1 / 60 + 1e-7);
  return box.active;
}

function run(sim: PortraitSim, seconds: number) {
  let active = 0;
  for (let t = 0; t < seconds; t += 1 / 60) active = step(sim);
  return active;
}

const homeCount = (sim: PortraitSim) => Array.from(sim.mode.subarray(0, sim.portraitCount)).filter((m) => m === HOME).length;

describe("PortraitSim", () => {
  it("launches every piece from below the viewport and brings it home", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: false });
    expect(homeCount(sim)).toBe(0);
    run(sim, 1);
    expect(Math.min(...Array.from(sim.y.subarray(0, 100)))).toBeLessThan(800);
    expect(run(sim, 8)).toBe(0);
    expect(homeCount(sim)).toBe(100);
    for (let i = 0; i < 100; i++) {
      expect(sim.x[i]).toBeCloseTo(sim.homeX(i));
      expect(sim.y[i]).toBeCloseTo(sim.homeY(i));
    }
  });

  it("lands the top rows before the bottom rows", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: false });
    const landed = new Float64Array(100).fill(Infinity);
    for (let t = 0; t < 9; t += 1 / 60) {
      step(sim);
      for (let i = 0; i < 100; i++) if (landed[i] === Infinity && sim.mode[i] === HOME) landed[i] = t;
    }
    const mean = (rows: number[]) => rows.reduce((a, i) => a + landed[i], 0) / rows.length;
    const top = Array.from({ length: 10 }, (_, i) => i);
    const bottom = top.map((i) => 90 + i);
    expect(mean(top)).toBeLessThan(mean(bottom));
  });

  it("places everything instantly for reduced motion", () => {
    const sim = setup();
    sim.assemble(grid(8), { launch: true, instant: true });
    expect(homeCount(sim)).toBe(64);
    expect(step(sim)).toBe(0);
  });

  it("follows the image when the layout moves", () => {
    const sim = setup();
    sim.assemble(grid(4), { launch: true, instant: true });
    sim.setRect({ x: 300, y: 100, w: 200, h: 200 });
    expect(sim.x[0]).toBeCloseTo(300 + 0.125 * 200);
    expect(sim.y[0]).toBeCloseTo(100 + 0.125 * 200);
    sim.writeDyn();
    expect(sim.dyn[5]).toBeCloseTo(200);
  });

  it("flings pieces away from the high five and reassembles", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    const before = Array.from(sim.x.subarray(0, 100));
    sim.fling(900, 400);
    expect(homeCount(sim)).toBe(0);
    run(sim, 0.4);
    const moved = before.filter((x, i) => sim.x[i] < x).length;
    expect(moved).toBeGreaterThan(90);
    expect(run(sim, 6)).toBe(0);
    expect(homeCount(sim)).toBe(100);
  });

  it("explodes out from the centre of the portrait in every direction, stays out a beat, then reassembles", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    const [cx, cy] = [300, 400];
    const dist = (i: number) => Math.hypot(sim.x[i] - cx, sim.y[i] - cy);
    const before = Array.from({ length: 100 }, (_, i) => dist(i));
    sim.explode();
    expect(homeCount(sim)).toBe(0);
    expect(before.filter((d, i) => dist(i) > d).length).toBeGreaterThan(95);
    const vx = Array.from(sim.vx.subarray(0, 100));
    const vy = Array.from(sim.vy.subarray(0, 100));
    expect(vx.filter((v) => v < -300).length).toBeGreaterThan(25);
    expect(vx.filter((v) => v > 300).length).toBeGreaterThan(25);
    expect(vy.filter((v) => v < -300).length).toBeGreaterThan(25);
    expect(vy.filter((v) => v > 300).length).toBeGreaterThan(15);
    run(sim, 0.25);
    const spread = Array.from({ length: 100 }, (_, i) => dist(i)).reduce((a, d) => a + d, 0) / 100;
    expect(spread).toBeGreaterThan(2 * (before.reduce((a, d) => a + d, 0) / 100));
    run(sim, 1.1);
    expect(homeCount(sim)).toBe(0);
    expect(run(sim, 8)).toBe(0);
    expect(homeCount(sim)).toBe(100);
  });

  it("only disturbs pieces near a pointer gust", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    const hit = sim.gust(120, 220, 800, 0);
    expect(hit).toBeGreaterThan(0);
    expect(hit).toBeLessThan(30);
    expect(sim.mode[0]).toBe(FLY);
    expect(sim.mode[99]).toBe(HOME);
    expect(sim.gust(120, 220, 10, 0)).toBe(0);
    expect(run(sim, 4)).toBe(0);
  });

  it("lets a thrown body plough through the face and leaves the rest whole", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    const stage = stages.get(sim)!.stage;
    const ball = Matter.Bodies.circle(40, 220, 24, { frictionAir: 0 });
    stage.add(ball, { owner: "toy", layer: "moon", gravityScale: 0 });
    stage.velocity(ball, 1800, 0);
    for (let t = 0; t < 0.3; t += 1 / 60) step(sim);
    const row = Array.from(sim.mode.subarray(0, 10));
    expect(row.filter((m) => m !== HOME).length).toBeGreaterThan(6);
    expect(Array.from(sim.mode.subarray(60, 100)).every((m) => m === HOME)).toBe(true);
    stage.remove(stage.owned("toy")[0]);
    expect(run(sim, 6)).toBe(0);
    expect(homeCount(sim)).toBe(100);
  });

  it("lets confetti from another field knock a few pieces loose", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    const stage = stages.get(sim)!.stage;
    const { field: confetti } = stage.particles(4, { radius: 4 });
    confetti.spawn(0, 300, 190, 0, 900);
    for (let t = 0; t < 0.2; t += 1 / 60) step(sim);
    const loose = 100 - homeCount(sim);
    expect(loose).toBeGreaterThan(0);
    expect(loose).toBeLessThan(25);
    expect(run(sim, 6)).toBe(0);
  });

  it("leaves the face alone when a resting body sits on it or jumps across it", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    const stage = stages.get(sim)!.stage;
    const ball = Matter.Bodies.circle(300, 400, 30, { isStatic: true });
    stage.add(ball, { owner: "toy", layer: "moon" });
    run(sim, 0.2);
    Matter.Body.setPosition(ball, { x: 200, y: 300 });
    run(sim, 0.2);
    expect(homeCount(sim)).toBe(100);
  });

  it("morphs into a new image, fading out surplus pieces", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    sim.scatter(300, 400);
    run(sim, 0.5);
    sim.assemble(grid(6), { launch: false, instant: false });
    expect(sim.portraitCount).toBe(36);
    expect(run(sim, 8)).toBe(0);
    expect(homeCount(sim)).toBe(36);
    sim.writeDyn();
    for (let i = 36; i < 100; i++) expect(sim.dyn[i * DYN_STRIDE + 5]).toBe(0);
  });

  it("grows into a bigger image from the existing cloud", () => {
    const sim = setup();
    sim.assemble(grid(4), { launch: true, instant: true });
    sim.scatter(300, 400);
    sim.assemble(grid(10), { launch: false, instant: false });
    expect(run(sim, 8)).toBe(0);
    expect(homeCount(sim)).toBe(100);
  });

  it("piles loose pieces on the card and the floor and drops them when the card goes", () => {
    const sim = setup({ loose: 200 });
    const stage = stages.get(sim)!.stage;
    const card = stage.add(Matter.Bodies.rectangle(750, 400, 400, 200, { isStatic: true }), { owner: "furniture", layer: "button" });
    sim.setLedge({ y: 300, x0: 550, x1: 950 });
    sim.assemble(grid(4), { launch: true, instant: true });
    sim.launchLoose(grid(4), false);
    run(sim, 10);
    const loose = Array.from({ length: 200 }, (_, k) => sim.looseStart + k);
    expect(loose.every((i) => sim.mode[i] === REST)).toBe(true);
    const onCard = loose.filter((i) => sim.y[i] < 300 && sim.x[i] > 540 && sim.x[i] < 960);
    const onFloor = loose.filter((i) => sim.y[i] > 700);
    expect(onCard.length).toBeGreaterThan(10);
    expect(onFloor.length).toBeGreaterThan(50);
    expect(onCard.length + onFloor.length).toBe(200);
    const heights = onFloor.map((i) => sim.y[i]);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(4);

    stage.remove(card);
    run(sim, 0.1);
    for (const i of onCard) expect(sim.mode[i]).toBe(FALL);
    run(sim, 8);
    for (const i of onCard) {
      expect(sim.mode[i]).toBe(REST);
      expect(sim.y[i]).toBeGreaterThan(700);
    }
  });

  it("moves resting pieces with the ledge instead of knocking them in calm mode", () => {
    const sim = setup({ loose: 100 });
    sim.calm = true;
    sim.setLedge({ y: 300, x0: 500, x1: 900 });
    sim.assemble(grid(4), { launch: true, instant: true });
    sim.launchLoose(grid(4), true);
    const onLedge = Array.from({ length: 100 }, (_, k) => sim.looseStart + k).filter((i) => sim.ledgeOf[i] === 1);
    expect(onLedge.length).toBeGreaterThan(0);
    const y = sim.y[onLedge[0]];
    sim.setLedge({ y: 250, x0: 500, x1: 900 });
    expect(sim.mode[onLedge[0]]).toBe(REST);
    expect(sim.y[onLedge[0]]).toBeCloseTo(y - 50);
  });

  it("drops resting pieces to the floor when the ledge goes away in calm mode", () => {
    const sim = setup({ loose: 100 });
    sim.calm = true;
    sim.setLedge({ y: 300, x0: 500, x1: 900 });
    sim.assemble(grid(4), { launch: true, instant: true });
    sim.launchLoose(grid(4), true);
    const onLedge = Array.from({ length: 100 }, (_, k) => sim.looseStart + k).filter((i) => sim.ledgeOf[i] === 1);
    expect(onLedge.length).toBeGreaterThan(0);
    sim.setLedge(null);
    for (const i of onLedge) {
      expect(sim.mode[i]).toBe(REST);
      expect(sim.ledgeOf[i]).toBe(0);
      expect(sim.y[i]).toBeGreaterThan(800 - 40);
    }
  });

  it("release fades the portrait away", () => {
    const sim = setup();
    sim.assemble(grid(6), { launch: true, instant: true });
    sim.release(false);
    expect(sim.portraitCount).toBe(0);
    expect(run(sim, 4)).toBe(0);
    sim.writeDyn();
    for (let i = 0; i < 36; i++) expect(sim.dyn[i * DYN_STRIDE + 5]).toBe(0);
  });

  it("a fleeting burst flies up from its origin, flutters down and fades without piling", () => {
    const sim = new PortraitSim({ portraitCap: 0, looseCount: 80, random: seeded() });
    sim.fleeting = true;
    staged(sim);
    sim.burst(500, 600, 40, Math.PI / 2);
    expect(step(sim)).toBe(40);
    let top = 600;
    let rested = false;
    for (let t = 0; t < 6; t += 1 / 60) {
      step(sim);
      for (let i = 0; i < 40; i++) {
        top = Math.min(top, sim.y[i]);
        rested ||= sim.mode[i] === REST;
      }
    }
    expect(top).toBeLessThan(450);
    expect(rested).toBe(false);
    expect(step(sim)).toBe(0);
    sim.burst(500, 600, 40, Math.PI / 2);
    sim.burst(500, 600, 40, Math.PI / 2);
    sim.burst(500, 600, 40, Math.PI / 2);
    expect(step(sim)).toBe(80);
  });
});
