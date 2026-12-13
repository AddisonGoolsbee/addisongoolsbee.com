const KEY = { left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp" };
const react = () => 230 + Math.random() * 110;

const SPOT = { left: [0.2, 0.8], right: [0.85, 0.8], up: [0.5, 0.35] };

export async function play(page, { deadline, note, shot, game, touch }) {
  const box = await game.boundingBox();
  const hit = async (side) => {
    if (!touch) return page.keyboard.press(side === "start" ? "Space" : KEY[side]);
    const [fx, fy] = SPOT[side === "start" ? "left" : side];
    await page.touchscreen.tap(box.x + box.width * fx, box.y + box.height * fy);
  };
  const runs = [];
  let last = "";
  let lastRound = "";
  let seenAt = 0;
  let fired = new Set();
  let nextAt = 0;
  const seenStages = new Set();
  await hit("start");
  while (Date.now() < deadline) {
    const [state, sides, flare, round, stage] = await Promise.all(["data-state", "data-sides", "data-flare", "data-round", "data-stage"].map((a) => game.getAttribute(a)));
    if (state !== last || round !== lastRound) {
      const [score, lives] = await Promise.all([game.getAttribute("data-score"), game.getAttribute("data-lives")]);
      note(`${state} duel ${round} stage ${stage} score ${score} lives ${lives}${state === "hit" ? ` cause ${await game.getAttribute("data-cause")}` : ""}`);
      if (!seenStages.has(stage)) seenStages.add(stage);
      if (state === "signal") {
        seenAt = Date.now();
        fired = new Set();
        nextAt = seenAt + react();
      }
      if (state === "over") {
        runs.push({ score: Number(await game.getAttribute("data-score")), duels: Number(round) });
        await page.waitForTimeout(600);
        if (runs.length <= 2) await shot(`over-${runs.length}`);
        await page.waitForTimeout(1200);
        note(`stages seen ${[...seenStages].join(", ")}`);
        await hit("start");
        await page.waitForTimeout(300);
        await hit("start");
      }
      last = state;
      lastRound = round;
    }
    if (state === "signal" && flare === "gold" && sides && Date.now() >= nextAt) {
      const side = sides.split(",").find((s) => !fired.has(s));
      if (side) {
        fired.add(side);
        await hit(side);
        nextAt = Date.now() + 90 + Math.random() * 80;
      }
    }
    await page.waitForTimeout(8);
  }
  return { runs, stages: [...seenStages] };
}
