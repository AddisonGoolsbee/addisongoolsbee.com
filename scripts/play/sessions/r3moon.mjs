import { toMoon, lock, turn } from "./common.mjs";
import { navTo, hud, pose, TARGETS, sweep } from "./nav.mjs";
import { click } from "./moon3.mjs";
import { pitchTo, seek } from "./r2finds.mjs";
import { sessions as far } from "./r2far.mjs";

const ds = (h) => h.page.evaluate(() => ({ ...(document.querySelector("[data-testid=moon-world]")?.dataset ?? {}) }));
const P = async (h) => (await hud(h)).pos.split(" ").map(Number);
const norm = (a) => a.map((v) => v / Math.hypot(...a));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

async function capture(h) {
  await toMoon(h);
  h.mark("flag before lock", (await hud(h)).flag);
  await lock(h);
  await h.sleep(800);
  h.mark("flag after lock", (await hud(h)).flag);
  await h.shot("after-lock");
  const ups = [];
  const p0 = await P(h);
  const up = norm(p0);
  await h.sound("jump");
  await h.hold("Space", 200);
  const t0 = Date.now();
  while (Date.now() - t0 < 5000) {
    const p = await P(h);
    ups.push([Date.now() - t0, +dot(p.map((v, i) => v - p0[i]), up).toFixed(2)]);
    await h.sleep(80);
  }
  const apex = Math.max(...ups.map((u) => u[1]));
  const land = ups.find((u, i) => i > 3 && u[1] <= 0.05 && ups.slice(0, i).some((x) => x[1] > 0.3));
  h.mark("jump", { apex, airtime: land ? land[0] : null, samples: ups.length });
  const a = await P(h);
  await h.hold("KeyW", 2000);
  await h.sleep(300);
  const b = await P(h);
  h.mark("walk 2 s", +Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]).toFixed(2));
  await pitchTo(h, -20);
  await h.shot("shadows-1");
  await turn(h, 120);
  await h.shot("shadows-2");
}

async function rocks(h) {
  await toMoon(h);
  await lock(h);
  if ((await hud(h)).flag === "held") {
    await pitchTo(h, -40);
    await click(h);
    await h.sleep(800);
    await pitchTo(h, 0);
  }
  const spots = [
    [1.37, 35.6, -3.76],
    [-3.5, 35.6, 0.1],
  ];
  let first = 0;
  let tries = 0;
  for (const [n, spot] of spots.entries()) {
    await navTo(h, spot, { stop: 1.6, label: "to rock " + n });
    const s = await seek(h, /rock/, { yaw: [-90, 90], pit: [-75, -15], step: 8 });
    h.mark("rock seen " + n, s);
    if (!s) continue;
    tries++;
    await click(h);
    await h.sleep(700);
    const held = (await hud(h)).held;
    h.mark("held after one click " + n, held);
    if (held === "rock") first++;
    await h.shot("rock-held-" + n);
    await pitchTo(h, 20);
    await click(h);
    await h.sleep(1500);
  }
  h.mark("rocks picked first time", { first, tries });
}

async function wheel(h) {
  await toMoon(h);
  await lock(h);
  await turn(h, 34);
  await navTo(h, TARGETS.hatch, { stop: 1.8, label: "to hatch" });
  const s = await seek(h, /wheel/, { yaw: [-150, 150], pit: [-70, 0], step: 8 });
  h.mark("wheel seen", s);
  if (!s) return;
  await h.shot("wheel-aim");
  await h.sound("grab and turn");
  await h.page.mouse.down();
  for (let k = 0; k < 48; k++) {
    const a = (k / 12) * Math.PI * 2;
    await h.page.mouse.move(640 + Math.cos(a) * 120, 400 + Math.sin(a) * 120, { steps: 2 });
    await h.sleep(40);
    if (k % 12 === 11) h.mark("wheel turning", (await ds(h)).wheel);
  }
  await h.shot("wheel-held");
  await h.page.mouse.up();
  await h.sound("released");
  for (let i = 0; i < 6; i++) {
    await h.sleep(300);
    h.mark("wheel after release", { wheel: (await ds(h)).wheel, hatch: (await ds(h)).hatch, toast: await h.page.evaluate(() => [...document.querySelectorAll("[data-testid=moon-toast]")].map((e) => e.textContent).join(" | ")) });
  }
  await h.shot("wheel-released");
}

async function zip(h) {
  await toMoon(h);
  await lock(h);
  const r = await navTo(h, TARGETS.rope, { stop: 1.6, label: "to rope", maxMs: 80000 });
  h.mark("at rope", r && r.d);
  await h.hold("KeyS", 250);
  h.mark("rope", await sweep(h, { yaw: [-60, 60], pit: [-20, 35], step: 8 }));
  const foot = await P(h);
  await click(h);
  const t0 = Date.now();
  for (let i = 0; i < 20 && (await hud(h)).mode === "line"; i++) await h.sleep(500);
  h.mark("ride up", { secs: (Date.now() - t0) / 1000, hud: await hud(h) });
  await h.sleep(1200);
  await h.shot("top");
  const top = await seek(h, /line-top/, { yaw: [-180, 180], pit: [-60, 20], step: 10 });
  h.mark("line-top seen", top);
  if (!top) return;
  await click(h);
  const t1 = Date.now();
  await h.sleep(500);
  for (let i = 0; i < 30 && (await hud(h)).mode === "line"; i++) await h.sleep(500);
  await h.sleep(1500);
  const end = await P(h);
  h.mark("ride down", { secs: (Date.now() - t1) / 1000, hud: await hud(h), fromFoot: +Math.hypot(end[0] - foot[0], end[1] - foot[1], end[2] - foot[2]).toFixed(1) });
  await h.shot("bottom");
}

async function pad(h) {
  await toMoon(h);
  await lock(h);
  await navTo(h, TARGETS.pad, { stop: 0.6, label: "to pad" });
  await h.sleep(1500);
  h.mark("on pad", await hud(h));
  await pitchTo(h, -45);
  await h.shot("ring");
  await pitchTo(h, 0);
  await h.sound("jump on pad");
  await h.hold("Space", 400);
  await h.sleep(4000);
  h.mark("after jump", { hud: await hud(h), url: h.page.url() });
  await h.shot("after-jump");
}

export const sessions = [
  { name: "moon-feel", audio: true, run: capture },
  { name: "moon-rocks", run: rocks },
  { name: "moon-wheel", audio: true, run: wheel },
  { name: "moon-zip", run: zip },
  { name: "moon-pad", audio: true, run: pad },
  { ...far.find((s) => s.name === "far-henge"), name: "moon-jug" },
];
