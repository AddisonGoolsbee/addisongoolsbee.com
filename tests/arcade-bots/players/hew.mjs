import { reader, wait } from "./_lib.mjs";

export default async function play(page, { until, log }) {
  const read = reader(page, "hew");
  const stats = { runs: 0, scores: [], hurts: 0 };
  let lives = 3;
  while (Date.now() < until) {
    const d = await read();
    if (d.state === "over") {
      stats.runs++;
      stats.scores.push(Number(d.score));
      log({ over: Number(d.score), cause: d.cause });
      await wait(1600);
      await page.keyboard.press("ArrowLeft");
      lives = 3;
      await wait(300);
      continue;
    }
    if (Number(d.lives) < lives) {
      stats.hurts++;
      lives = Number(d.lives);
      log({ hurt: lives, score: Number(d.score) });
    }
    const [low, next] = d.next.split(",").map(Number);
    const safe = low !== -1 && next !== -1 ? "ArrowLeft" : "ArrowRight";
    const slip = Math.random() < 0.03;
    await page.keyboard.press(slip ? (safe === "ArrowLeft" ? "ArrowRight" : "ArrowLeft") : safe);
    await wait(110 + Math.random() * 90);
  }
  return stats;
}
