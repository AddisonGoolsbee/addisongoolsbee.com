import { toMoon, lock, turn, pitch } from "./common.mjs";
import { navTo, hud, pose, TARGETS } from "./nav.mjs";
import { click } from "./moon3.mjs";

const toast = (h) => h.page.evaluate(() => [...document.querySelectorAll("[data-testid=moon-toast]")].map((e) => e.textContent).join(" | "));
const found = (h) => h.page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? []);
const hover = (h) => h.page.evaluate(() => document.querySelector("[data-testid=moon-world]")?.dataset.hover ?? "");
const norm = (a) => a.map((v) => v / Math.hypot(...a));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

async function pitchNow(h) {
  const p = await pose(h);
  return (Math.asin(dot(norm(p.fwd), norm(p.pos))) * 180) / Math.PI;
}

let pitchSign = 1;
export async function pitchTo(h, deg) {
  for (let i = 0; i < 4; i++) {
    const now = await pitchNow(h);
    if (Math.abs(now - deg) < 2) return now;
    await pitch(h, pitchSign * (deg - now), 300);
    await h.sleep(400);
    const after = await pitchNow(h);
    if (Math.abs(after - deg) > Math.abs(now - deg) + 1) pitchSign = -pitchSign;
  }
  return pitchNow(h);
}

export async function seek(h, re, { yaw = [-60, 60], pit = [-70, -10], step = 6 } = {}) {
  await pitchTo(h, pit[0]);
  await turn(h, yaw[0], 250);
  let y = yaw[0];
  let dir = 1;
  for (let p = pit[0]; p <= pit[1]; p += step) {
    const span = Math.round((yaw[1] - yaw[0]) / step);
    for (let i = 0; i <= span; i++) {
      const hv = await hover(h);
      if (re.test(hv)) return { hover: hv, yaw: y, pitch: p };
      if (i < span) {
        await turn(h, dir * step, 90);
        y += dir * step;
        await h.sleep(100);
      }
    }
    dir = -dir;
    await pitch(h, step, 90);
    await h.sleep(100);
  }
  return null;
}

async function rocks(h) {
  await toMoon(h);
  await lock(h);
  h.mark("flag", (await hud(h)).flag);
  if ((await hud(h)).flag === "held") {
    await pitchTo(h, -40);
    await click(h);
    await h.sleep(800);
    await pitchTo(h, 0);
    h.mark("flag after plant", (await hud(h)).flag);
  }
  const spots = [
    [1.37, 35.6, -3.76],
    [-3.5, 35.6, 0.1],
  ];
  for (const [n, spot] of spots.entries()) {
    const r = await navTo(h, spot, { stop: 1.6, label: "to rock " + n });
    h.mark("at rock " + n, r && r.d);
    const s = await seek(h, /rock/, { yaw: [-90, 90], pit: [-75, -15], step: 8 });
    h.mark("rock seen", s);
    if (!s) continue;
    await click(h);
    await h.sleep(800);
    h.mark("held", (await hud(h)).held);
    await h.shot(`held-${n}`);
    const p = await pose(h);
    const away = norm([p.pos[0], 0, p.pos[2]]);
    const f = norm([p.fwd[0], 0, p.fwd[2]]);
    const err = (Math.atan2(f[0] * away[2] - f[2] * away[0], dot(f, away)) * 180) / Math.PI;
    await turn(h, -err, 400);
    h.mark("pitch before throw", await pitchTo(h, 34));
    await click(h);
    let t = "";
    for (let k = 0; k < 15 && !t; k++) {
      await h.sleep(1000);
      t = await toast(h);
    }
    h.mark("throw " + n, { toast: t, found: await found(h) });
    await h.shot(`thrown-${n}`);
    await h.sleep(1500);
  }
  h.mark("found", await found(h));
}

async function mast(h) {
  await toMoon(h);
  await lock(h);
  h.mark("flag", (await hud(h)).flag);
  await turn(h, 34);
  const r = await navTo(h, TARGETS.hatch, { stop: 2.2, label: "to hatch" });
  h.mark("at hatch", r && r.d);
  const s = await seek(h, /mast/, { yaw: [-150, 150], pit: [-70, 10], step: 8 });
  h.mark("mast seen", s);
  await h.shot("mast-aim");
  if (s) {
    await click(h);
    await h.sleep(2500);
    await h.shot("mast-tapped");
    h.mark("after tap", { hud: await hud(h), toast: await toast(h), found: await found(h) });
  }
  const w = await seek(h, /wheel/, { yaw: [-90, 90], pit: [-75, -20], step: 8 });
  h.mark("wheel label", { w, label: await h.page.evaluate(() => document.querySelector("[data-testid=interact-label]")?.textContent ?? "") });
  await h.sound("wheel grip and turn (locked)");
  await h.page.mouse.down();
  for (let i = 0; i < 80; i++) {
    const a = (i / 20) * Math.PI * 2;
    await h.page.mouse.move(640 + 80 * Math.cos(a), 400 + 80 * Math.sin(a));
    await h.sleep(40);
  }
  await h.page.mouse.up();
  await h.sound("after wheel");
  h.mark("after wheel", await hud(h));
}

async function mastWithFlag(h) {
  await toMoon(h);
  await lock(h);
  for (let i = 0; i < 3 && (await hud(h)).flag !== "held"; i++) {
    const f = await seek(h, /flag/, { yaw: [-40, 40], pit: [-60, -10], step: 8 });
    h.mark("flag seen", f);
    await click(h);
    await h.sleep(800);
  }
  h.mark("flag", (await hud(h)).flag);
  await pitchTo(h, 0);
  await turn(h, 34);
  const r = await navTo(h, TARGETS.hatch, { stop: 2.2, label: "to hatch" });
  h.mark("at hatch", r && r.d);
  const s = await seek(h, /mast/, { yaw: [-150, 150], pit: [-70, 10], step: 8 });
  h.mark("mast seen", s);
  await h.sound("tap mast holding flag");
  await click(h);
  await h.sleep(2500);
  await h.sound("after");
  await h.shot("mast-flag");
  h.mark("after tap", { hud: await hud(h), toast: await toast(h), found: await found(h) });
}

export const sessions = [
  { name: "finds-mast-flag", audio: true, run: mastWithFlag },
  { name: "finds-rocks", run: rocks },
  { name: "finds-mast", audio: true, run: mast },
];
