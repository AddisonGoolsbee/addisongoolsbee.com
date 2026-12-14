import { centre } from "./common.mjs";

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

async function party(h, phone) {
  await seed(h, ["party"]);
  await h.goto("/");
  await h.sleep(6000);
  h.mark("fps plain home", await h.fpsNow(3000));
  const nav = (await h.census("nav")).find((i) => i.text === "party");
  await press(h, ...centre(nav), phone);
  await h.sleep(3000);
  await h.shot("party");
  for (let i = 0; i < 6; i++) {
    h.mark(`fps in party ${i * 4 + 3}s`, await h.fpsNow(3000));
    await press(h, h.W * (0.3 + 0.08 * i), h.H * (0.35 + 0.05 * (i % 3)), phone);
    await h.sleep(1000);
  }
  await h.shot("party-late");
  const t = Date.now();
  await press(h, ...centre(nav), phone);
  await h.page.waitForFunction(() => document.querySelector("[data-testid=blurb]")?.checkVisibility?.(), null, { timeout: 30000 }).catch(() => {});
  h.mark("left party", { ms: Date.now() - t });
  await h.sleep(2500);
  await h.shot("after");
  h.mark("fps after party", await h.fpsNow(3000));
}

async function slowMoon(h, phone, gap) {
  await seed(h, ["moon"]);
  await h.goto("/");
  await h.sleep(7000);
  const crack = () => h.page.evaluate(() => document.querySelector("[data-testid=moon]")?.dataset.crack ?? null);
  h.mark("crack before", await crack());
  for (let i = 1; i <= 6 && !h.page.url().includes("/moon"); i++) {
    const m = await box(h, "[data-testid=moon]");
    if (!m) break;
    await press(h, ...centre(m), phone);
    await h.sleep(300);
    h.mark(`knock ${i}`, { crack: await crack(), url: h.page.url().replace(/^https?:\/\/[^/]+/, "") });
    await h.shot(`knock-${i}`);
    await h.sleep(gap - 300);
  }
  await h.sleep(4000);
  h.mark("ended at", h.page.url().replace(/^https?:\/\/[^/]+/, ""));
  await h.shot("end");
}

async function heal(h) {
  await seed(h, ["moon"]);
  await h.goto("/");
  await h.sleep(7000);
  const crack = () => h.page.evaluate(() => document.querySelector("[data-testid=moon]")?.dataset.crack ?? null);
  for (let i = 1; i <= 3; i++) {
    const m = await box(h, "[data-testid=moon]");
    await h.click(...centre(m));
    await h.sleep(2500);
  }
  h.mark("after 3 knocks", await crack());
  const seen = [];
  for (let s = 0; s < 14; s++) {
    await h.sleep(1000);
    seen.push(await crack());
    if (s % 2) await h.shot(`idle-${s + 1}s`);
  }
  h.mark("crack each second while idle", seen);
  h.mark("still home", h.page.url().replace(/^https?:\/\/[^/]+/, ""));
}

async function pan(h, phone) {
  await h.goto("/?recursion=100");
  await h.sleep(9000);
  const scroll = () => h.page.evaluate(() => ({ sky: document.querySelector(".sky").scrollLeft, page: document.scrollingElement.scrollLeft }));
  h.mark("start", await scroll());
  await h.shot("stack");
  if (phone) {
    for (const y of [0.3, 0.6, 0.85]) await h.swipe(h.W * 0.9, h.H * y, h.W * 0.1, h.H * y, 300);
    h.mark("after sideways swipes", await scroll());
  } else {
    await h.move(h.W * 0.6, h.H * 0.5);
    await h.wheel(0, 8, 60, 400);
    h.mark("after sideways wheel", await scroll());
    await h.page.keyboard.down("Shift");
    await h.wheel(400, 8, 60);
    await h.page.keyboard.up("Shift");
    h.mark("after shift wheel", await scroll());
    await h.page.mouse.click(h.W - 20, h.H * 0.6);
    await h.press("ArrowRight", 10, 60);
    await h.press("End", 1);
    h.mark("after arrow keys", await scroll());
    await h.drag(h.W * 0.5, h.H * 0.7, h.W + 400, h.H * 0.7, { steps: 30, ms: 1500 });
    h.mark("after drag past the right edge", await scroll());
  }
  const scripted = await h.page.evaluate(() => {
    const sky = document.querySelector(".sky");
    sky.scrollLeft = 5000;
    document.querySelectorAll("img[data-back]")[99].scrollIntoView({ inline: "center" });
    return { sky: sky.scrollLeft, page: document.scrollingElement.scrollLeft, wide: sky.scrollWidth - sky.clientWidth };
  });
  h.mark("after script scroll", scripted);
  await h.shot("end");
}

export const sessions = [
  { name: "party-desktop", frameEvery: 1000, run: (h) => party(h, false) },
  { name: "party-phone", device: "phone", frameEvery: 1000, run: (h) => party(h, true) },
  { name: "moon-4s-clicks", frameEvery: 1000, run: (h) => slowMoon(h, false, 4000) },
  { name: "moon-4s-taps", device: "phone", frameEvery: 1000, run: (h) => slowMoon(h, true, 4000) },
  { name: "moon-heal", frameEvery: 1000, run: heal },
  { name: "pan-desktop", frameEvery: 1000, run: (h) => pan(h, false) },
  { name: "pan-phone", device: "phone", frameEvery: 1000, run: (h) => pan(h, true) },
];
