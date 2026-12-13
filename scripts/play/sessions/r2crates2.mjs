import { turn } from "./common.mjs";
import { hud, sweepAll } from "./nav.mjs";
import { click } from "./moon3.mjs";
import { seek, pitchTo } from "./r2finds.mjs";
import { toDoor } from "./r2crates.mjs";

const hover = (h) => h.page.evaluate(() => document.querySelector("[data-testid=moon-world]")?.dataset.hover ?? "");
const pocket = (h) => h.page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}"));

async function step(h, label, keys, ms) {
  await h.hold(keys, ms);
  await h.sleep(400);
  const s = await hud(h);
  h.mark(label, { pos: s.pos, place: s.place, hover: s.hover });
  return s;
}

async function over(h) {
  await toDoor(h);
  await h.hold("KeyS", 1200);
  await turn(h, 90, 500);
  for (let i = 0; i < 3; i++) await step(h, "to rail " + i, ["KeyW", "Space"], 500);
  await turn(h, -90, 500);
  await h.shot("facing-crates");
  let top = 0;
  for (let i = 0; i < 8; i++) {
    const s = await step(h, "up " + i, ["KeyW", "Space"], 600);
    top = Math.max(top, Number(s.pos.split(" ")[1]));
    if (i % 2) await h.shot("up-" + i);
  }
  h.mark("top y", top);
  for (let i = 0; i < 10; i++) {
    const s = await step(h, "over " + i, "KeyW", 1200);
    if (/tag|price/.test(s.hover)) break;
    if (i % 2) await h.shot("over-" + i);
  }
  h.mark("seen on the far side", await sweepAll(h, { pit: [-60, 40], step: 12 }));
  for (const t of [90, -90]) {
    await turn(h, t, 400);
    for (let i = 0; i < 4; i++) await step(h, `walk ${t} ${i}`, "KeyW", 1500);
    await h.shot("walk-" + t);
    const tag = await seek(h, /tag|price/, { yaw: [-180, 180], pit: [-60, 40], step: 10 });
    h.mark("tag seek " + t, tag);
    if (tag) {
      await click(h);
      await h.sleep(2000);
      await h.shot("tag-tapped");
      break;
    }
  }
  h.mark("pocket", await pocket(h));
}

async function corner(h) {
  await toDoor(h);
  await h.hold("KeyS", 1200);
  await turn(h, 90, 500);
  for (let i = 0; i < 3; i++) await step(h, "to rail " + i, ["KeyW", "Space"], 500);
  await turn(h, -90, 500);
  for (let i = 0; i < 8; i++) await step(h, "up " + i, ["KeyW", "Space"], 600);
  for (let i = 0; i < 6; i++) await step(h, "over " + i, "KeyW", 1200);
  await turn(h, 90, 400);
  for (let i = 0; i < 4; i++) await step(h, "along " + i, "KeyW", 1500);
  await h.shot("corner");
  await turn(h, -90, 400);
  for (let k = 0; k < 4; k++) {
    const tag = await seek(h, /tag|price/, { yaw: [-180, 180], pit: [-89, -35], step: 12 });
    h.mark("tag seek " + k, { tag, hud: await hud(h) });
    if (tag) {
      await h.shot("tag-aimed");
      await click(h);
      await h.sleep(2000);
      await h.shot("tag-tapped");
      break;
    }
    await pitchTo(h, 0);
    await step(h, "down " + k, "KeyW", 450);
  }
  h.mark("pocket", await pocket(h));
}

export const sessions = [
  { name: "crates-corner", run: corner },
];
