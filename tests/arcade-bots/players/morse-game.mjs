import { reader, wait } from "./_lib.mjs";

export default async function play(page, { until, log }) {
  const read = reader(page, "morse-game");
  const stats = { runs: 0, scores: [], hurts: 0 };
  let lives = 3;
  await page.keyboard.press("z");
  while (Date.now() < until) {
    const d = await read();
    if (d.state === "over") {
      stats.runs++;
      stats.scores.push(Number(d.score));
      log({ over: Number(d.score) });
      await wait(1500);
      await page.keyboard.press("Space");
      await wait(300);
      await page.keyboard.press("z");
      lives = 3;
      continue;
    }
    if (Number(d.lives) < lives) {
      stats.hurts++;
      lives = Number(d.lives);
      log({ hurt: lives, score: Number(d.score) });
    }
    if (d.state !== "play" || !d.code || d.marks) {
      await wait(60);
      continue;
    }
    await wait(250 + Math.random() * 200);
    for (const c of d.code) {
      const slip = Math.random() < 0.05;
      await page.keyboard.press((c === ".") !== slip ? "z" : "x");
      await wait(170 + Math.random() * 70);
    }
    await wait(650);
  }
  return stats;
}
