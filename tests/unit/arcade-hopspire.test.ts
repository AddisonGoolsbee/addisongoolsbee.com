import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { blank, CATCH_TIME, Climb, terrain, type Saved } from "../../src/worlds/arcade/games/hopspire/climb";
import { aimFromX } from "../../src/worlds/arcade/games/hopspire/input";
import { BELL, CAMPS, campAt, campSpot, SECTIONS, SHAPES, sectionAt } from "../../src/worlds/arcade/games/hopspire/mountain";
import { createRig, DRUM, gripLeft, GRAVITY, HOP, LAUNCH, launchSpeed, REACH, step, STEP, WALL_HOLD, type Input, type Rig, type RigEvent } from "../../src/worlds/arcade/games/hopspire/rig";
import { area, Terrain, type Shape } from "../../src/worlds/arcade/games/hopspire/terrain";

const floor: Shape = {
  points: [
    [-50, -5],
    [50, -5],
    [50, 0],
    [-50, 0],
  ],
  mat: "rock",
};
const flat = new Terrain([floor]);

function run(r: Rig, t: Terrain, input: Input, steps: number) {
  const ev: RigEvent[] = [];
  for (let i = 0; i < steps; i++) step(r, input, t, ev);
  return ev;
}

function until(r: Rig, t: Terrain, input: Input, done: (e: RigEvent[]) => boolean, max = 2000) {
  const all: RigEvent[] = [];
  for (let i = 0; i < max; i++) {
    const ev: RigEvent[] = [];
    step(r, input, t, ev);
    all.push(...ev);
    if (done(ev)) return all;
  }
  throw new Error("never happened");
}

const planted = (t: Terrain, x: number, y: number, fromHeight: number) => {
  const r = createRig(x, y + fromHeight);
  until(r, t, { aim: 0, hold: true }, () => r.mode === "planted");
  return r;
};

describe("hopspire rig", () => {
  it("is deterministic: the same inputs give the same state", () => {
    const inputs = Array.from({ length: 900 }, (_, i) => ({ aim: Math.sin(i / 40) * 0.6, hold: Math.floor(i / 50) % 2 === 0 }));
    const a = createRig(-18, 0);
    const b = createRig(-18, 0);
    for (const input of inputs) {
      step(a, input, terrain, []);
      step(b, input, terrain, []);
    }
    expect(a).toEqual(b);
  });

  it("launches the same way from a plant however hard it landed", () => {
    const soft = planted(flat, 0, 0, 0.5);
    const hard = planted(flat, 0, 0, 12);
    for (const r of [soft, hard]) {
      run(r, flat, { aim: 0.3, hold: true }, 40);
      until(r, flat, { aim: 0.3, hold: false }, (e) => e.some((x) => x.kind === "hop"));
    }
    expect(hard.vx).toBeCloseTo(soft.vx, 9);
    expect(hard.vy).toBeCloseTo(soft.vy, 9);
    expect(hard.a).toBeCloseTo(soft.a, 9);
  });

  it("charges from a tiny hop up to a big jump, never past the cap", () => {
    const apex = (v: number) => (v * v) / (2 * GRAVITY);
    expect(apex(launchSpeed(0))).toBeLessThan(0.2);
    expect(apex(launchSpeed(0.3))).toBeGreaterThan(0.5);
    expect(apex(launchSpeed(5))).toBeCloseTo(apex(LAUNCH), 6);
    expect(apex(LAUNCH)).toBeGreaterThan(4.3);
    let prev = 0;
    for (let t = 0; t < 1; t += 0.05) {
      expect(launchSpeed(t)).toBeGreaterThanOrEqual(prev);
      prev = launchSpeed(t);
    }
  });

  it("a short tap gives a small precise hop and the same tap gives the same hop", () => {
    const heights = [0, 1].map(() => {
      const r = planted(flat, 0, 0, 0.3);
      run(r, flat, { aim: 0, hold: true }, 6);
      run(r, flat, { aim: 0, hold: false }, 1);
      let top = 0;
      for (let i = 0; i < 120 && r.mode === "air"; i++) {
        step(r, { aim: 0, hold: true }, flat, []);
        top = Math.max(top, r.y - 1);
      }
      return top;
    });
    expect(heights[0]).toBeLessThan(0.35);
    expect(heights[0]).toBe(heights[1]);
  });

  it("bounces a fixed small hop when nothing is held", () => {
    const r = createRig(0, 3);
    const ev = until(r, flat, { aim: 0, hold: false }, (e) => e.some((x) => x.kind === "hop"));
    expect(ev.find((e) => e.kind === "hop")).toMatchObject({ speed: HOP, charged: false });
    expect(r.vy).toBeCloseTo(HOP, 6);
  });

  it("never sinks into the ground while hopping in place on a cell boundary", () => {
    const c = new Climb();
    let lowest = Infinity;
    let hops = 0;
    for (let i = 0; i < 1200; i++) {
      c.tick({ aim: 0, hold: false });
      lowest = Math.min(lowest, c.rig.y - 1);
      hops += c.drain().filter((e) => e.kind === "hop").length;
    }
    expect(lowest).toBeGreaterThan(-0.01);
    expect(hops).toBeGreaterThan(15);
  });

  it("turns toward the aim at a limited rate and clamps the reach", () => {
    const r = createRig(0, 20);
    step(r, { aim: 3, hold: false }, flat, []);
    expect(r.a).toBeGreaterThan(0);
    expect(r.a).toBeLessThan(0.1);
    run(r, flat, { aim: 3, hold: false }, 120);
    expect(r.a).toBeLessThanOrEqual(REACH);
    expect(aimFromX(0)).toBe(-REACH);
    expect(aimFromX(1)).toBe(REACH);
    expect(aimFromX(0.5)).toBe(0);
  });

  it("only plants on ice when the stick is square to it", () => {
    const ice = new Terrain([{ ...floor, mat: "ice" }]);
    const square = planted(ice, 0, 0, 1);
    expect(square.mode).toBe("planted");
    const tilted = createRig(0, 1.5);
    tilted.a = 0.35;
    const ev = run(tilted, ice, { aim: 0.35, hold: true }, 120);
    expect(ev.some((e) => e.kind === "plant")).toBe(false);
  });

  it("drums throw you at a fixed speed even while holding", () => {
    const drum = new Terrain([{ ...floor, mat: "drum" }]);
    const r = createRig(0, 2);
    const ev = until(r, drum, { aim: 0.2, hold: true }, (e) => e.some((x) => x.kind === "hop"));
    expect(ev.some((e) => e.kind === "plant")).toBe(false);
    expect(Math.hypot(r.vx, r.vy)).toBeCloseTo(DRUM, 6);
  });

  it("plants on a wall only when flying into it, and slips off if held too long", () => {
    const wall = new Terrain([
      {
        points: [
          [0, -20],
          [4, -20],
          [4, 20],
          [0, 20],
        ],
        mat: "rock",
      },
    ]);
    const r = createRig(-1.5, 3);
    r.a = -0.6;
    r.vx = 6;
    r.vy = 2;
    until(r, wall, { aim: -0.6, hold: true }, () => r.mode === "planted", 120);
    expect(gripLeft(r)).toBeCloseTo(WALL_HOLD - r.hold, 6);
    const ev = run(r, wall, { aim: -0.6, hold: true }, Math.ceil(WALL_HOLD / STEP) + 2);
    expect(ev.some((e) => e.kind === "slip")).toBe(true);
    expect(r.mode).toBe("air");
    const swing = createRig(-1.2, 3);
    swing.a = 0.6;
    const swung = run(swing, wall, { aim: -0.8, hold: true }, 30);
    expect(swung.some((e) => e.kind === "plant")).toBe(false);
  });
});

describe("hopspire terrain and mountain", () => {
  it("points every edge normal out of its shape", () => {
    for (const shape of terrain.shapes) {
      expect(area(shape.points)).toBeGreaterThan(0);
      const p = shape.points;
      for (const seg of new Terrain([shape]).segs) {
        const mx = (seg.ax + seg.bx) / 2 + seg.nx * 0.01;
        const my = (seg.ay + seg.by) / 2 + seg.ny * 0.01;
        let inside = false;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++)
          if (p[i][1] > my !== p[j][1] > my && mx < ((p[j][0] - p[i][0]) * (my - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
        expect(inside).toBe(false);
      }
    }
  });

  it("has at least eight sections climbing in order up to the bell", () => {
    expect(SECTIONS.length).toBeGreaterThanOrEqual(8);
    for (let i = 1; i < SECTIONS.length; i++) expect(SECTIONS[i].from).toBeGreaterThan(SECTIONS[i - 1].from);
    expect(sectionAt(BELL[1])).toBe(SECTIONS.length - 1);
    const top = Math.max(...SHAPES.flatMap((s) => s.points.map((p) => p[1])));
    expect(BELL[1]).toBeGreaterThan(top);
  });
});

const saved = (x: number, y: number, camp: number): Saved => ({ v: 2, camp, x, y, time: 0, peak: y, started: true, done: false, attempts: blank(), falls: blank(), fallen: 0, longest: 0, trail: [], sparks: [] });

describe("hopspire lanterns", () => {
  it("every lantern stands on rock, in height order, no more than 24 m apart, below the bell", () => {
    for (let i = 1; i < CAMPS.length; i++) {
      expect(CAMPS[i].y).toBeGreaterThan(CAMPS[i - 1].y);
      expect(CAMPS[i].y - CAMPS[i - 1].y).toBeLessThanOrEqual(24);
      const [x, y] = campSpot(CAMPS[i]);
      expect(terrain.ground(x, y + 0.5, 1.5)).toBeCloseTo(y, 0);
      expect(campAt(x, y)).toBe(i);
    }
    expect(BELL[1] - CAMPS[CAMPS.length - 1].y).toBeLessThanOrEqual(24);
  });

  it("a long fall below the last lantern is caught and carried back to it, counted as a fall", () => {
    const c = new Climb(saved(26.4, 62, 4));
    const events: string[] = [];
    let carrying = 0;
    for (let i = 0; i < 2400 && !events.includes("caught"); i++) {
      c.tick({ aim: i < 60 ? 1.2 : 0, hold: false });
      if (c.catching) carrying++;
      events.push(...c.drain().map((e) => e.kind));
    }
    expect(events).toContain("catch");
    expect(events).toContain("caught");
    expect(carrying * (1 / 120)).toBeCloseTo(CATCH_TIME, 1);
    expect(c.falls.reduce((a, b) => a + b, 0)).toBe(1);
    for (let i = 0; i < 240 && c.rig.mode !== "planted"; i++) c.tick({ aim: 0, hold: true });
    expect(c.rig.mode).toBe("planted");
    expect(c.rig.fy).toBeCloseTo(CAMPS[4].y, 1);
  });

  it("a short drop to a ledge just below the lantern is not caught", () => {
    const c = new Climb(saved(-25.5, 38, 2));
    for (let i = 0; i < 600; i++) c.tick({ aim: 0, hold: true });
    expect(c.rig.fy).toBeCloseTo(34.6, 1);
    expect(c.drain().some((e) => e.kind === "catch")).toBe(false);
  });

  it("landing on a lantern's ledge lights it and saves it", () => {
    const c = new Climb(saved(-18, 18.4, 0));
    for (let i = 0; i < 240 && c.rig.mode !== "planted"; i++) c.tick({ aim: 0, hold: true });
    expect(c.camp).toBe(1);
    expect(c.drain().some((e) => e.kind === "camp")).toBe(true);
    expect(new Climb(JSON.parse(JSON.stringify(c.save()))).camp).toBe(1);
  });
});

describe("hopspire climb", () => {
  it("counts a long drop as a fall in the section it started from", () => {
    const c = new Climb(saved(-18, 38, 0));
    c.rig.x = -19;
    for (let i = 0; i < 2000 && !c.falls.some(Boolean); i++) c.tick({ aim: i < 150 ? -0.9 : 0, hold: false });
    expect(c.falls[sectionAt(38)]).toBe(1);
    expect(c.drain().some((e) => e.kind === "fall" || e.kind === "catch")).toBe(true);
  });

  it("starts the clock on the first input and saves a resumable run", () => {
    const c = new Climb();
    for (let i = 0; i < 60; i++) c.tick({ aim: 0, hold: false });
    expect(c.started).toBe(false);
    expect(c.time).toBe(0);
    for (let i = 0; i < 60; i++) c.tick({ aim: 0, hold: true });
    expect(c.started).toBe(true);
    expect(c.time).toBeGreaterThan(0.4);
    const saved = JSON.parse(JSON.stringify(c.save()));
    const back = new Climb(saved);
    expect(back.time).toBe(c.time);
    expect(back.rig.x).toBeCloseTo(c.rest[0], 6);
    expect(back.attempts).toEqual(c.attempts);
  });
});

describe("hopspire is climbable", () => {
  it("the search bot's recorded inputs climb every section and ring the bell", () => {
    const plan = JSON.parse(readFileSync(resolve(__dirname, "../playtest/hopspire/plan.json"), "utf8")) as { runs: [number, number, number][] };
    const c = new Climb();
    const seen = new Set<number>();
    for (const [aim, hold, n] of plan.runs)
      for (let i = 0; i < n; i++) {
        c.tick({ aim, hold: hold === 1 });
        seen.add(c.section);
      }
    expect(seen.size).toBe(SECTIONS.length);
    expect(c.done).toBe(true);
    expect(Math.floor(c.peak)).toBe(BELL[1]);
  });
});
