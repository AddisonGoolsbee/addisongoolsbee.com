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
  await h.move(hf.box[0] + hf.box[2] / 2, hf.box[1] + hf.box[3] / 2);
  for (let i = 0; i < n; i++) {
    await h.page.mouse.down();
    await h.sleep(40);
    await h.page.mouse.up();
    await h.sleep(150);
  }
}

async function fling(h, to) {
  const m = await box(h, "[data-testid=moon]");
  const [x0, y0] = mid(m);
  await h.move(x0, y0);
  await h.page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await h.page.mouse.move(x0 + ((to[0] - x0) * i) / 10, y0 + ((to[1] - y0) * i) / 10);
    await h.sleep(16);
  }
  await h.page.mouse.up();
}

async function bellGoose(h) {
  await h.goto("/");
  await h.sleep(7000);
  await h.page.mouse.click(20, 780);
  await h.sleep(500);
  for (let i = 1; i <= 4; i++) {
    h.mark(`moon before throw ${i}`, await box(h, "[data-testid=moon]"));
    await h.sound(`moon behind card ${i}`);
    await fling(h, [900, 380]);
    await h.sleep(2500);
    await h.shot(`hit-${i}`);
    h.mark(`moon after throw ${i}`, await box(h, "[data-testid=moon]"));
  }
  await h.sound("after throws");
  await h.sleep(2000);
  h.mark("pocket after throws", await pocket(h));
  const face = [270, 330];
  for (let i = 1; i <= 10; i++) {
    await h.sound(`face press ${i}`);
    await h.click(...face);
    await h.sleep(600);
  }
  await h.sleep(2500);
  await h.shot("after-10-face");
  await h.sound("click goose");
  await h.click(...face);
  await h.sleep(2000);
  await h.shot("goose-click");
  await h.sound("end");
  h.mark("pocket", await pocket(h));
}

async function normalize(h) {
  await h.goto("/");
  await h.sleep(7000);
  await highFives(h, 12);
  await h.sleep(4000);
  await h.shot("pixelated");
  for (const word of ["normalize", "reset"]) {
    await h.page.mouse.click(20, 780);
    await h.sleep(500);
    await h.type(word, 140);
    for (const s of [2, 6, 12]) {
      await h.sleep(s === 2 ? 2000 : s === 6 ? 4000 : 6000);
      await h.shot(`${word}-${s}s`);
    }
    h.mark("pocket after " + word, await pocket(h));
  }
}

async function twoTabs2(h) {
  const a = h.page;
  const b = await a.context().newPage();
  await h.goto("/");
  await b.goto(new URL("/", a.url()).href);
  await h.sleep(7000);
  await highFives(h, 26);
  await h.sleep(3000);
  h.mark("A after find 1", await pocket(h));
  await b.bringToFront();
  await b.mouse.click(20, 780);
  await b.waitForTimeout(400);
  await b.keyboard.type("moon", { delay: 140 });
  await b.waitForTimeout(3000);
  const pb = () => b.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "null"));
  h.mark("B after its find", await pb());
  await a.bringToFront();
  await h.sleep(1000);
  await h.page.mouse.click(20, 780);
  await h.sleep(400);
  await h.type("party", 140);
  await h.sleep(5000);
  h.mark("A after find 2 (party)", await pocket(h));
  await h.type("party", 140);
  await h.sleep(5000);
  await b.reload();
  await h.page.reload();
  await h.sleep(8000);
  h.mark("A after reload", await pocket(h));
  h.mark("B after reload", await pb());
  await b.close();
}

export const sessions = [
  { name: "bell-goose", audio: true, run: bellGoose },
  { name: "normalize", run: normalize },
  { name: "two-tabs-2", run: twoTabs2 },
];
