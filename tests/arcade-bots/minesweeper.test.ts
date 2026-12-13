import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { Field, sizeOf, type SizeId } from "../../src/worlds/arcade/games/minesweeper/rules";
import { bench, chance, report, spread, SKILLS, type Bench, type Rand, type Skill } from "./harness";
import { deduce, guess, parse } from "./players/minesweeper-solver.mjs";

const STEP: Record<Skill, number> = { random: 0.5, competent: 0.6, perfect: 0.25 };
const CAP = 900;

function play(size: SizeId, skill: Skill, rnd: Rand) {
  const f = new Field(sizeOf(size), rnd);
  const hiddenOf = (cells: string[]) => cells.flatMap((c, i) => (c === "#" ? [i] : []));
  while (f.phase === "ready" || f.phase === "play") {
    const wait = STEP[skill] * (0.6 + rnd() * 0.8);
    f.advance(wait);
    if (f.time >= CAP) break;
    const view = parse(f.board());
    if (skill === "random") {
      f.reveal(guess(view, 0, rnd, false));
      continue;
    }
    const d = deduce(view, skill === "perfect");
    if (skill === "perfect" && d.chords.length) {
      f.chord(d.chords[0]);
      continue;
    }
    if (d.mines.length) {
      f.flag(d.mines[0]);
      continue;
    }
    if (d.safe.length) {
      const hidden = hiddenOf(view.cells);
      f.reveal(chance(rnd, 0.03) ? hidden[Math.floor(rnd() * hidden.length)] : d.safe[0]);
      continue;
    }
    f.reveal(guess(view, f.mines - f.flags, rnd, skill === "perfect"));
  }
  let open = 0;
  for (const s of f.state) if (s === 1) open++;
  return { won: f.phase === "won", time: Math.min(CAP, f.time), cleared: (100 * open) / (f.w * f.h - f.mines), score: f.score };
}

function run(size: SizeId) {
  const wins: Record<Skill, number[]> = { random: [], competent: [], perfect: [] };
  const b = bench((skill, rnd) => {
    const r = play(size, skill, rnd);
    if (r.won) wins[skill].push(r.score);
    return { time: r.time, score: r.cleared };
  });
  return { b, wins };
}

const winLines = (size: string, b: Bench, wins: Record<Skill, number[]>) =>
  SKILLS.map((s) => {
    const rate = Math.round((100 * wins[s].length) / b[s].runs);
    const t = wins[s].length ? spread(wins[s]) : null;
    return `| ${size} | ${s} | ${rate}% | ${t ? `${t.p10} s / ${t.median} s / ${t.p90} s` : "none"} |`;
  }).join("\n");

it("minesweeper: random blows up fast, competent clears Small, perfect clears Medium faster", () => {
  const small = run("small");
  const medium = run("medium");
  const md = report("minesweeper", medium.b, "% of safe squares cleared (Medium)");
  const extra = `\n| board | bot | wins | winning time p10 / median / p90 (s, with penalties) |\n|---|---|---|---|\n${winLines("Small", small.b, small.wins)}\n${winLines("Medium", medium.b, medium.wins)}\n`;
  appendFileSync(join(process.cwd(), "test-results", "arcade-bots", "minesweeper.md"), extra);
  console.log(md + extra);
  expect(medium.wins.random.length / 200).toBeLessThan(0.02);
  expect(medium.b.random.time.median).toBeLessThan(30);
  expect(small.wins.competent.length / 200).toBeGreaterThan(0.6);
  expect(medium.wins.perfect.length).toBeGreaterThan(medium.wins.competent.length);
  expect(spread(medium.wins.perfect).median).toBeLessThan(spread(medium.wins.competent).median);
});
