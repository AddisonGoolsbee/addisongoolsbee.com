import { toMoon, lock } from "./common.mjs";
import { navTo, hud } from "./nav.mjs";
import { click } from "./moon3.mjs";
import { pitchTo, seek } from "./r2finds.mjs";

const DIP = [-0.1476, 0.9492, -0.2778].map((v) => v * 36);
const pocket = (h) => h.page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}"));

async function claimed(h) {
  await toMoon(h);
  await lock(h);
  let s = await hud(h);
  h.mark("flag after lock", s.flag);
  if (s.flag !== "held") {
    const f = await seek(h, /flag/, { yaw: [-90, 90], pit: [-75, -10], step: 8 });
    h.mark("flag seek", f);
    if (f) await click(h);
    await h.sleep(600);
    h.mark("flag now", (await hud(h)).flag);
  }
  const r = await navTo(h, DIP, { stop: 0.8, label: "to dip", maxMs: 90000 });
  h.mark("at dip", { d: r && r.d, hud: await hud(h) });
  await pitchTo(h, 15);
  await h.shot("at-dip");
  const t0 = Date.now();
  let rides = 0;
  let last = (await hud(h)).pos;
  while (Date.now() - t0 < 180000) {
    s = await hud(h);
    if (s.pos !== last) {
      h.mark("moved", s.pos);
      last = s.pos;
    }
    if (s.riding === "true") {
      rides++;
      h.mark("riding", s);
      await h.shot("riding-" + rides);
      await pitchTo(h, -80);
      await click(h);
      await h.sleep(800);
      h.mark("after plant", { hud: await hud(h), found: (await pocket(h)).found });
      await h.shot("planted-" + rides);
      if (JSON.stringify((await pocket(h)).found).includes("claimed")) break;
      await pitchTo(h, 15);
      continue;
    }
    await h.hold("Space", 250);
    await h.sleep(500);
  }
  h.mark("pocket", await pocket(h));
}

export const sessions = [{ name: "moonlet-claim", audio: true, run: claimed }];
