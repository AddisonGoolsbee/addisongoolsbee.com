import { reader, wait } from "./_lib.mjs";

export default async function play(page, { until, log }) {
  const read = reader(page, "jugs");
  const canvas = page.getByTestId("jugs-canvas");
  const stats = { exhibits: 0, scores: [], moods: [], heights: [] };
  let placedHere = 0;
  while (Date.now() < until) {
    const d = await read();
    if (d.phase === "aim" && d.ready === "1") {
      const box = await canvas.boundingBox();
      if (placedHere >= 6 + Math.floor(Math.random() * 4)) {
        await page.keyboard.press("Enter");
        placedHere = 0;
        await wait(500);
        continue;
      }
      const dx = (Math.random() - 0.5) * box.width * 0.12;
      await page.mouse.move(box.x + box.width / 2 + dx * 3, box.y + box.height * 0.3, { steps: 6 });
      await wait(300);
      await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height * 0.45, { steps: 10 });
      if (Math.random() < 0.3) await page.mouse.wheel(0, 100);
      await wait(250);
      await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.45);
      placedHere++;
      await wait(900);
      continue;
    }
    if (d.score && d.phase !== "aim" && !stats.scores.includes(`${stats.exhibits}:${d.score}`)) {
      if (d.phase === "card" || d.mood) {
        stats.exhibits++;
        stats.scores.push(`${stats.exhibits}:${d.score}`);
        stats.moods.push(d.mood);
        stats.heights.push(Number(d.height));
        log({ exhibit: Number(d.score), mood: d.mood, height: Number(d.height), standing: Number(d.standing) });
        await wait(2500);
        await page.keyboard.press("Space");
      }
    }
    await wait(300);
  }
  return stats;
}
