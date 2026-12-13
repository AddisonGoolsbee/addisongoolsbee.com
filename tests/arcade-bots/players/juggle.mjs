import { reader, wait } from "./_lib.mjs";

export default async function play(page, { until, log }) {
  const read = reader(page, "juggle");
  const stats = { runs: 0, scores: [], misses: [] };
  await page.keyboard.press("ArrowLeft");
  let last = { left: 0, right: 0 };
  while (Date.now() < until) {
    const d = await read();
    if (d.state === "over" || d.state === "dropped") {
      if (d.state === "over") {
        stats.runs++;
        stats.scores.push(Number(d.score));
        stats.misses.push(d.miss);
        log({ over: Number(d.score), balls: Number(d.balls), miss: d.miss });
        await wait(1800);
        await page.getByTestId("juggle-restart").click().catch(() => {});
        await wait(400);
        await page.keyboard.press("ArrowLeft");
      }
      await wait(100);
      continue;
    }
    if (d.state === "ready") {
      await wait(900);
      await page.keyboard.press("ArrowRight");
      continue;
    }
    const now = Date.now();
    for (const side of (d.zone || "").split(" ").filter(Boolean)) {
      if (now - last[side] < 180) continue;
      last[side] = now;
      await page.keyboard.press(side === "left" ? "ArrowLeft" : "ArrowRight");
    }
    await wait(10);
  }
  return stats;
}
