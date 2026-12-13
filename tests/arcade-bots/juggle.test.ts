import { expect, it } from "vitest";
import { Juggle } from "../../src/worlds/arcade/games/juggle/engine";
import { bench, report, type Rand, type Skill } from "./harness";

const SIGMA: Record<Skill, number> = { random: 0, competent: 0.035, perfect: 0.012 };
const gauss = (rnd: Rand) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

it("juggle: random drops at once, competent keeps a few balls up, perfect lasts longest", () => {
  const dt = 1 / 240;
  const b = bench((skill, rnd) => {
    const j = new Juggle(rnd);
    j.press(1);
    const planned = new Map<number, number>();
    let next = 0.3 + rnd();
    let t = 0;
    for (; t < 900 && j.phase !== "over"; t += dt) {
      j.advance(dt);
      j.drain();
      if (j.phase === "ready") j.press(1);
      if (skill === "random") {
        if (j.time >= next) {
          j.press(rnd() < 0.5 ? 0 : 1);
          next = j.time + 0.2 + rnd() * 0.6;
        }
        continue;
      }
      for (const ball of j.balls) {
        if (ball.mode !== "flying" || ball.grabbedAt !== null) continue;
        const key = ball.id * 100000 + Math.round(ball.arrive * 1000);
        if (!planned.has(key)) planned.set(key, ball.arrive + gauss(rnd) * SIGMA[skill]);
        if (j.time >= planned.get(key)! && j.time - dt < planned.get(key)!) j.press(ball.hand);
      }
    }
    return { time: t, score: j.score };
  });
  console.log(report("juggle", b, "points"));
  expect(b.random.time.median).toBeLessThan(10);
  expect(b.competent.time.median).toBeGreaterThan(20);
  expect(b.perfect.time.median).toBeGreaterThan(b.competent.time.median);
});
