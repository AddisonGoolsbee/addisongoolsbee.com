import { expect, it } from "vitest";
import { DX, DY, H, Snake, W, type Cell, type Dir } from "../../src/worlds/arcade/games/snake/rules";
import { bench, chance, loop, pick, report, type Rand, type Skill } from "./harness";

const DIRS: Dir[] = [0, 1, 2, 3];

function room(s: Snake, from: Cell, cap: number) {
  const seen = new Set<number>([from[1] * W + from[0]]);
  const todo: Cell[] = [from];
  while (todo.length && seen.size < cap) {
    const [x, y] = todo.pop()!;
    for (const d of DIRS) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      const k = ny * W + nx;
      if (seen.has(k) || s.blocked(nx, ny)) continue;
      seen.add(k);
      todo.push([nx, ny]);
    }
  }
  return seen.size;
}

function firstStep(s: Snake, to: Cell): Dir | null {
  const [hx, hy] = s.head;
  const from = new Map<number, Dir>();
  const q: Cell[] = [];
  for (const d of DIRS) {
    const nx = hx + DX[d];
    const ny = hy + DY[d];
    if (s.blocked(nx, ny)) continue;
    from.set(ny * W + nx, d);
    q.push([nx, ny]);
  }
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    const d0 = from.get(y * W + x)!;
    if (x === to[0] && y === to[1]) return d0;
    for (const d of DIRS) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      const k = ny * W + nx;
      if (from.has(k) || s.blocked(nx, ny, false)) continue;
      from.set(k, d0);
      q.push([nx, ny]);
    }
  }
  return null;
}

function decide(s: Snake, skill: Skill, rnd: Rand): Dir | null {
  const [hx, hy] = s.head;
  const safe = DIRS.filter((d) => !s.blocked(hx + DX[d], hy + DY[d]));
  if (skill === "random") return pick(rnd, DIRS);
  if (!safe.length) return s.dir;
  const target = s.gold && Math.abs(s.gold[0] - hx) + Math.abs(s.gold[1] - hy) < 14 ? s.gold : s.fruit;
  if (skill === "competent") {
    const dist = (d: Dir) => Math.abs(hx + DX[d] - target[0]) + Math.abs(hy + DY[d] - target[1]);
    return safe.sort((a, b) => dist(a) - dist(b))[0];
  }
  const need = Math.min(s.body.length + 2, W * H);
  const step = firstStep(s, target);
  if (step !== null && room(s, [hx + DX[step], hy + DY[step]], need) >= need) return step;
  return safe.sort((a, b) => room(s, [hx + DX[b], hy + DY[b]], need) - room(s, [hx + DX[a], hy + DY[a]], need))[0];
}

const REACT: Record<Skill, number> = { random: 0.35, competent: 0.22, perfect: 0.07 };
const SLIP: Record<Skill, number> = { random: 0, competent: 0.03, perfect: 0.002 };

export function playSnake(skill: Skill, rnd: Rand, limit = 900) {
  const s = new Snake(rnd);
  let next = 0;
  let steps = -1;
  const time = loop(1 / 60, limit, (t) => {
    if (s.phase === "ready" || s.phase === "wait") {
      const d = decide(s, skill === "random" ? "random" : skill, rnd);
      if (d !== null) s.turn(d);
    } else if (s.phase === "play" && (skill === "random" ? t >= next : s.steps !== steps && t >= next)) {
      steps = s.steps;
      next = t + (skill === "random" ? REACT.random * (0.5 + rnd()) : REACT[skill]);
      const d = chance(rnd, SLIP[skill]) ? pick(rnd, DIRS) : decide(s, skill, rnd);
      if (d !== null) s.turn(d);
    }
    s.advance(1 / 60);
    s.take();
    return s.phase !== "over";
  });
  return { time, score: s.score, level: s.level };
}

it("snake: random crashes out fast, competent lasts a while, perfect is still pushed", () => {
  const b = bench((skill, rnd) => playSnake(skill, rnd));
  console.log(report("snake", b, "points"));
  expect(b.random.time.median).toBeLessThan(15);
  expect(b.competent.time.median).toBeGreaterThan(30);
  expect(b.competent.time.median).toBeLessThan(240);
  expect(b.perfect.score.median).toBeGreaterThan(b.competent.score.median * 1.5);
  expect(b.perfect.time.p90).toBeLessThan(900);
});
