import { deduce, guess, parse } from "./minesweeper-solver.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default async function play(page, { until, log }) {
  const game = page.locator("[data-testid=minesweeper]");
  const read = () => game.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { ...el.dataset, left: r.left, top: r.top };
  });
  const attr = async (k) => (await read())[k];
  const stats = { boards: 0, wins: 0, losses: 0, hearts: 0, actions: 0, times: [] };
  let d = null;
  const point = (i, w) => {
    const [gx, gy, c] = d.grid.split(",").map(Number);
    const x = i % w;
    const y = Math.floor(i / w);
    return [d.left + gx + (x + 0.5) * c + (Math.random() - 0.5) * c * 0.4, d.top + gy + (y + 0.5) * c + (Math.random() - 0.5) * c * 0.4];
  };
  const click = async (i, w, button = "left") => {
    const [x, y] = point(i, w);
    await page.mouse.move(x, y, { steps: 3 });
    await wait(60 + Math.random() * 80);
    await page.mouse.click(x, y, { button });
    stats.actions++;
  };
  const order = ["daily", "medium"];
  let lives = 3;
  while (Date.now() < until) {
    d = await read();
    const state = d.state;
    if (state === "menu") {
      const want = order[Math.min(stats.boards, order.length - 1)];
      await wait(700);
      if (d.size !== want) await page.keyboard.press("ArrowRight");
      else await page.keyboard.press("Space");
      continue;
    }
    if (state === "over" || state === "won") {
      stats.boards++;
      if (state === "won") {
        stats.wins++;
        stats.times.push(Number(d.time));
      } else stats.losses++;
      log?.({ board: stats.boards, state, time: Number(d.time), hearts: 3 - Number(d.lives) });
      await wait(1800);
      await page.keyboard.press(d.size === order[Math.min(stats.boards, order.length - 1)] ? "Space" : "KeyX");
      lives = 3;
      await wait(500);
      continue;
    }
    if (state !== "play") {
      await wait(200);
      continue;
    }
    const nowLives = Number(d.lives);
    if (nowLives < lives) stats.hearts += lives - nowLives;
    lives = nowLives;
    const view = parse(d.board);
    const mines = Number(d.mines);
    if (d.start && view.cells.every((c) => c === "#")) {
      await wait(600);
      await click(Number(d.start), view.w);
      continue;
    }
    const plan = deduce(view, true);
    await wait(200 + Math.random() * 250);
    if (plan.chords.length) await click(plan.chords[0], view.w);
    else if (plan.mines.length) await click(plan.mines[0], view.w, "right");
    else if (plan.safe.length) await click(plan.safe[0], view.w);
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
