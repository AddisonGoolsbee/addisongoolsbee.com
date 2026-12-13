const human = () => 210 + Math.random() * 120;

export async function play(page, { deadline, note, shot, game }) {
  const runs = [];
  let last = "";
  let signalAt = 0;
  let pressed = false;
  await page.keyboard.press("Space");
  while (Date.now() < deadline) {
    const state = await game.getAttribute("data-state");
    if (state !== last) {
      note(`state ${state} round ${await game.getAttribute("data-round")} wins ${await game.getAttribute("data-wins")}`);
      if (state === "signal") {
        signalAt = Date.now();
        pressed = false;
      }
      if (state === "lost") {
        runs.push(Number(await game.getAttribute("data-wins")));
        if (runs.length <= 2) await shot(`lost-${runs.length}`);
        await page.waitForTimeout(1800);
        await page.keyboard.press("Space");
      }
      last = state;
    }
    if (state === "signal" && !pressed && Date.now() - signalAt > human()) {
      await page.keyboard.press("Space");
      pressed = true;
    }
    await page.waitForTimeout(16);
  }
  return { runs };
}
