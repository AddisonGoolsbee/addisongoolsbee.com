const SECS = Number(process.env.PLAY_SECS ?? 300);
const rnd = (a, b) => a + Math.random() * (b - a);
const pairs = (s) => (s ? s.split(" ").filter(Boolean).map((p) => p.split(":").map(Number)) : []);

async function open(h, id) {
  await h.goto(`/arcade?game=${id}`);
  const game = h.page.getByTestId(id);
  await game.waitFor({ timeout: 120_000 });
  await h.sleep(2500);
  await h.shot(`${id}-legend`);
  return () => game.evaluate((e) => ({ ...e.dataset }));
}

function keys(h) {
  const down = new Set();
  return {
    async set(want) {
      for (const k of [...down]) if (!want.includes(k)) {
        await h.page.keyboard.up(k);
        down.delete(k);
      }
      for (const k of want) if (!down.has(k)) {
        await h.page.keyboard.down(k);
        down.add(k);
      }
    },
  };
}

async function skyfork(h) {
  const read = await open(h, "skyfork");
  const k = keys(h);
  const t0 = Date.now();
  let shot = 0;
  const log = [];
  let last = "";
  while (Date.now() - t0 < SECS * 1000) {
    const d = await read();
    const line = `${d.state} storm ${d.storm} me ${d.sparks} rival ${d.rival} lives ${d.lives} score ${d.score}`;
    if (d.state !== last) {
      h.mark(line);
      log.push([h.t(), line]);
      last = d.state;
    }
    if ((Date.now() - t0) / 1000 > shot * 20) await h.shot(`sky-${String(shot++ * 20).padStart(3, "0")}s`);
    if (d.state === "ready" || d.state === "over") {
      await k.set([]);
      await h.sleep(1500);
      await h.press("Space");
      continue;
    }
    if (d.state !== "storm" || d.stunned === "1") {
      await k.set([]);
      await h.sleep(200);
      continue;
    }
    const x = Number(d.x);
    const spans = [];
    for (const [px, pct] of pairs(d.bolts)) if (pct > 40) spans.push([px - 10, px + 10]);
    for (const [hx] of pairs(d.hail)) spans.push([hx - 5, hx + 5]);
    const bad = (v) => spans.some(([a, b]) => v > a && v < b);
    let dash = false;
    let jump = false;
    let goal = null;
    let goalH = 0;
    for (const [bx, dir, warn] of pairs(d.balls)) {
      if (warn) continue;
      const toward = dir * (x - bx);
      if (toward > 0 && Math.abs(x - bx) < 8) {
        if (Math.random() < 0.6) jump = true;
        else if (d.cool === "0") dash = true;
        goal = x;
      }
    }
    if (goal === null) {
      const items = [...pairs(d.rods).map(([v]) => [v, 3, 0]), ...pairs(d.lanterns).map(([v, hh]) => [v, 3, hh]), ...pairs(d.loot).map(([v, hh]) => [v, hh > 3 ? 1.6 : 1, hh ?? 0])];
      let best = 0;
      for (const [v, w, hh] of items) {
        if (bad(v) || v < 1 || v > 99) continue;
        const score = w / (Math.abs(v - x) + 4);
        if (score > best) {
          best = score;
          goal = v;
          goalH = hh;
        }
      }
    }
    if (bad(x)) {
      for (let s = 1; s < 100; s++) {
        if (x + s < 98 && !bad(x + s)) { goal = x + s + 2; break; }
        if (x - s > 2 && !bad(x - s)) { goal = x - s - 2; break; }
      }
      goalH = 0;
    }
    if (goal === null) goal = 50;
    if (Math.abs(goal - x) < 5 && goalH > 17 && goalH < 32 && d.z === "0") jump = true;
    const want = Math.abs(goal - x) < 1.5 ? [] : goal > x ? ["ArrowRight"] : ["ArrowLeft"];
    if (!bad(x) && want.length && bad(x + (want[0] === "ArrowRight" ? 4 : -4))) want.length = 0;
    await k.set(want);
    if (jump) await h.press("Space", 1, 0);
    if (dash || (Math.abs(goal - x) > 18 && d.cool === "0" && Math.random() < 0.3)) await h.press("KeyX", 1, 0);
    await h.sleep(rnd(170, 260));
  }
  await k.set([]);
  await h.shot("sky-end");
  h.mark("log", log);
}

async function tidewarden(h) {
  const read = await open(h, "tidewarden");
  const k = keys(h);
  const t0 = Date.now();
  let shot = 0;
  let last = "";
  let held = false;
  while (Date.now() - t0 < SECS * 1000) {
    const d = await read();
    const line = `${d.state} wave ${d.wave} hull ${d.hull} score ${d.score} t ${d.t}`;
    if (d.state !== last) {
      h.mark(line);
      last = d.state;
    }
    if ((Date.now() - t0) / 1000 > shot * 20) await h.shot(`tide-${String(shot++ * 20).padStart(3, "0")}s`);
    if (d.state !== "playing") {
      await k.set([]);
      if (held) await h.page.mouse.up();
      held = false;
      await h.sleep(1500);
      await h.press("Space");
      continue;
    }
    const box = await h.page.getByTestId("tidewarden").boundingBox();
    const s = Math.min(box.width / 800, box.height / 600);
    const ox = box.x + (box.width - 800 * s) / 2;
    const oy = box.y + (box.height - 600 * s) / 2;
    const px = Number(d.px);
    const py = Number(d.py);
    let fx = (400 - px) / 800;
    let fy = (300 - py) / 600;
    let near = null;
    let nd = Infinity;
    let crowd = 0;
    for (const [x, y] of pairs(d.seen)) {
      const dist = Math.hypot(x - px, y - py) || 1;
      if (dist < nd) { nd = dist; near = [x, y]; }
      if (dist < 170) {
        fx += ((px - x) / dist) * (170 - dist) / 60;
        fy += ((py - y) / dist) * (170 - dist) / 60;
      }
      if (dist < 90) crowd++;
    }
    for (const [x, y, r] of pairs(d.danger)) {
      const reach = r ? r + 40 : 90;
      const dist = Math.hypot(x - px, y - py);
      if (dist < 8) {
        const a = Math.atan2(300 - py, 400 - px) + 0.6;
        fx += Math.cos(a) * 3;
        fy += Math.sin(a) * 3;
      } else if (dist < reach) {
        fx += ((px - x) / dist) * 2.5;
        fy += ((py - y) / dist) * 2.5;
      }
    }
    for (const [x, y] of pairs(d.loot)) {
      const dist = Math.hypot(x - px, y - py) || 1;
      if (dist < 260) {
        fx += ((x - px) / dist) * 0.7;
        fy += ((y - py) / dist) * 0.7;
      }
    }
    const want = [];
    if (fx > 0.25) want.push("KeyD");
    if (fx < -0.25) want.push("KeyA");
    if (fy > 0.25) want.push("KeyS");
    if (fy < -0.25) want.push("KeyW");
    await k.set(want);
    const aim = near ?? [400, 200];
    await h.move(ox + (aim[0] + rnd(-8, 8)) * s, oy + (aim[1] + rnd(-8, 8)) * s, 3);
    if (!held) {
      await h.page.mouse.down();
      held = true;
    }
    if (crowd >= 4 && Number(d.bombs) > 0) await h.press("KeyX", 1, 0);
    await h.sleep(rnd(90, 150));
  }
  await k.set([]);
  if (held) await h.page.mouse.up();
  await h.shot("tide-end");
}

const SIZES = [
  { name: "2560x1080", device: { viewport: { width: 2560, height: 1080 }, deviceScaleFactor: 1 } },
  { name: "390x844", device: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  { name: "1280x800", device: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } },
];

const sizes = (id) =>
  SIZES.map(({ name, device }) => ({
    name: `${id}-${name}`,
    device,
    run: async (h) => {
      await open(h, id);
      if (device.hasTouch) await h.tap(device.viewport.width / 2, device.viewport.height * 0.4);
      else await h.press("Space");
      await h.sleep(9000);
      await h.shot(`${id}-${name}-play`);
    },
  }));

export const sessions = [
  { name: "skyfork", run: skyfork },
  { name: "tidewarden", run: tidewarden },
  ...sizes("skyfork"),
  ...sizes("tidewarden"),
];
