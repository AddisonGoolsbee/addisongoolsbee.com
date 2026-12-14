import { describe, expect, it } from "vitest";
import Matter from "matter-js";
import { createStage, type Stage } from "../../src/engine/physics2d";
import type { FacetSet } from "../../src/features/portrait/sampler";
import { DYN_STRIDE, FALL, HOME, IDLE, PortraitSim, REST } from "../../src/features/portrait/simulation";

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

  it("each blast breaks a wider ring out from the centre and nothing ever goes back", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    const [cx, cy] = [300, 400];
    const dist = (i: number) => Math.hypot(sim.homeX(i) - cx, sim.homeY(i) - cy);
    const broken = () => Array.from({ length: 100 }, (_, i) => i).filter((i) => sim.mode[i] !== HOME);
    const reach = Math.hypot(400, 400) / 2;
    sim.blast();
    const first = broken();
    expect(first.length).toBeGreaterThan(3);
    expect(first.length).toBeLessThan(30);
    expect(Math.max(...first.map(dist))).toBeLessThan(0.3 * reach * 1.16);
    for (const i of first) {
      const out = (sim.vx[i] * (sim.homeX(i) - cx) + sim.vy[i] * (sim.homeY(i) - cy)) / (dist(i) || 1);
      if (dist(i) > 20) expect(out).toBeGreaterThan(0);
    }
    run(sim, 2.5);
    expect(first.filter((i) => sim.mode[i] === FALL || sim.mode[i] === REST).length).toBeGreaterThan(first.length / 2);
    run(sim, 7.5);
    expect(broken()).toEqual(first);
    for (const i of first) expect(sim.mode[i]).toBe(IDLE);
    for (let k = 0; k < 4; k++) sim.blast();
    expect(broken()).toHaveLength(100);
    expect(run(sim, 12)).toBe(0);
    expect(homeCount(sim)).toBe(0);
  });

  it("blasts from the centre wherever the press was", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    sim.blast();
    const xs = Array.from({ length: 100 }, (_, i) => i).filter((i) => sim.mode[i] !== HOME).map((i) => sim.homeX(i));
    const mean = xs.reduce((a, x) => a + x, 0) / xs.length;
    expect(Math.abs(mean - 300)).toBeLessThan(25);
  });

  it("a pointer gust only stirs pieces already broken off", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    expect(sim.gust(300, 400, 2000, 0)).toBe(0);
    expect(sim.puff(300, 400)).toBe(0);
    expect(homeCount(sim)).toBe(100);
    sim.blast();
    run(sim, 2);
    const lying = Array.from({ length: 100 }, (_, i) => i).filter((i) => sim.mode[i] === REST || sim.mode[i] === FALL);
    const [x, y] = [sim.x[lying[0]], sim.y[lying[0]]];
    const whole = homeCount(sim);
    expect(sim.gust(x, y, 1500, 0)).toBeGreaterThan(0);
    expect(run(sim, 8)).toBe(0);
    expect(homeCount(sim)).toBe(whole);
  });

  it("lets a thrown body plough through the face for good and leaves the rest whole", () => {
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
    const out = 100 - homeCount(sim);
    expect(run(sim, 8)).toBe(0);
    expect(100 - homeCount(sim)).toBe(out);
  });

  it("confetti from another field flies through without breaking the face", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    const stage = stages.get(sim)!.stage;
    const { field: confetti } = stage.particles(4, { radius: 4 });
    confetti.spawn(0, 300, 190, 0, 900);
    for (let t = 0; t < 0.4; t += 1 / 60) step(sim);
    expect(homeCount(sim)).toBe(100);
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

  it("keeps its holes and its debris through a change of face", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    sim.blast();
    run(sim, 6);
    const gone = Array.from({ length: 100 }, (_, i) => i).filter((i) => sim.mode[i] !== HOME);
    sim.scatter(300, 400);
    sim.assemble(grid(10), { launch: false, instant: false });
    expect(run(sim, 8)).toBe(0);
    expect(homeCount(sim)).toBe(100 - gone.length);
    for (const i of gone) expect([REST, IDLE]).toContain(sim.mode[i]);
    sim.assemble(grid(12), { launch: false, instant: false });
    expect(run(sim, 8)).toBe(0);
    expect(homeCount(sim)).toBeLessThan(144 - gone.length);
  });

  it("carries its wreck into a fresh simulation", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    sim.blast();
    sim.blast();
    run(sim, 6);
    const wreck = sim.wreck();
    const out = 100 - homeCount(sim);
    const next = setup();
    next.assemble(grid(10), { launch: false, instant: true });
    next.rewreck(wreck);
    expect(run(next, 10)).toBe(0);
    expect(100 - homeCount(next)).toBe(out);
    const before = homeCount(next);
    next.blast();
    expect(homeCount(next)).toBeLessThan(before);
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
