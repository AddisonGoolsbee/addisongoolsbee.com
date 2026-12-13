import { centre } from "./common.mjs";
import { sessions as party } from "./r2party.mjs";

const pick = (list, name, as) => ({ ...list.find((s) => s.name === name), name: as ?? name });
const tid = async (h, id) => {
  const b = await h.page.getByTestId(id).first().boundingBox({ timeout: 8000 }).catch(() => null);
  return b && [b.x + b.width / 2, b.y + b.height / 2];
};
const fives = (h) => h.page.evaluate(() => localStorage.getItem("high-fives"));
const crack = (h) => h.page.evaluate(() => ({ crack: document.querySelector("[data-testid=moon]")?.dataset.crack, url: location.pathname }));
const hfButton = async (h) => centre((await h.census()).find((i) => i.text === "High five"));

async function press(h, n, style, gap = 260) {
  const [x, y] = await hfButton(h);
  if (style === "parked") await h.move(x, y);
  for (let i = 0; i < n; i++) {
    if (style === "parked") {
      await h.page.mouse.down();
      await h.sleep(60);
      await h.page.mouse.up();
    } else await h.click(x + ((i % 3) - 1) * 4, y, { steps: 3 });
    await h.sleep(gap);
  }
}

async function hfStyles(h) {
  await h.goto("/");
  await h.sleep(6000);
  await press(h, 10, "parked");
  await h.sleep(1500);
  h.mark("after 10 parked presses", await fives(h));
  await press(h, 10, "moved");
  await h.sleep(1500);
  h.mark("after 10 moved clicks", await fives(h));
  await press(h, 10, "parked", 600);
  await h.sleep(1500);
  h.mark("after 10 slow parked presses", await fives(h));
}

async function highfive(h) {
  await h.goto("/");
  await h.sleep(6000);
  const at = [1, 12, 25, 50, 99, 100, 101, 149, 150, 151, 160];
  for (let n = 1; n <= 160; n++) {
    await press(h, 1, "moved", 200);
    if (at.includes(n)) {
      await h.sleep(900);
      await h.shot("hf" + n);
      const t = await h.text();
      h.mark("hf " + n, { fives: await fives(h), text: t.slice(t.indexOf("High five") - 120, t.indexOf("High five") + 260) });
    }
  }
  await h.sleep(3000);
  h.mark("storage", await h.storage());
}

async function recursion(h) {
  await h.goto("/");
  await h.sleep(6000);
  const at = [1, 2, 10, 50, 99, 100, 101, 102];
  for (let n = 1; n <= 102; n++) {
    const ch = (await h.census()).find((i) => i.text === "changelog");
    if (!ch) {
      h.mark("no changelog nav at", n);
      await h.shot("lost-nav-" + n);
      break;
    }
    await h.click(...centre(ch), { steps: 3 });
    await h.sleep(1300);
    const card = await tid(h, "changelog-card-active");
    if (!card) {
      h.mark("no active card at", n);
      await h.shot("lost-card-" + n);
      break;
    }
    await h.click(...card, { steps: 3 });
    await h.sleep(n > 95 ? 3500 : 1800);
    if (at.includes(n)) {
      await h.shot("depth-" + n);
      h.mark("depth " + n, { url: h.page.url(), text: (await h.text()).slice(0, 200), fps: await h.fpsNow(1500) });
    }
  }
}

async function reset(h) {
  await h.goto("/");
  await h.sleep(6000);
  await press(h, 26, "moved", 200);
  await h.page.mouse.click(5, h.H - 10);
  await h.type("moon", 140);
  await h.sleep(2000);
  h.mark("storage before reset", await h.storage());
  const pouch = await tid(h, "pocket-pouch");
  h.mark("pouch", pouch);
  if (!pouch) return;
  await h.click(...pouch, { steps: 4 });
  await h.sleep(1500);
  await h.shot("pocket-open");
  const ask = await h.page.getByText("Reset entire website").first().boundingBox().catch(() => null);
  h.mark("reset button", ask);
  if (!ask) return;
  await h.click(ask.x + ask.width / 2, ask.y + ask.height / 2, { steps: 4 });
  await h.sleep(1200);
  await h.shot("confirm");
  const yes = await h.page.getByText("Yes, reset").first().boundingBox().catch(() => null);
  h.mark("yes button", yes);
  if (!yes) return;
  await h.click(yes.x + yes.width / 2, yes.y + yes.height / 2, { steps: 4 });
  await h.sleep(6000);
  await h.shot("after-reset");
  h.mark("storage after reset", await h.storage());
  h.mark("url", h.page.url());
}

async function crackPaced(h) {
  await h.goto("/");
  await h.sleep(7000);
  await h.page.mouse.click(5, h.H - 10);
  await h.type("moon", 140);
  await h.sleep(1500);
  for (let i = 1; i <= 6 && !h.page.url().includes("/moon"); i++) {
    const t0 = Date.now();
    const b = await h.page.getByTestId("moon").first().boundingBox();
    await h.click(b.x + b.width / 2, b.y + b.height / 2, { steps: 3 });
    await h.sleep(300);
    h.mark(`click ${i}`, await crack(h));
    await h.sleep(Math.max(0, 2500 - (Date.now() - t0)));
  }
  await h.sleep(6000);
  await h.shot("after-clicks");
  h.mark("url", h.page.url());
}

async function normalize(h) {
  await h.goto("/");
  await h.sleep(6000);
  await press(h, 14, "moved", 200);
  await h.sleep(5000);
  await h.shot("after-14");
  await h.page.mouse.click(5, h.H - 10);
  await h.type("normalize", 140);
  for (const s of [2, 6, 12]) {
    await h.sleep(s === 2 ? 2000 : s === 6 ? 4000 : 6000);
    await h.shot(`normalize-${s}s`);
  }
  h.mark("storage", await h.storage());
}

export const sessions = [
  { name: "hf-styles", run: hfStyles },
  { name: "highfive", run: highfive },
  { name: "recursion", run: recursion },
  { name: "reset", run: reset },
  { name: "crack-2500", run: crackPaced },
  { name: "normalize", run: normalize },
  pick(party, "party-exits", "b009"),
];
