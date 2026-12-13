import { expect, it } from "vitest";
import { Needle } from "../../src/worlds/arcade/games/needle/rules";
import { bench, loop, report, type Rand, type Skill } from "./harness";

const SIGMA: Record<Skill, number> = { random: 0, competent: 0.03, perfect: 0.011 };
const gauss = (rnd: Rand) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

it("needle: random misses out fast, competent climbs a while, perfect is pushed by the shrinking gap", () => {
  const dt = 1 / 240;
  const b = bench((skill, rnd) => {
    const n = new Needle(rnd);
    n.stop();
    let at = 0.4 + rnd() * 0.8;
    let prev = n.angle;
    let late: number | null = null;
    const time = loop(dt, 900, (t) => {
      n.advance(dt);
      n.take();
      if (n.phase === "over") return false;
      if (n.phase !== "swing") {
        late = null;
        prev = n.angle;
        return true;
      }
      if (skill === "random") {
        if (t >= at) {
          n.stop();
          at = t + 0.5 + rnd() * 1.2;
        }
        return true;
      }
      late ??= gauss(rnd) * SIGMA[skill];
      const v = (n.angle - prev) / dt;
      const mark = n.center + late * v;
      if (v !== 0 && (prev - mark) * (n.angle - mark) <= 0) n.stop();
      prev = n.angle;
      return true;
    });
    return { time, score: n.score };
  });
  console.log(report("needle", b, "points"));
  expect(b.random.time.median).toBeLessThan(10);
  expect(b.competent.time.median).toBeGreaterThan(b.random.time.median * 2);
  expect(b.perfect.score.median).toBeGreaterThan(b.competent.score.median);
});
