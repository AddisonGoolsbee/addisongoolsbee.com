import { describe, expect, it } from "vitest";
import { createBot } from "../../src/worlds/arcade/games/tiltglobe/bot";
import { create, step, take, STEP, type Sim } from "../../src/worlds/arcade/games/tiltglobe/sim";
import { BALL } from "../../src/worlds/arcade/games/tiltglobe/track";
import { tracks } from "../../src/worlds/arcade/games/tiltglobe/tracks";
import { dist, len, madd } from "../../src/worlds/arcade/games/tiltglobe/vec";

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

const sane = (s: Sim) => [...s.p, ...s.v, ...s.q, ...s.tilt, ...s.saws.map((w) => w.th)].every(Number.isFinite);

function offTrack(s: Sim) {
  let best = Infinity;
  for (const n of s.track.nodes) best = Math.min(best, dist(s.p, madd(n.p, n.n, BALL)));
  return best;
}

describe("tiltglobe fuzz", () => {
  for (const [index, track] of tracks().entries())
    for (const seed of [1, 2])
      it(`${track.name} seed ${seed}: random tilts, flicks and resets for four minutes never break the ball, and a player can always carry on`, () => {
        const rnd = seeded(seed * 31 + index);
        let sim = create(track);
        let finishes = 0;
        let falls = 0;
        let simulated = 0;
        const again = () => {
          finishes++;
          falls += sim.falls;
          simulated += sim.t;
          sim = create(track);
        };
        let x = 0;
        let y = 0;
        let hold = 0;
        let still = 0;
        let worstStill = 0;
        let farthest = 0;
        let recoveries = 0;
        for (let minute = 0; minute < 4; minute++) {
          for (let i = 0; i < 60 / STEP; i++) {
            hold -= STEP;
            if (hold <= 0) {
              hold = rnd() < 0.2 ? rnd() * 0.08 : rnd() * 1.2;
              const m = rnd() < 0.3 ? 1 : rnd();
              const a = rnd() * Math.PI * 2;
              x = Math.cos(a) * m;
              y = Math.sin(a) * m;
            }
            step(sim, { x, y, back: rnd() < 0.0004 });
            take(sim);
            expect(sane(sim), `${sim.t.toFixed(2)} s`).toBe(true);
            farthest = Math.max(farthest, len(sim.p));
            expect(len(sim.p), `${sim.t.toFixed(2)} s`).toBeLessThanOrEqual(track.radius - BALL + 0.02);
            if (i % 12 === 0) {
              const resting = len(sim.v) < 0.05 && offTrack(sim) > 1.0;
              still = resting ? still + 12 * STEP : 0;
              worstStill = Math.max(worstStill, still);
            }
            if (sim.done) again();
          }
          expect(worstStill, "resting off the track").toBeLessThan(3);
          const from = sim.cp;
          const bot = createBot("perfect", seeded(seed + minute), track);
          const until = sim.t + 60;
          while (!sim.done && sim.cp === from && sim.t < until) {
            step(sim, bot.input(sim));
            take(sim);
            expect(sane(sim)).toBe(true);
          }
          expect(sim.done || sim.cp > from, `after minute ${minute + 1} at gate ${from}`).toBe(true);
          recoveries++;
          if (sim.done) again();
        }
        falls += sim.falls;
        simulated += sim.t;
        console.log(`${track.name} seed ${seed}: ${simulated.toFixed(0)} s simulated over ${finishes + 1} runs (${finishes} reached the cup), ${falls} falls, ${recoveries} hand-overs all carried on, farthest from the centre ${farthest.toFixed(2)} of ${track.radius}, longest rest off the track ${worstStill.toFixed(1)} s`);
      });
});
