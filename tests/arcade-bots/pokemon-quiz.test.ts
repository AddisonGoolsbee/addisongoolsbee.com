import { expect, it } from "vitest";
import { NAMES } from "../../src/worlds/arcade/games/pokemon-quiz/names";
import { generationOf, Quiz } from "../../src/worlds/arcade/games/pokemon-quiz/rules";
import { bench, chance, pick, report, type Rand, type Skill } from "./harness";

const KNOW: Record<Skill, number[]> = {
  random: [0, 0, 0, 0, 0, 0, 0],
  competent: [0.95, 0.85, 0.75, 0.65, 0.55, 0.47, 0.4],
  perfect: [0.995, 0.995, 0.995, 0.995, 0.995, 0.995, 0.995],
};
const PACE: Record<Skill, number> = { random: 3, competent: 6, perfect: 3 };
const TYPO: Record<Skill, number> = { random: 0, competent: 0.03, perfect: 0.005 };
const LIMIT = 3 * 3600;

const typeIn = (q: Quiz, word: string) => {
  let v = "";
  for (const ch of word) {
    v += ch;
    const verdict = q.check(v, false);
    if (verdict !== "typing") return verdict;
  }
  return q.check(v, true);
};

const blur = (word: string, rnd: Rand) => {
  const i = Math.floor(rnd() * Math.min(5, word.length));
  return word.slice(0, i) + "qx"[Math.floor(rnd() * 2)] + word.slice(i + 1);
};

function run(skill: Skill, rnd: Rand) {
  const q = new Quiz();
  q.start();
  let time = 0;
  while (q.phase === "play" && time < LIMIT) {
    time += PACE[skill] * (0.6 + rnd() * 0.8);
    const set = q.answers;
    if (skill === "random") {
      typeIn(q, pick(rnd, NAMES).name);
      continue;
    }
    const knows = set.some(() => chance(rnd, KNOW[skill][generationOf(q.number) - 1]));
    if (!knows) {
      if (q.canHint() && chance(rnd, 0.5)) {
        while (q.askHint()) time += 1;
        typeIn(q, q.hint);
      } else typeIn(q, pick(rnd, NAMES.slice(q.index, q.index + 40)).name);
      continue;
    }
    const name = NAMES[pick(rnd, set)].name;
    if (chance(rnd, TYPO[skill])) {
      typeIn(q, blur(name, rnd));
      time += 2;
    }
    typeIn(q, name);
  }
  return { time, score: q.named };
}

it("name all 809: random is out at once, competent gets into the hundreds, near perfect finishes and is pushed by the clock", () => {
  const b = bench(run);
  console.log(report("pokemon-quiz", b, "named"));
  expect(b.random.score.p90).toBeLessThanOrEqual(3);
  expect(b.random.time.median).toBeLessThan(15);
  expect(b.competent.score.median).toBeGreaterThanOrEqual(100);
  expect(b.competent.score.median).toBeLessThan(809);
  expect(b.perfect.score.median).toBe(809);
  expect(b.perfect.time.median).toBeGreaterThan(15 * 60);
});
