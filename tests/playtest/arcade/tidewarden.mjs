// Plays Tidewarden by looking at the canvas pixels: hostile hues are threats and targets; WASD to move away, mouse to aim, hold the button to fire.
let W = 800;
let H = 600;
const DIRS = { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" };

async function look(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector("[data-testid=tidewarden] canvas");
    const ctx = canvas.getContext("2d");
    const cw = canvas.width;
    const ch = canvas.height;
    const k = Math.min(cw / 800, ch / 600);
    const ox = (cw - 800 * k) / 2;
    const oy = (ch - 600 * k) / 2;
    const data = ctx.getImageData(0, 0, cw, ch).data;
    const stride = Math.max(2, Math.round(k * 5));
    const cells = new Map();
    for (let y = Math.round(oy + 90 * k); y < oy + 600 * k; y += stride) {
      for (let x = Math.round(ox); x < ox + 800 * k; x += stride) {
        const i = (y * cw + x) * 4;
        const r = data[i] / 255;
        const g = data[i + 1] / 255;
        const b = data[i + 2] / 255;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const s = max ? (max - min) / max : 0;
        if (s < 0.4 || max < 0.35) continue;
        let h;
        if (max === r) h = ((g - b) / (max - min)) % 6;
        else if (max === g) h = (b - r) / (max - min) + 2;
        else h = (r - g) / (max - min) + 4;
        h = (h * 60 + 360) % 360;
        if (r > 0.97 && g > 0.85 && b > 0.42 && b < 0.55) continue;
        const hostile = h > 330 || h < 20 || (h > 35 && h < 55) || (h > 100 && h < 140) || (h > 250 && h < 285);
        if (!hostile) continue;
        const wx = (x - ox) / k;
        const wy = (y - oy) / k;
        const key = `${Math.floor(wx / 24)},${Math.floor(wy / 24)}`;
        const c = cells.get(key) ?? { x: 0, y: 0, n: 0 };
        c.x += wx;
        c.y += wy;
        c.n++;
        cells.set(key, c);
      }
    }
    const el = document.querySelector("[data-testid=tidewarden]");
    return {
      blobs: [...cells.values()].filter((c) => c.n >= 2).map((c) => ({ x: c.x / c.n, y: c.y / c.n, n: c.n })),
      state: el.dataset.state,
      px: Number(el.dataset.px),
      py: Number(el.dataset.py),
      hull: Number(el.dataset.hull),
      bombs: Number(el.dataset.bombs),
      score: Number(el.dataset.score),
      wave: Number(el.dataset.wave),
      t: Number(el.dataset.t),
      arena: el.dataset.arena,
    };
  });
}

export async function play(page, { deadline, note, shot, game }) {
  const box = await game.locator("canvas").boundingBox();
  const toScreen = (x, y) => {
    const k = Math.min(box.width / W, box.height / H);
    return [box.x + (box.width - W * k) / 2 + x * k, box.y + (box.height - H * k) / 2 + y * k];
  };
  const held = new Set();
  const hold = async (want) => {
    for (const code of [...held]) if (!want.has(code)) {
      await page.keyboard.up(code);
      held.delete(code);
    }
    for (const code of want) if (!held.has(code)) {
      await page.keyboard.down(code);
      held.add(code);
    }
  };
  let mouseDown = false;
  const runs = [];
  let lastState = "";
  let lastWave = 0;
  await page.mouse.move(...toScreen(W / 2, H / 2));
  await page.mouse.click(...toScreen(W / 2, H / 2));
  let orbit = 0;
  while (Date.now() < deadline) {
    const v = await look(page);
    if (v.arena) [W, H] = v.arena.split(":").map(Number);
    if (v.state !== lastState) {
      note(`state ${v.state} score ${v.score} wave ${v.wave} t ${v.t}s hull ${v.hull}`);
      lastState = v.state;
    }
    if (v.state === "over") {
      await hold(new Set());
      if (mouseDown) {
        await page.mouse.up();
        mouseDown = false;
      }
      runs.push({ score: v.score, wave: v.wave, t: v.t });
      await page.waitForTimeout(1200);
      if (runs.length <= 2) await shot(`over-${runs.length}`);
      await page.waitForTimeout(1000);
      await page.keyboard.press("Space");
      await page.waitForFunction(() => document.querySelector("[data-testid=tidewarden]")?.dataset.state === "playing", null, { timeout: 10_000 });
      lastWave = 0;
      continue;
    }
    if (v.state !== "playing") {
      await page.waitForTimeout(200);
      await page.keyboard.press("Space");
      continue;
    }
    if (v.wave !== lastWave) {
      lastWave = v.wave;
      note(`wave ${v.wave} score ${v.score} hull ${v.hull}`);
    }
    let fx = 0;
    let fy = 0;
    let near = null;
    let close = 0;
    for (const b of v.blobs) {
      const dx = v.px - b.x;
      const dy = v.py - b.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 26) continue;
      if (d < 150) {
        const w = (150 - d) / 150;
        fx += (dx / d) * w;
        fy += (dy / d) * w;
      }
      if (d < 80) close++;
      if (!near || d < near.d) near = { x: b.x, y: b.y, d };
    }
    const wall = 80;
    if (v.px < wall) fx += (wall - v.px) / wall;
    if (v.px > W - wall) fx -= (v.px - (W - wall)) / wall;
    if (v.py < wall) fy += (wall - v.py) / wall;
    if (v.py > H - wall) fy -= (v.py - (H - wall)) / wall;
    orbit += 0.12;
    fx += Math.cos(orbit) * 0.35;
    fy += Math.sin(orbit) * 0.35;
    const want = new Set();
    if (fx > 0.25) want.add(DIRS.right);
    if (fx < -0.25) want.add(DIRS.left);
    if (fy > 0.25) want.add(DIRS.down);
    if (fy < -0.25) want.add(DIRS.up);
    await hold(want);
    if (near) {
      const jitter = () => (Math.random() - 0.5) * 18;
      await page.mouse.move(...toScreen(near.x + jitter(), near.y + jitter()), { steps: 2 });
    }
    if (!mouseDown) {
      await page.mouse.down();
      mouseDown = true;
    }
    if (close >= 4 && v.bombs > 0 && v.hull <= 2) await page.keyboard.press("KeyX");
    await page.waitForTimeout(90 + Math.random() * 60);
  }
  await hold(new Set());
  if (mouseDown) await page.mouse.up();
  return { runs };
}
