import { centre } from "./common.mjs";

const WIDE = { viewport: { width: 2560, height: 1080 }, deviceScaleFactor: 1 };

const seed = (h, keys) =>
  h.page.context().addInitScript((keys) => {
    if (localStorage.getItem("keys") === null) localStorage.setItem("keys", JSON.stringify({ v: 1, keys }));
  }, keys);

const box = (h, sel) =>
  h.page.evaluate((sel) => {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    return r ? { box: [r.x, r.y, r.width, r.height] } : null;
  }, sel);

const press = (h, x, y, phone) => (phone ? h.tap(x, y) : h.click(x, y));
const path = (h) => h.page.url().replace(/^https?:\/\/[^/]+/, "");
const state = (h) =>
  h.page.evaluate(() => ({
    berry: !!document.querySelector("[data-testid=planet-berry]"),
    berryLink: !!document.querySelector("[data-testid=destination-berry]"),
    near: document.querySelector("[data-testid=moon]")?.dataset.near ?? null,
    dim: Number(getComputedStyle(document.querySelector("[data-testid=sky-dim]")).opacity).toFixed(2),
    url: location.pathname,
  }));

async function grantFromAnotherTab(h, key) {
  const other = await h.page.context().newPage();
  await other.goto(new URL("/pocket-test", h.page.url()).href);
  await other.evaluate((key) => {
    const held = JSON.parse(localStorage.getItem("keys") ?? '{"v":1,"keys":[]}');
    localStorage.setItem("keys", JSON.stringify({ v: 1, keys: [...new Set([...held.keys, key])] }));
  }, key);
  await other.close();
}

async function arcadeClean(h, phone) {
  await h.goto("/");
  await h.sleep(7000);
  h.mark("clean profile", await state(h));
  await h.shot("clean");
  const spots = phone ? [[60, 640], [h.W / 2, h.H * 0.8]] : [[h.W * 0.58, h.H * 0.93], [h.W * 0.62, h.H * 0.9]];
  for (const [x, y] of spots) {
    await press(h, x, y, phone);
    await h.sleep(700);
  }
  await h.sleep(1500);
  h.mark("after pressing where the arcade planet sits for a visitor who has it", await state(h));
  await grantFromAnotherTab(h, "arcade");
  await h.sleep(2500);
  h.mark("after the arcade key arrives (fixture grants what the word grants)", await state(h));
  await h.shot("earned");
  const b = await box(h, "[data-testid=planet-berry]");
  await press(h, ...centre(b), phone);
  await h.sleep(5000);
  h.mark("after one press on the planet", path(h));
  await h.shot("arrived");
}

async function arcadeFlag(h) {
  await h.goto("/");
  await h.sleep(7000);
  h.mark("clean profile, dev flag on", await state(h));
  await h.shot("flag-home");
  const b = await box(h, "[data-testid=planet-berry]");
  await h.click(...centre(b));
  await h.sleep(5000);
  h.mark("after one click", path(h));
  await h.shot("flag-arrived");
}

async function hold(h, id, to, label) {
  const b = await box(h, `[data-testid=${id}]`);
  const [x0, y0] = centre(b);
  await h.move(x0, y0);
  await h.page.mouse.down();
  for (let i = 1; i <= 30; i++) {
    await h.page.mouse.move(x0 + ((to[0] - x0) * i) / 30, y0 + ((to[1] - y0) * i) / 30);
    await h.sleep(25);
  }
  await h.sleep(600);
  await h.shot(`${label}-held`);
  const z = await h.page.evaluate((id) => getComputedStyle(document.querySelector(`[data-testid=${id}]`).parentElement).zIndex, id);
  await h.page.mouse.up();
  await h.sleep(2500);
  await h.shot(`${label}-let-go`);
  const after = await box(h, `[data-testid=${id}]`);
  h.mark(`${label}: held z ${z}, rests at`, after && centre(after).map(Math.round));
}

async function layering(h) {
  await seed(h, ["moon", "projects", "arcade"]);
  await h.goto("/");
  await h.sleep(7000);
  const card = await box(h, "[data-testid=blurb]");
  const face = await box(h, "img[data-portrait]");
  await hold(h, "planet-berry", [card.box[0] + card.box[2] * 0.4, card.box[1] + card.box[3] * 0.4], "berry-over-card");
  await hold(h, "planet-berry", [face.box[0] + face.box[2] * 0.45, face.box[1] + face.box[3] * 0.5], "berry-over-face");
  await hold(h, "moon", [card.box[0] + card.box[2] * 0.6, card.box[1] + card.box[3] * 0.4], "moon-over-card");
  const b = await box(h, "[data-testid=planet-berry]");
  const [x, y] = centre(b);
  await h.drag(x, y, x + 260, y - 220, { steps: 8, ms: 120 });
  await h.sleep(2500);
  await h.shot("berry-thrown");
  const t = await box(h, "[data-testid=planet-berry]");
  await h.page.mouse.dblclick(...centre(t));
  await h.sleep(1200);
  h.mark("after a double click on the berry", path(h));
  await h.shot("berry-poked");
}

async function phoneBerry(h) {
  await seed(h, ["moon", "projects", "arcade"]);
  await h.goto("/");
  await h.sleep(7000);
  const b = await box(h, "[data-testid=planet-berry]");
  const [x, y] = centre(b);
  await h.swipe(x, y, x + 120, y - 300, 300);
  await h.sleep(2500);
  await h.shot("berry-swiped");
  const t = await box(h, "[data-testid=planet-berry]");
  await h.tap(...centre(t));
  await h.sleep(5000);
  h.mark("after one tap on the berry", path(h));
}

async function moonPull(h, phone, gap) {
  await seed(h, ["moon", "projects", "arcade"]);
  await h.goto("/");
  await h.sleep(7000);
  h.mark("before", await state(h));
  await h.shot("pull-0");
  for (let i = 1; i <= 6 && !path(h).startsWith("/moon"); i++) {
    const m = await box(h, "[data-testid=moon]");
    if (!m) break;
    await press(h, ...centre(m), phone);
    if (!phone) await h.move(20, h.H - 20);
    await h.sleep(900);
    h.mark(`press ${i}`, await state(h).catch(() => path(h)));
    await h.shot(`pull-${i}`);
    await h.sleep(Math.max(0, gap - 900));
  }
  await h.sleep(4000);
  h.mark("ended at", path(h));
}

async function moonEase(h) {
  await seed(h, ["moon", "projects", "arcade"]);
  await h.goto("/");
  await h.sleep(7000);
  for (let i = 1; i <= 3; i++) {
    const m = await box(h, "[data-testid=moon]");
    await h.click(...centre(m));
    await h.move(20, h.H - 20);
    await h.sleep(1500);
  }
  h.mark("after 3 presses", await state(h));
  const seen = [];
  for (let s = 0; s < 14; s++) {
    await h.sleep(1000);
    seen.push((await state(h)).near);
    if (s % 3 === 2) await h.shot(`idle-${s + 1}s`);
  }
  h.mark("near each second while idle", seen);
  h.mark("still home", path(h));
}

async function moonLocked(h) {
  await h.goto("/");
  await h.sleep(7000);
  for (let i = 1; i <= 5; i++) {
    const m = await box(h, "[data-testid=moon]");
    await h.click(...centre(m));
    await h.sleep(500);
  }
  await h.move(20, h.H - 20);
  await h.sleep(1500);
  h.mark("clean profile after 5 presses on the moon", await state(h));
  await h.shot("locked");
}

async function overlay(h, phone) {
  await seed(h, ["moon", "projects", "arcade"]);
  await h.goto("/");
  await h.sleep(7000);
  if (!phone) await h.page.mouse.click(5, h.H - 10);
  await h.type(phone ? "qwzx vbnm" : "qwzx vbnm plok qwzx", 90);
  for (let i = 0; i < 5; i++) {
    await h.shot(`typed-${i}`);
    await h.sleep(150);
  }
  await h.sleep(2000);
  await h.shot("faded");
}

export const sessions = [
  { name: "g1-clean-desktop", run: (h) => arcadeClean(h, false) },
  { name: "g1-clean-phone", device: "phone", run: (h) => arcadeClean(h, true) },
  { name: "g1-flag", run: arcadeFlag },
  { name: "g2-layering", frameEvery: 500, run: layering },
  { name: "g2-phone", device: "phone", run: phoneBerry },
  { name: "g4-clicks-4s", run: (h) => moonPull(h, false, 4000) },
  { name: "g4-taps-4s", device: "phone", run: (h) => moonPull(h, true, 4000) },
  { name: "g4-ease", run: moonEase },
  { name: "g4-locked", run: moonLocked },
  { name: "g5-1280", frameEvery: 250, run: (h) => overlay(h, false) },
  { name: "g5-2560", device: WIDE, frameEvery: 250, run: (h) => overlay(h, false) },
  { name: "g5-phone", device: "phone", frameEvery: 250, run: (h) => overlay(h, true) },
];
