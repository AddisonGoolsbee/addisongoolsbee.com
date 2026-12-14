import { reader, wait } from "./_lib.mjs";

const W = 24;
const H = 18;
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const KEY = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"];
const cells = (s) => (s ? s.split(";").map((c) => c.split(",").map(Number)) : []);

function choose(d) {
  const body = cells(d.body);
  const rocks = cells(d.rocks);
  const [hx, hy] = body[0];
  const blocked = new Set([...body.slice(0, -1), ...rocks].map(([x, y]) => y * W + x));
  const free = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !blocked.has(y * W + x);
  const room = (x0, y0) => {
    const seen = new Set([y0 * W + x0]);
    const todo = [[x0, y0]];
    while (todo.length && seen.size < body.length + 4) {
      const [x, y] = todo.pop();
      for (let k = 0; k < 4; k++) {
        const nx = x + DX[k], ny = y + DY[k];
        if (free(nx, ny) && !seen.has(ny * W + nx)) {
          seen.add(ny * W + nx);
          todo.push([nx, ny]);
        }
      }
    }
    return seen.size;
  };
  const target = d.gold ? d.gold.split(",").map(Number) : d.fruit.split(",").map(Number);
  const opts = [0, 1, 2, 3].filter((k) => free(hx + DX[k], hy + DY[k]));
  if (!opts.length) return Number(d.dir);
  const need = body.length + 2;
  const score = (k) => {
    const nx = hx + DX[k], ny = hy + DY[k];
    const r = room(nx, ny);
    return (r >= Math.min(need, body.length + 4) ? 0 : 1000) + Math.abs(nx - target[0]) + Math.abs(ny - target[1]);
  };
  return opts.sort((a, b) => score(a) - score(b))[0];
}

export default async function play(page, { until, log }) {
  const read = reader(page, "snake");
  const stats = { runs: 0, scores: [], crashes: 0 };
  let lives = 3;
  while (Date.now() < until) {
    const d = await read();
    if (d.state === "over") {
      stats.runs++;
      stats.scores.push(Number(d.score));
      log({ over: Number(d.score), level: Number(d.level) });
      await wait(1500);
      await page.keyboard.press("Space");
      lives = 3;
      await wait(300);
      continue;
    }
    if (Number(d.lives) < lives) {
      stats.crashes++;
      lives = Number(d.lives);
      log({ crash: lives, score: Number(d.score) });
      await wait(500);
    }
    if (d.state === "stun") {
      await wait(80);
      continue;
    }
    const k = choose(d);
    if (k !== Number(d.dir) || d.state === "ready" || d.state === "wait") await page.keyboard.press(KEY[k]);
    await wait(55 + Math.random() * 60);
  }
  return stats;
}
