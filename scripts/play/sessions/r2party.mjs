import { centre } from "./common.mjs";

const vis = (h, id) =>
  h.page.evaluate((id) => {
    const e = document.querySelector(`[data-testid=${id}]`);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return { box: [r.x | 0, r.y | 0, r.width | 0, r.height | 0], op: cs.opacity, state: e.dataset.state ?? null };
  }, id);

async function party(h) {
  await h.goto("/");
  await h.sleep(7000);
  await h.shot("calm");
  for (let round = 1; round <= 3; round++) {
    await h.page.mouse.click(8, h.H - 12);
    await h.sleep(400);
    const t0 = Date.now();
    await h.type("party", 120);
    await h.page.waitForFunction(() => !document.querySelector("[data-testid=blurb]")?.checkVisibility?.(), null, { timeout: 60000 }).catch(() => {});
    h.mark(`round ${round} entered`, { ms: Date.now() - t0 });
    await h.sleep(4000);
    await h.shot(`r${round}-party`);
    h.mark(`round ${round} fps in party`, await h.fpsNow(2000));
    const nav = (await h.census("nav" + round)).find((i) => i.text === "party");
    const t1 = Date.now();
    await h.click(...centre(nav));
    for (let i = 0; i < 10; i++) {
      await h.shot(`r${round}-out-${i}`);
      await h.sleep(250);
    }
    await h.page.waitForFunction(() => document.querySelector("[data-testid=blurb]")?.checkVisibility?.(), null, { timeout: 60000 }).catch(() => {});
    h.mark(`round ${round} left`, { ms: Date.now() - t1, moon: await vis(h, "moon"), blurb: await vis(h, "blurb") });
    await h.sleep(3000);
    await h.shot(`r${round}-after-3s`);
    h.mark(`round ${round} after 3 s`, { moon: await vis(h, "moon"), confetti: await h.page.evaluate(() => document.querySelectorAll("canvas").length) });
  }
}

export const sessions = [{ name: "party-exits", frameEvery: 500, run: party }];
