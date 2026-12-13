import { reader, wait } from "./_lib.mjs";

const KEY = ["KeyD", "KeyF", "KeyJ", "KeyK"];

export default async function play(page, { until, log }) {
  const read = reader(page, "backbeat");
  const stats = { runs: 0, scores: [], grades: [], mash: null };
  let song = 0;
  let mashed = false;
  while (Date.now() < until) {
    const d = await read();
    if (d.state === "menu") {
      for (let i = 0; i < song % 4; i++) {
        await page.keyboard.press("ArrowRight");
        await wait(250);
      }
      await page.keyboard.press("Space");
      await wait(300);
      continue;
    }
    if (d.state === "result") {
      stats.runs++;
      stats.scores.push(Number(d.score));
      stats.grades.push(d.grade);
      log({ result: Number(d.score), grade: d.grade, strays: Number(d.strays), song: d.song });
      song++;
      await wait(1500);
      await page.keyboard.press("Space");
      await wait(400);
      continue;
    }
    if (d.state !== "play") {
      await wait(30);
      continue;
    }
    if (!mashed && Number(d.score) > 0 && Math.random() < 0.002) {
      mashed = true;
      const before = { life: Number(d.life), score: Number(d.score) };
      for (let i = 0; i < 6; i++) for (const k of KEY) await page.keyboard.press(k);
      const after = await read();
      stats.mash = { before, after: { life: Number(after.life), score: Number(after.score), strays: Number(after.strays) } };
      log({ mash: stats.mash });
      continue;
    }
    for (const lane of d.due ? d.due.split(",") : []) await page.keyboard.press(KEY[Number(lane)]);
    await wait(8);
  }
  return stats;
}
