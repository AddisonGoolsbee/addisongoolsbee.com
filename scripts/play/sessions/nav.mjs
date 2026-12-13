import { turn, pitch, where } from "./common.mjs";

const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(...a);
const norm = (a) => a.map((v) => v / len(a));

export const TARGETS = {
  hatch: [19.08, 15.7, -26.24],
  pad: [-7.24, 35.1, -3.22],
  rope: [0, 10.4, -34.5],
};

export async function pose(h) {
  return h.page.evaluate(() => {
    const ds = document.querySelector("[data-testid=moon-world]")?.dataset;
    if (!ds?.pos || !ds.look) return null;
    return { pos: ds.pos.split(" ").map(Number), fwd: ds.look.split(" ").map(Number), n: Number(ds.frame) };
  });
}

async function fresh(h) {
  const a = await pose(h);
  const t0 = Date.now();
  while (Date.now() - t0 < 10000) {
    await h.sleep(100);
    const b = await pose(h);
    if (!a || !b || b.n > a.n + 1) return b;
  }
  return pose(h);
}

export async function hot(h) {
  return h.page.evaluate(() => document.querySelector("[data-testid=crosshair]")?.dataset.hot === "true");
}

async function calibrate(h) {
  const a = await fresh(h);
  await turn(h, 30, 300);
  const b = await fresh(h);
  await turn(h, -30, 300);
  if (!a || !b) return 1;
  const up = norm(a.pos);
  return Math.sign(dot(cross(a.fwd, b.fwd), up)) || 1;
}

export async function navTo(h, target, { stop = 1, maxMs = 60000, label = "nav" } = {}) {
  const t0 = Date.now();
  const sign = await calibrate(h);
  h.mark(label + " turn sign", sign);
  while (Date.now() - t0 < maxMs) {
    const p = await fresh(h);
    if (!p) {
      await h.hold("KeyW", 900);
      continue;
    }
    const up = norm(p.pos);
    let to = sub(target, p.pos);
    to = sub(to, up.map((u) => u * dot(to, up)));
    const d = len(to);
    const f = norm(sub(p.fwd, up.map((u) => u * dot(p.fwd, up))));
    const t = norm(to);
    const err = (Math.atan2(dot(cross(f, t), up), dot(f, t)) * 180) / Math.PI;
    h.mark(label, { d: +d.toFixed(2), err: Math.round(err), n: p.n });
    if (d < stop) return { d, p };
    if (Math.abs(err) > 6) await turn(h, sign * err, 350);
    await h.hold("KeyW", d < 3 ? 180 : Math.min(1500, d * 350));
    await h.sleep(150);
  }
  return null;
}

export async function sweep(h, { yaw = [-40, 40], pit = [-50, 0], step = 8 } = {}) {
  await pitch(h, pit[0]);
  await turn(h, yaw[0], 250);
  let y = yaw[0];
  let dir = 1;
  for (let p = pit[0]; p <= pit[1]; p += step) {
    const span = Math.round((yaw[1] - yaw[0]) / step);
    for (let i = 0; i <= span; i++) {
      if (await hot(h)) return { yaw: y, pitch: p };
      if (i < span) {
        await turn(h, dir * step, 120);
        y += dir * step;
        await h.sleep(120);
      }
    }
    dir = -dir;
    await pitch(h, step, 120);
    await h.sleep(120);
  }
  return null;
}

export async function hud(h) {
  return h.page.evaluate(() => {
    const ds = document.querySelector("[data-testid=moon-world]")?.dataset ?? {};
    const { mode, hatch, wheel, armed, hover, held, climb, riding, place, flag, pos } = ds;
    return { mode, hatch, wheel, armed, hover, held, climb, riding, place, flag, pos };
  });
}

export async function sweepAll(h, { yaw = [-180, 180], pit = [-60, 30], step = 10 } = {}) {
  const seen = {};
  await pitch(h, pit[0]);
  await turn(h, yaw[0], 300);
  let y = yaw[0];
  let dir = 1;
  for (let p = pit[0]; p <= pit[1]; p += step) {
    const span = Math.round((yaw[1] - yaw[0]) / step);
    for (let i = 0; i <= span; i++) {
      const s = await h.page.evaluate(() => ({
        hover: document.querySelector("[data-testid=moon-world]")?.dataset.hover ?? "",
        label: document.querySelector("[data-testid=interact-label]")?.textContent ?? "",
        hot: document.querySelector("[data-testid=crosshair]")?.dataset.hot === "true",
      }));
      if (s.hover || s.hot) {
        const k = s.hover || "hot:" + s.label;
        if (!seen[k]) seen[k] = { label: s.label, yaw: y, pitch: p };
      }
      if (i < span) {
        await turn(h, dir * step, 100);
        y += dir * step;
        await h.sleep(110);
      }
    }
    dir = -dir;
    await pitch(h, step, 100);
    await h.sleep(110);
  }
  await pitch(h, -(pit[1] + step));
  await turn(h, -y, 300);
  return seen;
}
