const nums = (s) => (s ? s.split(" ").filter(Boolean) : []);

export async function play(page, { deadline, note, game, touch }) {
  let held = null;
  const box = touch ? await game.boundingBox() : null;
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  const at = (fx, fy) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy });
  const tapAt = (fx, fy) => page.touchscreen.tap(at(fx, fy).x, at(fx, fy).y);
  const hold = async (key) => {
    if (held === key) return;
    if (touch) {
      if (held) await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      if (key) await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(key === "ArrowRight" ? 0.85 : 0.15, 0.6)] });
      held = key;
      return;
    }
    if (held) await page.keyboard.up(held);
    if (key) await page.keyboard.down(key);
    held = key;
  };
  const runs = [];
  let lastState = "";
  let stuns = 0;
  let wasStunned = false;
  const dashKey = async () => {
    if (!touch) return page.keyboard.press("Space");
    const was = held;
    await hold(null);
    await tapAt(0.5, 0.92);
    await hold(was);
  };
  await dashKey();
  while (Date.now() < deadline) {
    const a = await game.evaluate((el) => ({ ...el.dataset }));
    if (a.state !== lastState) {
      note(`state ${a.state} storm ${a.storm} me ${a.sparks} rival ${a.rival} score ${a.score} lives ${a.lives}`);
      lastState = a.state;
    }
    if (a.state === "over") {
      await hold(null);
      runs.push({ score: Number(a.score), storm: Number(a.storm) });
      await page.waitForTimeout(1600);
      await dashKey();
      continue;
    }
    const stunned = a.stunned === "1";
    if (stunned && !wasStunned) stuns++;
    wasStunned = stunned;
    if (a.state !== "storm" || stunned) {
      await hold(null);
      await page.waitForTimeout(90);
      continue;
    }
    const x = Number(a.x);
    const danger = nums(a.bolts)
      .map((b) => b.split(":").map(Number))
      .filter(([, frac]) => frac > 55)
      .map(([px]) => px)
      .concat(nums(a.hail).map(Number));
    const unsafe = (p) => danger.some((d) => Math.abs(p - d) < 10);
    let goal = null;
    if (unsafe(x)) {
      for (let d = 2; d < 100 && goal === null; d += 2) for (const p of [x + d, x - d]) if (goal === null && p > 2 && p < 98 && !unsafe(p)) goal = p;
    } else {
      const loot = nums(a.loot).map(Number).concat(nums(a.rods).map(Number)).filter((p) => !unsafe(p));
      loot.sort((p, q) => Math.abs(p - x) - Math.abs(q - x));
      goal = loot[0] ?? null;
    }
    let dash = false;
    for (const b of nums(a.balls)) {
      const [bx, dir, warn] = b.split(":").map(Number);
      if (warn) continue;
      if (dir * (x - bx) > 0 && Math.abs(x - bx) < 8 && a.cool === "0") {
        goal = bx;
        dash = true;
      }
    }
    const key = goal === null || Math.abs(goal - x) < 2 ? null : goal > x ? "ArrowRight" : "ArrowLeft";
    if (key && !unsafe(x) && unsafe(x + (key === "ArrowRight" ? 4 : -4))) await hold(null);
    else await hold(key);
    if (!dash && key && goal !== null && Math.abs(goal - x) > 18 && a.cool === "0" && Math.random() < 0.3) dash = true;
    if (dash) await dashKey();
    await page.waitForTimeout(70 + Math.random() * 80);
  }
  await hold(null);
  return { runs, stuns, touch };
}
