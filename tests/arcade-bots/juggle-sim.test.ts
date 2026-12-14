import { test } from "vitest";
import { ballRadius } from "../../src/features/juggle/area";
import { Juggle, rng } from "../../src/features/juggle/engine";

type Player = { name: string; react: number; aim: number; timing: number };
type Layout = { name: string; w: number; h: number; finger: boolean };
type Run = { newestDropped: boolean; ballsAtDrop: number; juggles: number; ballsAt3: number; twoBallSeconds: number; droppedNearAdd: boolean; dropped: boolean };

const PLAYERS: Player[] = [
  { name: "casual", react: 0.3, aim: 0.45, timing: 0.07 },
  { name: "good", react: 0.25, aim: 0.15, timing: 0.03 },
];
const LAYOUTS: Layout[] = [
  { name: "desktop 589x900", w: 589, h: 900, finger: false },
  { name: "phone 390x844", w: 390, h: 844, finger: true },
];
const LIMIT = 180;
const RUNS = Number(process.env.RUNS ?? 200);

function gauss(rand: () => number) {
  return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
}

function play(p: Player, l: Layout, seed: number): Run {
  const area = { w: l.w, h: l.h, wall: () => l.w };
  const r = ballRadius(area, l.finger);
  const game = new Juggle(area, r, seed, l.w / 2);
  const rand = rng(seed * 7919 + 1);
  const g = game.g;
  let cursor = { x: l.w / 2, y: l.h / 2 };
  let lastAdd = 0;
  let droppedId = -1;
  let twoSince = -1;
  let twoBallSeconds = 0;
  const count = () => game.balls.length;
  const runTo = (t: number) => {
    while (game.time < t && game.phase === "playing") {
      game.advance(1 / 120);
      for (const e of game.drain()) {
        if (e.kind === "drop") droppedId = e.ball.id;
        if (e.kind !== "add") continue;
        lastAdd = game.time;
        if (count() === 2) twoSince = game.time;
        if (count() === 3) twoBallSeconds = game.time - twoSince;
      }
    }
  };
  const toBottom = (b: { y: number; vy: number; r: number }) => {
    const d = l.h + b.r - b.y;
    return (-b.vy + Math.sqrt(b.vy * b.vy + 2 * g * d)) / g;
  };
  let ballsAt3 = 1;
  while (game.phase === "playing" && game.time < LIMIT) {
    const t0 = game.time;
    const live = game.balls.filter((b) => !b.gone && !b.loose && b.vy >= 0);
    const target = live.sort((a, b) => toBottom(a) - toBottom(b))[0];
    if (!target || (target.y < l.h * 0.35 && toBottom(target) > 1.4)) {
      runTo(t0 + 0.05);
      continue;
    }
    const react = p.react + gauss(rand) * 0.04;
    const guessT = react + 0.15;
    const gx = target.x + target.vx * guessT;
    const gy = target.y + target.vy * guessT + 0.5 * g * guessT * guessT;
    const move = 0.05 + 0.1 * Math.log2(1 + Math.hypot(gx - cursor.x, gy - cursor.y) / (2 * r));
    const dt = Math.max(0.05, react + move);
    const vy = target.vy + g * dt;
    const te = gauss(rand) * p.timing;
    const aimX = target.x + target.vx * dt + gauss(rand) * p.aim * r + target.vx * te;
    const aimY = target.y + target.vy * dt + 0.5 * g * dt * dt + gauss(rand) * p.aim * r + vy * te;
    runTo(t0 + dt);
    if (game.phase !== "playing") break;
    game.hit(aimX, aimY);
    runTo(game.time);
    cursor = { x: aimX, y: aimY };
    if (game.time <= LIMIT) ballsAt3 = count();
  }
  const dropped = game.phase !== "playing";
  if (count() === 2) twoBallSeconds = game.time - twoSince;
  return { newestDropped: droppedId === count() - 1, ballsAtDrop: count(), juggles: game.juggles, ballsAt3, twoBallSeconds, dropped, droppedNearAdd: dropped && count() > 1 && game.time - lastAdd < 3.5 };
}

const pct = (xs: unknown[], f: (x: never) => boolean) => `${Math.round((100 * xs.filter(f as never).length) / xs.length)}%`;
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

function summary(runs: Run[]) {
  const js = runs.map((x) => x.juggles);
  const balls = (n: number) => pct(runs, (x: Run) => x.ballsAt3 >= n);
  const drops = runs.filter((x) => x.dropped);
  const reached2 = runs.filter((x) => x.twoBallSeconds > 0);
  return [
    `median ${median(js)} juggles`,
    `>=25 ${pct(js, (x: number) => x >= 25)}`,
    `balls by 3 min: >=3 ${balls(3)} >=4 ${balls(4)} >=5 ${balls(5)}`,
    `median at 2 balls ${reached2.length ? Math.round(median(reached2.map((x) => x.twoBallSeconds))) : "-"} s`,
    `newest ball dropped ${drops.length ? pct(drops.filter((x) => x.droppedNearAdd), (x: Run) => x.newestDropped) : "-"} of near-add drops`,
    `drops by balls ${[2, 3, 4, 5, 6].map((n) => `${n}:${drops.filter((x) => x.ballsAtDrop === n).length}`).join(" ")}`,
    `drops within 3.5 s of a new ball ${drops.length ? pct(drops, (x: Run) => x.droppedNearAdd) : "-"} of drops`,
  ].join(", ");
}

test.skipIf(!process.env.JUGGLE_SIM)("juggle difficulty sim", () => {
  const out: string[] = [];
  for (const l of LAYOUTS)
    for (const p of PLAYERS) {
      const runs = Array.from({ length: RUNS }, (_, i) => play(p, l, i + 1));
      out.push(`${l.name.padEnd(17)}${p.name.padEnd(8)}${summary(runs)}`);
    }
  console.log("\n" + out.join("\n"));
}, 600_000);
