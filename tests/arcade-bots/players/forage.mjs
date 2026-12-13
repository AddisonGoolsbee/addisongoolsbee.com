import { reader, wait } from "./_lib.mjs";

export default async function play(page, { until, log }) {
  const read = reader(page, "forage");
  const stage = page.getByTestId("arcade-stage");
  const stats = { entered: 0, clicks: 0, phases: [] };
  let lastPhase = "";
  while (Date.now() < until) {
    const d = await read();
    const enter = page.getByTestId("forage-enter");
    const phase = (await enter.isVisible().catch(() => false)) ? "guide" : "play";
    if (phase !== lastPhase) {
      stats.phases.push(phase);
      lastPhase = phase;
      log({ phase, paused: d.paused });
    }
    if (phase === "guide") {
      await enter.click();
      stats.entered++;
      await wait(800);
      continue;
    }
    const box = await stage.boundingBox();
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.keyboard.down("KeyW");
    for (let i = 0; i < 12; i++) {
      await page.mouse.move(cx + (Math.random() - 0.5) * 120, cy + (Math.random() - 0.5) * 30, { steps: 4 });
      await wait(120);
    }
    await page.keyboard.up("KeyW");
    await page.mouse.click(cx, cy);
    stats.clicks++;
    await wait(400);
  }
  return stats;
}
