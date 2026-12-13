const KEY = { left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp" };
const react = () => 230 + Math.random() * 110;

export async function play(page, { deadline, note, shot, game }) {
  const runs = [];
  let last = "";
  let lastRound = "";
  let seenAt = 0;
  let fired = new Set();
  let nextAt = 0;
  const seenStages = new Set();
  await page.keyboard.press("Space");
  while (Date.now() < deadline) {
    const [state, sides, flare, round, stage] = await Promise.all(["data-state", "data-sides", "data-flare", "data-round", "data-stage"].map((a) => game.getAttribute(a)));
    if (state !== last || round !== lastRound) {
      const [score, lives] = await Promise.all([game.getAttribute("data-score"), game.getAttribute("data-lives")]);
      note(`${state} duel ${round} stage ${stage} score ${score} lives ${lives}${state === "hit" ? ` cause ${await game.getAttribute("data-cause")}` : ""}`);
      if (!seenStages.has(stage)) {
        seenStages.add(stage);
        await page.waitForTimeout(400);
        await shot(`stage-${stage.replace(/\s+/g, "-").toLowerCase()}`);
      }
      if (state === "signal") {
        seenAt = Date.now();
        fired = new Set();
        nextAt = seenAt + react();
      }
      if (state === "hit" && runs.length < 2) await shot(`hit-${round}`);
      if (state === "over") {
        runs.push({ score: Number(await game.getAttribute("data-score")), duels: Number(round) });
        await page.waitForTimeout(600);
        if (runs.length <= 2) await shot(`over-${runs.length}`);
        await page.waitForTimeout(1200);
        await page.keyboard.press("Space");
        await page.waitForTimeout(300);
        await page.keyboard.press("Space");
      }
      last = state;
      lastRound = round;
    }
    if (state === "signal" && flare === "gold" && sides && Date.now() >= nextAt) {
      const side = sides.split(",").find((s) => !fired.has(s));
      if (side) {
        fired.add(side);
        await page.keyboard.press(KEY[side]);
        nextAt = Date.now() + 90 + Math.random() * 80;
      }
    }
    await page.waitForTimeout(8);
  }
  return { runs };
}
