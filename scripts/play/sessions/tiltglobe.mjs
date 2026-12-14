import { decodePng } from "./aim.mjs";

const RUNS = Number(process.env.TG_RUNS ?? 10);
const CAP = { 1: 180, 2: 240, 3: 420 };

const ball = (r, g, b) => r > 140 && r > g * 2 && r > b * 1.4;
const gold = (r, g, b) => r > 200 && g > 150 && b < 110 && r > b * 2;
const rail = (r, g, b) => Math.min(r, g, b) > 165 && Math.max(r, g, b) - Math.min(r, g, b) < 45;
const dark = (r, g, b) => Math.max(r, g, b) < 58;

function look(img, top) {
  const { w, h, bpp, px } = img;
  const at = (x, y) => {
    const i = (y * w + x) * bpp;
    return [px[i], px[i + 1], px[i + 2]];
  };
  let n = 0;
  let sx = 0;
  let sy = 0;
  const golds = [];
  for (let y = top; y < h - 30; y += 2)
    for (let x = 0; x < w; x += 2) {
      const c = at(x, y);
      if (ball(...c)) {
        n++;
        sx += x;
        sy += y;
      } else if (gold(...c)) golds.push([x, y]);
    }
  if (n < 6) return null;
  const bx = sx / n;
  const by = sy / n;
  const br = Math.max(4, Math.sqrt((n * 4) / Math.PI));
  const rays = [];
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI * 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let len = 0;
    let miss = 0;
    for (let d = br + 1; d < 150; d += 2) {
      const x = Math.round(bx + dx * d);
      const y = Math.round(by + dy * d);
      if (x < 0 || y < top || x >= w || y >= h) break;
      const c = at(x, y);
      if (rail(...c)) break;
      if (dark(...c)) {
        if (++miss >= 2) break;
      } else miss = 0;
      len = d - br;
    }
    rays.push({ a, dx, dy, len });
  }
  let g = null;
  const near = golds.filter(([x, y]) => Math.hypot(x - bx, y - by) < 190 && Math.hypot(x - bx, y - by) > br * 1.5);
  if (near.length > 4) {
    const gx = near.reduce((s, p) => s + p[0], 0) / near.length - bx;
    const gy = near.reduce((s, p) => s + p[1], 0) / near.length - by;
    const l = Math.hypot(gx, gy);
    g = [gx / l, gy / l];
  }
  return { x: bx, y: by, r: br, rays, gold: g };
}

function decide(seen, motion) {
  const pref = motion ?? seen.gold ?? [0, -1];
  let best = null;
  for (const ray of seen.rays) {
    const c = ray.dx * pref[0] + ray.dy * pref[1];
    if (c < -0.35) continue;
    const score = ray.len * (0.35 + 0.65 * Math.max(0, c));
    if (!best || score > best.score) best = { ...ray, score };
  }
  if (!best || best.len < 4) return [0, 0];
  const px = -best.dy;
  const py = best.dx;
  const side = (s) => {
    let m = 0;
    for (const ray of seen.rays) if (ray.dx * px * s + ray.dy * py * s > 0.95) m = Math.max(m, ray.len);
    return m;
  };
  const room = side(1) - side(-1);
  const k = Math.max(-0.8, Math.min(0.8, room / (side(1) + side(-1) + 1)));
  return [best.dx + px * k, best.dy + py * k];
}

const keysFor = ([dx, dy]) => {
  const l = Math.hypot(dx, dy) || 1;
  const x = dx / l;
  const y = dy / l;
  return [...(y < -0.38 ? ["ArrowUp"] : y > 0.38 ? ["ArrowDown"] : []), ...(x > 0.38 ? ["ArrowRight"] : x < -0.38 ? ["ArrowLeft"] : [])];
};

async function play(h, track, runs) {
  const game = h.page.getByTestId("tiltglobe");
  await game.waitFor({ timeout: 120_000 });
  await h.sleep(2500);
  const read = () => game.evaluate((e) => ({ ...e.dataset }));
  const down = new Set();
  const set = async (want) => {
    for (const k of [...down])
      if (!want.includes(k)) {
        await h.page.keyboard.up(k);
        down.delete(k);
      }
    for (const k of want)
      if (!down.has(k)) {
        await h.page.keyboard.down(k);
        down.add(k);
      }
  };
  const cdp = await h.page.context().newCDPSession(h.page);
  const capture = async () => decodePng(Buffer.from((await cdp.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: h.W, height: h.H, scale: 0.5 }, optimizeForSpeed: true })).data, "base64"));
  const results = [];
  const lags = [];
  for (let run = 1; run <= runs; run++) {
    await set([]);
    await h.press(`Digit${track}`);
    await h.sleep(300);
    let d = await read();
    if (d.state !== "playing") {
      await h.press("Space");
      await h.sleep(300);
      d = await read();
    }
    h.mark(`track ${track} run ${run} start`, { state: d.state, track: d.track });
    const hist = [];
    const queue = [];
    let burst = 0;
    let burstKeys = [];
    const linger = new Map();
    let shown = 0;
    const t0 = Date.now();
    let end = null;
    while (Date.now() - t0 < CAP[track] * 1000) {
      d = await read();
      if (d.state === "done") {
        end = d;
        break;
      }
      if (Number(d.time) > shown * 10) {
        shown++;
        await h.shot(`t${track}-r${run}-${String(Math.round(Number(d.time))).padStart(3, "0")}`);
      }
      const shotAt = Date.now();
      const img = await capture();
      const seen = look(img, 48);
      const now = Date.now();
      let motion = null;
      if (seen) {
        const last = hist[hist.length - 1];
        if (last && Math.hypot(seen.x - last.x, seen.y - last.y) > 70) hist.length = 0;
        hist.push({ t: shotAt, x: seen.x, y: seen.y });
        while (hist.length > 2 && hist[0].t < shotAt - 450) hist.shift();
        const a = hist[0];
        const dt = (shotAt - a.t) / 1000;
        if (dt > 0.1) {
          const vx = (seen.x - a.x) / dt;
          const vy = (seen.y - a.y) / dt;
          const sp = Math.hypot(vx, vy);
          if (sp > 12) motion = [vx / sp, vy / sp];
        }
      }
      let want = seen ? keysFor(decide(seen, motion)) : [...down];
      if (burst > now) want = burstKeys;
      else if (Math.random() < 0.03) {
        burst = now + 600 + Math.random() * 600;
        burstKeys = want.length ? want : ["ArrowUp"];
        want = burstKeys;
      }
      for (const k of down) if (!want.includes(k) && (linger.get(k) ?? 0) > now) want.push(k);
      const lag = 250 + Math.random() * 150;
      queue.push({ due: shotAt + lag, want, shotAt });
      while (queue.length && queue[0].due <= Date.now() + 40) {
        const q = queue.shift();
        const wait = q.due - Date.now();
        if (wait > 0) await h.sleep(wait);
        if ((await read()).state !== "playing") {
          queue.length = 0;
          break;
        }
        for (const k of down) if (!q.want.includes(k)) linger.set(k, Date.now() + 100 + Math.random() * 150);
        await set(q.want);
        lags.push(Date.now() - q.shotAt);
      }
    }
    await set([]);
    d = end ?? (await read());
    const r = { track, run, finished: d.state === "done", time: Number(d.time), gate: Number(d.gate), gates: Number(d.gates), falls: Number(d.falls) };
    results.push(r);
    h.mark(`track ${track} run ${run} ${r.finished ? "reached the cup" : "ran out of time"} at ${r.time}s, gate ${r.gate}/${r.gates}, falls ${r.falls}`);
    await h.shot(`t${track}-r${run}-end`);
    await h.sleep(1500);
  }
  lags.sort((a, b) => a - b);
  const q = (p) => lags[Math.min(lags.length - 1, Math.floor(p * lags.length))];
  h.mark(`track ${track} summary`, { finished: results.filter((r) => r.finished).length, runs: results.length, lagMs: { p10: q(0.1), median: q(0.5), p90: q(0.9) }, results });
}

export const sessions = [
  {
    name: "tiltglobe-clumsy-1",
    frameEvery: 4000,
    async run(h) {
      await h.goto("/arcade?game=tiltglobe");
      await play(h, 1, RUNS);
    },
  },
  {
    name: "tiltglobe-clumsy-2",
    frameEvery: 4000,
    async run(h) {
      await h.goto("/arcade?game=tiltglobe");
      await play(h, 2, RUNS);
    },
  },
  {
    name: "tiltglobe-clumsy-3",
    frameEvery: 4000,
    async run(h) {
      await h.goto("/arcade?game=tiltglobe");
      await play(h, 3, RUNS);
    },
  },
];
