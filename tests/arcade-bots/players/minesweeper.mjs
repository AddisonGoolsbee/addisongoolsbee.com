import { deduce, guess, parse } from "./minesweeper-solver.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default async function play(page, { until, log }) {
  const game = page.locator("[data-testid=minesweeper]");
  const attr = (k) => game.getAttribute(`data-${k}`);
  const stats = { boards: 0, wins: 0, losses: 0, hearts: 0, actions: 0, times: [] };
  const point = async (i, w) => {
    const [gx, gy, c] = (await attr("grid")).split(",").map(Number);
    const box = await game.boundingBox();
    const x = i % w;
    const y = Math.floor(i / w);
    return [box.x + gx + (x + 0.5) * c + (Math.random() - 0.5) * c * 0.4, box.y + gy + (y + 0.5) * c + (Math.random() - 0.5) * c * 0.4];
  };
  const click = async (i, w, button = "left") => {
    const [x, y] = await point(i, w);
    await page.mouse.move(x, y, { steps: 6 });
    await wait(60 + Math.random() * 80);
    await page.mouse.click(x, y, { button });
    stats.actions++;
  };
  if ((await attr("state")) === "menu") {
    await wait(1500);
    await page.keyboard.press("Space");
  }
  let lives = 3;
  while (Date.now() < until) {
    const state = await attr("state");
    if (state === "over" || state === "won") {
      stats.boards++;
      if (state === "won") {
        stats.wins++;
        stats.times.push(Number(await attr("time")));
      } else stats.losses++;
      log?.({ board: stats.boards, state, time: Number(await attr("time")) });
      await wait(1800);
      await page.keyboard.press("Space");
      lives = 3;
      await wait(500);
      continue;
    }
    if (state !== "play") {
      await wait(200);
      continue;
    }
    const nowLives = Number(await attr("lives"));
    if (nowLives < lives) stats.hearts += lives - nowLives;
    lives = nowLives;
    const view = parse(await attr("board"));
    const mines = Number(await attr("mines"));
    const d = deduce(view, true);
    await wait(250 + Math.random() * 300);
    if (d.chords.length) await click(d.chords[0], view.w);
    else if (d.mines.length) await click(d.mines[0], view.w, "right");
    else if (d.safe.length) await click(d.safe[0], view.w);
    else {
      const flagged = view.cells.filter((c) => c === "F" || c === "*").length;
      const g = guess(view, mines - flagged, Math.random, true);
      if (g < 0) continue;
      await wait(500 + Math.random() * 500);
      await click(g, view.w);
    }
  }
  return stats;
}
