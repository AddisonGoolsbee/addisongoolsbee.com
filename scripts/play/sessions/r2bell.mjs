const box = (h, sel) =>
  h.page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  }, sel);
const mid = (b) => [b[0] + b[2] / 2, b[1] + b[3] / 2];
const hits = (h) => h.page.evaluate(() => document.querySelector("[data-hits]")?.getAttribute("data-hits") ?? null);

async function fling(h, to, steps = 10) {
  const m = await box(h, "[data-testid=moon]");
  const [x0, y0] = mid(m);
  await h.move(x0, y0);
  await h.page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await h.page.mouse.move(x0 + ((to[0] - x0) * i) / steps, y0 + ((to[1] - y0) * i) / steps);
    await h.sleep(16);
  }
  await h.page.mouse.up();
}

async function bell(h) {
  await h.goto("/");
  await h.sleep(7000);
  await h.page.mouse.click(20, 780);
  h.mark("bell element", { box: await box(h, "[data-hits]"), hits: await hits(h) });
  for (let i = 1; i <= 8 && (await hits(h)) !== "3"; i++) {
    const m = await box(h, "[data-testid=moon]");
    const [x0, y0] = mid(m);
    const target = [1014, 400];
    const dx = target[0] - x0;
    const dy = target[1] - y0;
    const k = 300 / Math.hypot(dx, dy);
    await h.sound(`throw ${i}`);
    await fling(h, [x0 + dx * k, y0 + dy * k], 6);
    await h.sleep(3000);
    h.mark(`after throw ${i}`, { moon: await box(h, "[data-testid=moon]"), hits: await hits(h) });
    await h.shot(`throw-${i}`);
  }
  await h.sleep(3000);
  const b = await box(h, "[data-hits]");
  h.mark("loose bell", b);
  await h.shot("loose-bell");
  if (b) {
    await h.sound("click the bell");
    await h.click(...mid(b));
    await h.sleep(2500);
    await h.shot("bell-clicked");
  }
  await h.sound("end");
  h.mark("pocket", await h.page.evaluate(() => localStorage.getItem("pocket")));
}

export const sessions = [{ name: "bell", audio: true, run: bell }];
