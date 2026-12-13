import { reader, wait } from "./_lib.mjs";

const KEY = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];

export default async function play(page, { until, log }) {
  const read = reader(page, "echo");
  const stats = { runs: 0, scores: [], hurts: 0, maxBells: 2 };
  let lives = 3;
  await page.keyboard.press("Space");
  while (Date.now() < until) {
    const d = await read();
    stats.maxBells = Math.max(stats.maxBells, Number(d.bells));
    if (d.state === "over") {
      stats.runs++;
      stats.scores.push(Number(d.score));
      log({ over: Number(d.score), bells: Number(d.bells) });
      await wait(1500);
      await page.keyboard.press("Space");
      await wait(200);
      await page.keyboard.press("Space");
      lives = 3;
      continue;
    }
    if (Number(d.lives) < lives) {
      stats.hurts++;
      lives = Number(d.lives);
      log({ hurt: lives, length: Number(d.length) });
    }
    if (d.state !== "input") {
      await wait(60);
      continue;
    }
    const seq = d.seq;
    const slipAt = Math.random() < Math.min(0.9, Math.max(0, seq.length - 6) * 0.08) ? Math.floor(Math.random() * seq.length) : -1;
    for (let i = Number(d.typed); i < seq.length; i++) {
      const side = i === slipAt ? (Number(seq[i]) + 1) % Number(d.bells) : Number(seq[i]);
      await page.keyboard.press(KEY[side]);
      if (i === slipAt) break;
      await wait(220 + Math.random() * 160);
    }
    await wait(200);
  }
  return stats;
}
