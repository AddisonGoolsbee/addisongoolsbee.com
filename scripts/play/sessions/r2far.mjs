import { toMoon, lock, turn } from "./common.mjs";
import { navTo, hud, sweepAll } from "./nav.mjs";
import { click } from "./moon3.mjs";
import { pitchTo, seek } from "./r2finds.mjs";

const found = (h) => h.page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? []);
const items = (h) => h.page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}").items ?? []);
const onSphere = (d) => {
  const l = Math.hypot(...d);
  return d.map((v) => (v / l) * 36);
};
const DUST = onSphere([-0.62, -0.68, -0.39]);
const HENGE = onSphere([0.18, -0.55, 1]);

async function plantFlag(h) {
  if ((await hud(h)).flag !== "held") return;
  await pitchTo(h, -40);
  await click(h);
  await h.sleep(800);
  await pitchTo(h, 0);
  h.mark("flag after plant", (await hud(h)).flag);
}

async function dust(h) {
  await toMoon(h);
  await lock(h);
  await plantFlag(h);
  const r = await navTo(h, DUST, { stop: 2.2, label: "to dust", maxMs: 240000 });
  h.mark("at dust", { d: r && r.d, hud: await hud(h) });
  await h.shot("at-dust");
  const s = await seek(h, /dust|mound/, { yaw: [-120, 120], pit: [-75, 0], step: 8 });
  h.mark("dust seek", s);
  await h.shot("dust-aimed");
  if (s) {
    await h.sound("tap mound");
    await click(h);
    await h.sleep(2000);
    await h.shot("dust-tapped");
  }
  h.mark("found", { found: await found(h), items: await items(h) });
}

async function henge(h) {
  await toMoon(h);
  await lock(h);
  await plantFlag(h);
  const r = await navTo(h, HENGE, { stop: 6, label: "to henge", maxMs: 240000 });
  h.mark("at henge", { d: r && r.d, hud: await hud(h) });
  await h.shot("at-henge");
  const seen = await sweepAll(h, { yaw: [-180, 180], pit: [-60, 20], step: 12 });
  h.mark("henge seen", seen);
  await h.shot("henge-swept");
  const jug = await seek(h, /jug/, { yaw: [-180, 180], pit: [-70, 0], step: 8 });
  h.mark("jug seek", jug);
  if (jug) {
    await h.sound("pick jug");
    await click(h);
    await h.sleep(1000);
    h.mark("holding", await hud(h));
    await h.shot("jug-held");
    const stone = await seek(h, /stone|slab|tower/, { yaw: [-180, 180], pit: [-50, 10], step: 8 });
    h.mark("stone seek", stone);
    await h.sound("throw jug at stone");
    await click(h);
    await h.sleep(2500);
    await h.shot("jug-thrown");
    h.mark("after throw", await hud(h));
  }
  h.mark("found", { found: await found(h), items: await items(h) });
}

async function dust2(h) {
  await toMoon(h);
  await lock(h);
  await plantFlag(h);
  const r = await navTo(h, DUST, { stop: 0.9, label: "to dust", maxMs: 240000 });
  h.mark("at dust", { d: r && r.d, hud: await hud(h) });
  await h.hold("KeyS", 500);
  await h.shot("at-dust");
  const s = await seek(h, /dust|mound/, { yaw: [-180, 180], pit: [-80, -10], step: 8 });
  h.mark("dust seek", s);
  await h.shot("dust-aimed");
  if (s) {
    await h.sound("tap mound");
    await click(h);
    await h.sleep(2000);
    await h.shot("dust-tapped");
  }
  h.mark("found", { found: await found(h), items: await items(h) });
}

export const sessions = [
  { name: "far-dust2", audio: true, run: dust2 },
  { name: "far-dust", audio: true, run: dust },
  { name: "far-henge", audio: true, run: henge },
];
