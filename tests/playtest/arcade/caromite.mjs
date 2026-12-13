const MOVES = ["KeyW", "KeyD", "KeyS", "KeyA"];

export async function play(page, { deadline, note, shot, game }) {
  const box = await game.boundingBox();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4);
  await page.waitForTimeout(2500);
  await shot("legend-at-start");
  await page.keyboard.press("Space");
  let i = 0;
  let paused = false;
  while (Date.now() < deadline) {
    const state = await game.getAttribute("data-state");
    if (state === "over") {
      note(`over score ${await game.getAttribute("data-score")}`);
      await page.waitForTimeout(1500);
      await page.getByTestId("caromite-again").click();
      continue;
    }
    const key = MOVES[i % 4];
    await page.keyboard.down(key);
    await page.mouse.move(box.x + box.width * (0.3 + Math.random() * 0.4), box.y + box.height * (0.25 + Math.random() * 0.5), { steps: 4 });
    await page.mouse.down();
    await page.waitForTimeout(250);
    await page.mouse.up();
    await page.waitForTimeout(350);
    await page.keyboard.up(key);
    if (i % 6 === 3) {
      await page.keyboard.press("KeyX");
      note("laid a mine with X");
    }
    if (!paused && i === 20) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(2500);
      await shot("legend-on-pause");
      note(`paused ${await game.getAttribute("data-state")}`);
      await page.getByTestId("caromite-resume").click();
      paused = true;
    }
    i++;
  }
  return { mines: Math.floor(i / 6), score: await game.getAttribute("data-score") };
}
