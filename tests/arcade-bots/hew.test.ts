import { expect, it } from "vitest";
import { Hew, type Side } from "../../src/worlds/arcade/games/hew/rules";
import { bench, chance, loop, report, type Skill } from "./harness";

const RATE: Record<Skill, number> = { random: 5, competent: 6, perfect: 9 };
const SLIP: Record<Skill, number> = { random: 0.5, competent: 0.02, perfect: 0.002 };

it("hew: random dies fast, competent lasts, perfect is pushed", () => {
  const b = bench((skill, rnd) => {
    const h = new Hew(rnd);
    let next = 0;
    const time = loop(1 / 60, 600, (t) => {
      if (t >= next) {
        next = t + (1 / RATE[skill]) * (0.7 + rnd() * 0.6);
        const safe: Side = h.blocks[0] !== -1 && h.blocks[1] !== -1 ? -1 : 1;
        h.chop(chance(rnd, SLIP[skill]) ? ((-safe) as Side) : safe);
      }
      h.advance(1 / 60);
      h.take();
      return h.phase !== "over";
    });
    return { time, score: h.score };
  });
  console.log(report("hew", b, "chops"));
  expect(b.random.time.median).toBeLessThan(6);
  expect(b.competent.time.median).toBeGreaterThan(20);
  expect(b.perfect.time.p90).toBeLessThan(600);
});
