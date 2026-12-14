const boxOf = async (h, sel) =>
  h.page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  }, sel);

async function berry(h) {
  await h.goto("/");
  await h.page.getByTestId("blurb").first().waitFor({ timeout: 60000 });
  await h.sleep(6000);
  const ids = await h.page.evaluate(() => [...document.querySelectorAll("[data-testid^=destination-]")].map((e) => {
    const r = e.getBoundingClientRect();
    return { id: e.dataset.testid, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], cursor: getComputedStyle(e).cursor };
  }));
  h.mark("destinations", ids);
  await h.shot("home");
  const b = ids.find((d) => /berry/.test(d.id) && d.box[2] > 4);
  if (!b) return;
  const [x, y] = [b.box[0] + b.box[2] / 2, b.box[1] + b.box[3] / 2];
  await h.move(x, y, 8);
  await h.sleep(800);
  await h.shot("berry-hover");
  for (let i = 1; i <= 3; i++) {
    await h.sound("berry click " + i);
    await h.click(x, y, { steps: 2 });
    await h.sleep(2500);
    await h.shot("berry-click-" + i);
    h.mark("after berry click " + i, { url: new URL(h.page.url()).pathname, box: await boxOf(h, "[data-testid=destination-berry]"), cues: await h.page.evaluate(() => (window.__sfx?.fired ?? []).slice(-3)) });
    if (!h.page.url().endsWith("/")) break;
  }
  await h.sound("end");
}

export const sessions = [{ name: "berry", audio: true, run: berry }];
