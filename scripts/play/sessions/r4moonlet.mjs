import { toMoon, lock, turn } from "./common.mjs";
import { navTo, hud, pose } from "./nav.mjs";
import { click } from "./moon3.mjs";
import { pitchTo } from "./r2finds.mjs";

const DIP = [-5.316, 34.172, -9.999];
const BOULDER = [-5.288, 33.214, -12.84];
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(...a);
const norm = (a) => a.map((v) => v / len(a));
const pocket = (h) => h.page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}"));
const height = (p) => len(p.pos);

let tsign = -1;
async function faceTo(h, target) {
  let last = null;
  for (let i = 0; i < 6; i++) {
    const p = await pose(h);
    const up = norm(p.pos);
    let to = sub(target, p.pos);
    to = sub(to, up.map((u) => u * dot(to, up)));
    const f = norm(sub(p.fwd, up.map((u) => u * dot(p.fwd, up))));
    const t = norm(to);
    const err = (Math.atan2(dot(cross(f, t), up), dot(f, t)) * 180) / Math.PI;
    if (Math.abs(err) < 4) return err;
    if (last !== null && Math.abs(err) > Math.abs(last)) tsign = -tsign;
    last = err;
    await turn(h, tsign * err, 350);
    await h.sleep(300);
  }
}

async function cols(h) {
  const buf = await h.page.screenshot({ type: "jpeg", quality: 35, clip: { x: 0, y: 150, width: 1280, height: 500 } });
  return h.page.evaluate(async (b64) => {
    const img = new Image();
    img.src = "data:image/jpeg;base64," + b64;
    await img.decode();
    const c = new OffscreenCanvas(128, 50);
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0, 128, 50);
    const d = g.getImageData(0, 0, 128, 50).data;
    const out = new Array(128 * 50);
    for (let i = 0; i < out.length; i++) out[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3;
    return out;
  }, buf.toString("base64"));
}

function blob(base, now) {
  const energy = new Array(128).fill(0);
  for (let y = 0; y < 50; y++) for (let x = 0; x < 128; x++) energy[x] += Math.abs(now[y * 128 + x] - base[y * 128 + x]);
  const hot = energy.map((e, x) => (e > 50 * 18 ? x : -1)).filter((x) => x >= 0);
  if (hot.length < 6) return null;
  return { c: hot.reduce((a, b) => a + b, 0) / hot.length, w: hot.length };
}

async function climbBoulder(h) {
  await navTo(h, BOULDER, { stop: 2.2, label: "to boulder", maxMs: 60000 });
  const base = height(await pose(h));
  for (let i = 0; i < 8; i++) {
    await faceTo(h, BOULDER);
    await h.hold(["KeyW", "Space"], 350);
    await h.hold("KeyW", 700);
    await h.sleep(500);
    const p = await pose(h);
    const up = height(p) - base;
    h.mark("climb try " + i, { up: +up.toFixed(2) });
    if (up > 1) {
      await h.hold("KeyS", 120);
      return up;
    }
    await h.hold("KeyS", 500);
  }
  return null;
}

async function board(h) {
  await toMoon(h);
  await lock(h);
  h.mark("flag", (await hud(h)).flag);
  const r = await navTo(h, DIP, { stop: 1, label: "to dip", maxMs: 90000 });
  h.mark("at dip", r && r.d);
  let tries = 0;
  let landed = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 600000 && tries < 8) {
    const up = await climbBoulder(h);
    h.mark("on boulder", up);
    if (!up) {
      await h.shot("no-climb");
      break;
    }
    await faceTo(h, DIP);
    await pitchTo(h, -5);
    await h.shot("watching-" + tries);
    let base = await cols(h);
    let prev = null;
    const w0 = Date.now();
    let fired = false;
    while (Date.now() - w0 < 70000) {
      const now = await cols(h);
      const b = blob(base, now);
      if (!b) {
        base = now;
        prev = null;
        continue;
      }
      if (prev && Math.abs(b.c - 64) < 30) {
        const v = b.c - prev.c;
        const ahead = v > 0 ? 64 - b.c : b.c - 64;
        if (Math.abs(v) > 0.3 && ahead > 4 && ahead < 26) {
          tries++;
          h.mark("jump " + tries, { c: +b.c.toFixed(1), w: b.w, v: +v.toFixed(2) });
          await h.hold(["KeyW", "Space"], 300);
          await h.hold("KeyW", 900);
          fired = true;
          break;
        }
      }
      if (!prev) await h.shot("seen");
      prev = b;
    }
    if (!fired) {
      h.mark("no pass seen in 70 s");
      continue;
    }
    await h.sleep(400);
    const s = await hud(h);
    h.mark("after jump " + tries, s);
    await h.shot("after-jump-" + tries);
    if (s.riding === "true") {
      landed++;
      await pitchTo(h, -80);
      await click(h);
      await h.sleep(900);
      const f = await pocket(h);
      h.mark("planted " + tries, { hud: await hud(h), found: f.found });
      await h.shot("planted-" + tries);
      if (JSON.stringify(f.found).includes("claimed")) break;
      await h.sleep(6000);
    }
  }
  h.mark("result", { tries, landed, pocket: await pocket(h) });
}

export const sessions = [{ name: "moonlet-eye", audio: true, run: board }];
