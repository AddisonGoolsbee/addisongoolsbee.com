export async function play(page, { deadline, note, shot, game }) {
  const runs = [];
  let last = "";
  let side = 0;
  await page.keyboard.press("ArrowLeft");
  while (Date.now() < deadline) {
    const state = await game.getAttribute("data-state");
    if (state !== last) {
      note(`${state} heat ${await game.getAttribute("data-heat")} me ${await game.getAttribute("data-me")} rival ${await game.getAttribute("data-rival")}`);
      if (state === "lost") {
        runs.push(Number(await game.getAttribute("data-wins")));
        if (runs.length <= 2) await shot(`lost-${runs.length}`);
        await page.waitForTimeout(2000);
        await page.keyboard.press("ArrowLeft");
        await page.waitForTimeout(400);
        await page.keyboard.press("ArrowLeft");
      }
      last = state;
    }
    if (state === "race") {
      if (Math.random() > 0.05) side ^= 1;
      await page.keyboard.press(side ? "ArrowRight" : "ArrowLeft");
      await page.waitForTimeout(95 + Math.random() * 60);
    } else await page.waitForTimeout(16);
  }
  return { runs };
}
