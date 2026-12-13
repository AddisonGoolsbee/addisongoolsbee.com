import { expect, it } from "vitest";
import { Echo } from "../../src/worlds/arcade/games/echo/rules";
import { bench, chance, loop, report, type Skill } from "./harness";

const REACT: Record<Skill, number> = { random: 0.3, competent: 0.38, perfect: 0.2 };
const slip = (skill: Skill, length: number) => (skill === "competent" ? 0.008 + Math.max(0, length - 5) * 0.011 : 0.002 + Math.max(0, length - 12) * 0.004);

it("echo: random fails at once, competent reaches a third or fourth bell, perfect is pushed by speed and length", () => {
  const b = bench((skill, rnd) => {
    const e = new Echo(rnd);
    e.press(0);
    let next = 0;
    const time = loop(1 / 60, 900, (t) => {
      e.advance(1 / 60);
      e.take();
      if (e.phase === "input" && t >= next) {
        next = t + REACT[skill] * (0.7 + rnd() * 0.6);
        const want = e.seq[e.typed];
        const side = skill === "random" || chance(rnd, slip(skill, e.seq.length)) ? Math.floor(rnd() * e.bells) : want;
        e.press(side);
      }
      return e.phase !== "over";
    });
    return { time, score: e.score };
  });
  console.log(report("echo", b, "notes"));
  expect(b.random.score.median).toBeLessThanOrEqual(3);
  expect(b.competent.score.median).toBeGreaterThanOrEqual(8);
  expect(b.perfect.score.median).toBeGreaterThan(b.competent.score.median);
  expect(b.perfect.time.p90).toBeLessThan(900);
});
