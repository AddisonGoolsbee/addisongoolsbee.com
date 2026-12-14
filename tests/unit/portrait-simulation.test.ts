import { describe, expect, it } from "vitest";
import Matter from "matter-js";
import { createStage, type Stage } from "../../src/engine/physics2d";
import type { FacetSet } from "../../src/features/portrait/sampler";
import { DYN_STRIDE, FALL, FLY, HOME, IDLE, PortraitSim, REST } from "../../src/features/portrait/simulation";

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

function plough(sim: PortraitSim) {
  const stage = stages.get(sim)!.stage;
  const ball = Matter.Bodies.circle(40, 220, 24, { frictionAir: 0 });
  stage.add(ball, { owner: "toy", layer: "moon", gravityScale: 0 });
  stage.velocity(ball, 1800, 0);
  for (let t = 0; t < 0.3; t += 1 / 60) step(sim);
  stage.remove(stage.owned("toy")[0]);
}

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

  const spread = (sim: PortraitSim) => {
    let sum = 0;
    for (let i = 0; i < sim.portraitCount; i++) sum += Math.hypot(sim.x[i] - sim.homeX(i), sim.y[i] - sim.homeY(i));
    return sum / sim.portraitCount;
  };

  const grounded = (sim: PortraitSim) => Array.from(sim.mode.subarray(0, sim.portraitCount)).some((m) => m === FALL || m === REST || m === IDLE);

  it("the explosion throws every piece out from the face's centre and they spring straight home without landing", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    const [cx, cy] = [300, 400];
    const dist = (i: number) => Math.hypot(sim.homeX(i) - cx, sim.homeY(i) - cy);
    sim.explode();
    expect(homeCount(sim)).toBe(0);
    for (let i = 0; i < 100; i++) {
      const out = (sim.vx[i] * (sim.homeX(i) - cx) + sim.vy[i] * (sim.homeY(i) - cy)) / (dist(i) || 1);
      if (dist(i) > 20) expect(out).toBeGreaterThan(0);
    }
    run(sim, 0.4);
    expect(homeCount(sim)).toBe(0);
    expect(spread(sim)).toBeGreaterThan(100);
    let landed = false;
    for (let t = 0; t < 4; t += 1 / 60) {
      step(sim);
      landed ||= grounded(sim);
    }
    expect(landed).toBe(false);
    expect(step(sim)).toBe(0);
    expect(homeCount(sim)).toBe(100);
  });

  it("each high five scatters the face about a tenth of the way, building to a full explosion over ten quick presses", () => {
    const once = setup();
    once.assemble(grid(10), { launch: true, instant: true });
    once.pulse(0.1);
    let one = 0;
    for (let t = 0; t < 0.5; t += 1 / 60) {
      step(once);
      one = Math.max(one, spread(once));
    }
    const full = setup();
    full.assemble(grid(10), { launch: true, instant: true });
    full.explode();
    let all = 0;
    for (let t = 0; t < 0.6; t += 1 / 60) {
      step(full);
      all = Math.max(all, spread(full));
    }
    const built = setup();
    built.assemble(grid(10), { launch: true, instant: true });
    const levels: number[] = [];
    for (let k = 0; k < 10; k++) {
      built.pulse(0.1);
      run(built, 0.1);
      levels.push(spread(built));
    }
    run(built, 0.1);
    expect(one).toBeGreaterThan(all * 0.05);
    expect(one).toBeLessThan(all * 0.25);
    for (let k = 1; k < 10; k++) expect(levels[k]).toBeGreaterThan(levels[k - 1]);
    expect(levels[4]).toBeLessThan(all * 0.7);
    expect(spread(built)).toBeGreaterThan(all * 0.75);
  });

  it("mashing High five keeps every piece in the air and the face reforms whole the moment the presses stop", () => {
    const sim = setup({ loose: 20 });
    sim.assemble(grid(10), { launch: true, instant: true });
    sim.explode();
    let landed = false;
    for (let k = 0; k < 60; k++) {
      sim.pulse(0.1);
      for (let t = 0; t < 0.1; t += 1 / 60) {
        step(sim);
        landed ||= grounded(sim);
      }
    }
    expect(landed).toBe(false);
    const peak = spread(sim);
    expect(peak).toBeGreaterThan(80);
    run(sim, 0.6);
    expect(spread(sim)).toBeLessThan(peak * 0.4);
    let settled = 0;
    for (let t = 0; t < 2.5 && homeCount(sim) < 100; t += 1 / 60) {
      step(sim);
      settled = t;
    }
    expect(homeCount(sim)).toBe(100);
    expect(settled).toBeLessThan(2);
  });

  it("presses keep pulling pieces home through a face swap", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    sim.scatter(300, 400);
    sim.assemble(grid(10), { launch: false, instant: false });
    for (let k = 0; k < 10; k++) {
      sim.pulse(0.1);
      run(sim, 0.1);
    }
    expect(run(sim, 8)).toBe(0);
    expect(homeCount(sim)).toBe(100);
  });

  it("does nothing on a press in calm mode", () => {
    const sim = setup();
    sim.calm = true;
    sim.assemble(grid(10), { launch: false, instant: true });
    sim.pulse(0.1);
    sim.explode();
    expect(homeCount(sim)).toBe(100);
  });

  it("a pointer gust knocks only the pieces it touches loose, and they fly back home", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    const hit = sim.gust(120, 220, 800, 0);
    expect(hit).toBeGreaterThan(0);
    expect(hit).toBeLessThan(30);
    expect(sim.mode[0]).toBe(FLY);
    expect(sim.mode[99]).toBe(HOME);
    expect(sim.gust(120, 220, 10, 0)).toBe(0);
    let landed = false;
    for (let t = 0; t < 4; t += 1 / 60) {
      step(sim);
      landed ||= grounded(sim);
    }
    expect(landed).toBe(false);
    expect(step(sim)).toBe(0);
    expect(homeCount(sim)).toBe(100);
  });

  it("a gust through the exploded face shoves those pieces and they still spring home", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    sim.pulse(0.3);
    run(sim, 0.1);
    expect(sim.gust(sim.x[0], sim.y[0], 1500, 0)).toBeGreaterThan(0);
    expect(run(sim, 4)).toBe(0);
    expect(homeCount(sim)).toBe(100);
  });

  it("lets a thrown body plough through the face, and the pieces it knocks loose fly back", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    plough(sim);
    const row = Array.from(sim.mode.subarray(0, 10));
    expect(row.filter((m) => m !== HOME).length).toBeGreaterThan(6);
    expect(Array.from(sim.mode.subarray(60, 100)).every((m) => m === HOME)).toBe(true);
    expect(run(sim, 6)).toBe(0);
    expect(homeCount(sim)).toBe(100);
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

  it("leaves the face whole when layout slides a fixed body like the card across it", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    const stage = stages.get(sim)!.stage;
    const card = Matter.Bodies.rectangle(80, 400, 200, 300, { isStatic: true });
    stage.add(card, { owner: "furniture", layer: "button" });
    for (let k = 0; k < 60; k++) {
      Matter.Body.setPosition(card, { x: 80 + 6 * k, y: 400 });
      step(sim);
    }
    expect(homeCount(sim)).toBe(100);
  });

  it("comes back whole through a change of face after a plough", () => {
    const sim = setup();
    sim.assemble(grid(10), { launch: true, instant: true });
    plough(sim);
    sim.scatter(300, 400);
    sim.assemble(grid(10), { launch: false, instant: false });
    expect(run(sim, 8)).toBe(0);
    expect(homeCount(sim)).toBe(100);
    sim.assemble(grid(12), { launch: false, instant: false });
    expect(run(sim, 8)).toBe(0);
    expect(homeCount(sim)).toBe(144);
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
