import { expect, it } from "vitest";
import { CODE, Morse, type Mark } from "../../src/worlds/arcade/games/morse-game/rules";
import { bench, chance, loop, report, type Rand, type Skill } from "./harness";

const SPACE: Record<Skill, [number, number]> = { random: [0.1, 0.4], competent: [0.18, 0.3], perfect: [0.12, 0.12] };
const REACT: Record<Skill, number> = { random: 0, competent: 0.35, perfect: 0.18 };
const SLIP: Record<Skill, number> = { random: 0, competent: 0.04, perfect: 0.005 };
const flip = (m: Mark): Mark => (m === "." ? "-" : ".");

export function playMorse(skill: Skill, rnd: Rand, limit = 900) {
  const m = new Morse(rnd);
  m.start();
  let target = -1;
  let plan = "";
  let next = 0;
  const time = loop(1 / 60, limit, (t) => {
    m.advance(1 / 60);
    m.take();
    if (m.phase !== "play") return false;
    if (skill === "random") {
      if (t >= next) {
        m.mark(rnd() < 0.5 ? "." : "-");
        next = t + SPACE.random[0] + rnd() * (SPACE.random[1] - SPACE.random[0]);
      }
      return true;
    }
    const f = m.front;
    if (!f) return true;
    if (f.id !== target || (m.marks === "" && plan === "" && t >= next)) {
      if (f.id !== target || m.marks === "") {
        target = f.id;
        plan = CODE[f.ch];
        next = Math.max(next, t + REACT[skill] * (0.7 + rnd() * 0.6));
      }
    }
    if (plan && t >= next) {
      const want = plan[0] as Mark;
      plan = plan.slice(1);
      m.mark(chance(rnd, SLIP[skill]) ? flip(want) : want);
      const [lo, hi] = SPACE[skill];
      next = t + lo + rnd() * (hi - lo);
      if (!plan) next = t + 0.6;
    }
    return true;
  });
  return { time, score: m.score };
}

it("morse: random keys nothing right, competent lasts past a minute and a half, the ramp still beats perfect", () => {
  const b = bench((skill, rnd) => playMorse(skill, rnd));
  console.log(report("morse-game", b, "letters"));
  expect(b.random.score.median).toBeLessThanOrEqual(1);
  expect(b.random.time.p90).toBeLessThan(60);
  expect(b.competent.time.median).toBeGreaterThan(90);
  expect(b.perfect.time.median).toBeGreaterThan(b.competent.time.median);
  expect(b.perfect.time.p90).toBeLessThan(900);
});
