import { centre } from "./common.mjs";

const box = (h, sel) =>
  h.page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  }, sel);
const mid = (b) => [b[0] + b[2] / 2, b[1] + b[3] / 2];
const pocket = (h) => h.page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "null"));

async function highFives(h, n) {
  const hf = (await h.census("hf")).find((i) => i.text === "High five");
  await h.move(...centre(hf));
  for (let i = 0; i < n; i++) {
    await h.page.mouse.down();
    await h.sleep(40);
    await h.page.mouse.up();
    await h.sleep(120);
  }
}

async function throwMoonBehindCard(h) {
  const m = await box(h, "[data-testid=moon]");
  const [x0, y0] = mid(m);
  await h.move(x0, y0);
  await h.page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await h.page.mouse.move(x0 + ((880 - x0) * i) / 10, y0 + ((400 - y0) * i) / 10);
    await h.sleep(16);
  }
  await h.page.mouse.up();
}

async function secrets(h) {
  await h.goto("/");
  await h.sleep(7000);
  await h.shot("landed");
  h.mark("header items", await h.page.evaluate(() =>
    [...document.querySelectorAll("header *, nav *")].filter((e) => e.children.length === 0 || e.tagName === "BUTTON" || e.tagName === "A").map((e) => {
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return { tag: e.tagName, text: (e.textContent ?? "").trim().slice(0, 30), label: e.getAttribute("aria-label"), box: [r.x | 0, r.y | 0, r.width | 0, r.height | 0], op: cs.opacity, cursor: cs.cursor, vis: cs.visibility };
    }).filter((e) => e.box[2] > 0),
  ));
  for (let x = 700; x <= 1000; x += 25) {
    await h.move(x, 38);
    await h.sleep(250);
    const c = await h.page.evaluate(([x, y]) => {
      const e = document.elementFromPoint(x, y);
      return e && { tag: e.tagName, text: (e.textContent ?? "").trim().slice(0, 20), cursor: getComputedStyle(e).cursor };
    }, [x, 38]);
    if (c && c.cursor === "pointer") h.mark("pointer at x=" + x, c);
  }

  const name = await box(h, "[data-testid=name]");
  await h.move(...mid(name));
  await h.sleep(800);
  h.mark("cursor on name", await h.page.evaluate(() => getComputedStyle(document.querySelector("[data-testid=name]")).cursor));
  await h.shot("name-hover");
  for (let i = 1; i <= 4; i++) {
    await h.sound("name click " + i);
    await h.click(...mid(await box(h, "[data-testid=name]")));
    await h.sleep(2500);
    await h.shot("persona-" + i);
    h.mark("persona " + i, (await h.text()).slice(0, 160));
  }

  await highFives(h, 26);
  await h.sleep(3000);
  const p0 = await pocket(h);
  h.mark("pocket after 26 high fives", p0);

  const portrait = await box(h, "[data-testid=particle-portrait]");
  h.mark("portrait box", portrait);
  const pAt = portrait ? [portrait[0] + portrait[2] * 0.45, portrait[1] + portrait[3] * 0.35] : [300, 300];
  for (let i = 1; i <= 10; i++) {
    await h.sound("portrait press " + i);
    await h.click(...pAt);
    await h.sleep(700);
  }
  await h.sleep(2000);
  await h.shot("after-10-portrait");
  await h.sound("click the goose");
  await h.click(...pAt);
  await h.sleep(2000);
  await h.shot("goose-clicked");

  for (let i = 1; i <= 3; i++) {
    await h.sound("moon behind card " + i);
    await throwMoonBehindCard(h);
    await h.sleep(3500);
    await h.shot("moon-hit-" + i);
  }
  await h.sound("after bell");
  await h.sleep(3000);
  await h.shot("after-bell");
  h.mark("pocket before reset words", await pocket(h));

  for (const word of ["normalize", "reset"]) {
    await h.page.mouse.click(8, h.H - 12);
    await h.sleep(500);
    await h.sound("typed " + word);
    await h.type(word, 140);
    await h.sleep(4000);
    await h.shot("typed-" + word);
    h.mark("pocket after " + word, await pocket(h));
    h.mark("page after " + word, (await h.text()).slice(0, 200));
  }
  await h.page.reload();
  await h.sleep(7000);
  await h.shot("reloaded");
  h.mark("pocket after reload", await pocket(h));
  await h.sound("end");
  h.mark("peaks", await h.audioPeaks());
}

async function twoTabs(h) {
  const a = h.page;
  const b = await a.context().newPage();
  await h.goto("/");
  await b.goto(new URL("/", a.url()).href);
  await h.sleep(7000);
  h.mark("A before", await pocket(h));
  await highFives(h, 26);
  await h.sleep(3000);
  h.mark("A after its find", await pocket(h));
  await b.bringToFront();
  await b.mouse.click(8, 788);
  await b.waitForTimeout(400);
  await b.keyboard.type("moon", { delay: 140 });
  await b.waitForTimeout(3000);
  const pb = () => b.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "null"));
  h.mark("B after its find", await pb());
  await b.screenshot({ path: `${h.dir}/tabB-after-find.png` });
  await a.bringToFront();
  await h.sleep(1500);
  h.mark("A storage now", await pocket(h));
  await h.page.reload();
  await b.reload();
  await h.sleep(8000);
  h.mark("A after reload", await pocket(h));
  h.mark("B after reload", await pb());
  await b.screenshot({ path: `${h.dir}/tabB-reloaded.png` });
  await h.shot("tabA-reloaded");
  await b.close();
}

export const sessions = [
  { name: "secrets-r4", audio: true, run: secrets },
  { name: "two-tabs", run: twoTabs },
];
