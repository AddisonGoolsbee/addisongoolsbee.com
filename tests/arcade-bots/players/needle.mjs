import { reader, wait } from "./_lib.mjs";

export default async function play(page, { until, log }) {
  const read = reader(page, "needle");
  const stats = { runs: 0, scores: [], misses: 0 };
  let lives = 3;
  await page.keyboard.press("Space");
  let prev = null;
  while (Date.now() < until) {
    const d = await read();
    if (d.state === "over") {
      stats.runs++;
      stats.scores.push(Number(d.score));
      log({ over: Number(d.score), level: Number(d.level) });
      await wait(1500);
      await page.keyboard.press("Space");
      await wait(300);
      await page.keyboard.press("Space");
      lives = 3;
      prev = null;
      continue;
    }
    if (Number(d.lives) < lives) {
      stats.misses++;
      lives = Number(d.lives);
      log({ miss: lives, level: Number(d.level) });
    }
    if (d.state !== "swing") {
      prev = null;
      await wait(20);
      continue;
    }
    const a = Number(d.angle);
    const c = Number(d.center);
    if (prev !== null) {
      const v = a - prev;
      const ahead = a + v * 1.5;
      if ((a - c) * (ahead - c) <= 0 || Math.abs(a - c) < Number(d.half) * 0.4) await page.keyboard.press("Space");
    }
    prev = a;
  }
  return stats;
}
