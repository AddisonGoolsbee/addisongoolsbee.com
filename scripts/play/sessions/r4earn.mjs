const boxOf = async (h, id) => {
  const b = await h.page.getByTestId(id).first().boundingBox({ timeout: 4000 }).catch(() => null);
  return b && [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)];
};
const plain = (h) =>
  h.page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem("pocket") ?? "{}");
    const f = p.found ?? [];
    return { items: p.items ?? [], found: f.filter((x) => !x.startsWith("word:")), words: f.filter((x) => x.startsWith("word:")).length };
  });

async function earn(h) {
  await h.goto("/");
  await h.page.getByTestId("blurb").first().waitFor({ timeout: 60000 });
  await h.sleep(5000);
  h.mark("corner element", await h.page.evaluate(() => {
    const el = document.querySelector("[data-testid=backstage-corner]");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], hidden: el.getAttribute("aria-hidden"), pe: getComputedStyle(el).pointerEvents, state: el.dataset.state };
  }));
  const corner = await boxOf(h, "backstage-corner");
  h.mark("curled corner", corner);
  await h.shot("before-corner");
  if (corner) {
    const [x0, y0] = [corner[0] + corner[2] * 0.7, corner[1] + corner[3] * 0.7];
    await h.move(x0, y0, 6);
    await h.sleep(500);
    await h.shot("corner-hover");
    await h.page.mouse.down();
    for (let s = 1; s <= 30; s++) {
      await h.page.mouse.move(x0 - s * 30, y0 - s * 18);
      await h.sleep(20);
    }
    await h.page.mouse.up();
    await h.sleep(2500);
    await h.shot("turned-over");
    h.mark("after corner drag", { pocket: await plain(h), backstage: await boxOf(h, "backstage") });
    for (const id of ["backstage-tally", "backstage-mouse-hole", "backstage-dust", "backstage-jug-water", "backstage-stage-door", "backstage-back-corner"]) {
      const b = await boxOf(h, id);
      if (!b || b[0] < 0 || b[1] < 0 || b[0] > h.W || b[1] > h.H) {
        h.mark("not on screen " + id, b);
        continue;
      }
      const before = await plain(h);
      await h.click(b[0] + b[2] / 2, b[1] + b[3] / 2, { steps: 5 });
      await h.sleep(1800);
      await h.shot("clicked-" + id);
      const after = await plain(h);
      h.mark("clicked " + id, { newFound: after.found.filter((x) => !before.found.includes(x)), newItems: after.items.filter((x) => !before.items.includes(x)), url: new URL(h.page.url()).pathname });
    }
  }
  await h.goto("/");
  await h.page.getByTestId("blurb").first().waitFor({ timeout: 60000 });
  await h.sleep(5000);
  await h.page.mouse.click(5, h.H - 10);
  await h.type("moon", 140);
  await h.sleep(2500);
  const pouch = await boxOf(h, "pocket-pouch");
  h.mark("pouch", pouch);
  if (pouch) {
    const [cx, cy] = [pouch[0] + pouch[2] / 2, pouch[1] + pouch[3] / 2];
    for (let attempt = 1; attempt <= 2 && !(await plain(h)).items.includes("lint"); attempt++) {
      await h.page.mouse.move(cx, cy);
      await h.page.mouse.down();
      for (let k = 0; k < 8; k++) {
        const from = k % 2 ? cx + 50 : cx - 50;
        const to = k % 2 ? cx - 50 : cx + 50;
        for (let s = 1; s <= 3; s++) {
          await h.page.mouse.move(from + ((to - from) * s) / 3, cy);
          await h.sleep(8);
        }
      }
      await h.page.mouse.move(cx, cy);
      await h.page.mouse.up();
      await h.sleep(1500);
      await h.shot("shook-" + attempt);
      h.mark("after shake " + attempt, await plain(h));
    }
  }
  h.mark("pocket at end", await plain(h));
}

import { sessions as sec } from "./r4secrets.mjs";

export const sessions = [{ name: "earn", audio: true, run: earn }, ...sec];
