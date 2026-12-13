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

const P = async (h) => (await hud(h)).pos.split(" ").map(Number);

async function walkAxis(h, k, want, tol, label) {
  for (let i = 0; i < 8; i++) {
    const a = await P(h);
    const need = want - a[k];
    if (Math.abs(need) < tol) return a;
    await h.hold("KeyW", Math.min(600, Math.max(120, Math.abs(need) * 220)));
    await h.sleep(400);
    const b = await P(h);
    h.mark(label + " " + i, { from: a, to: b });
    if (Math.abs(want - b[k]) > Math.abs(need)) await turn(h, 180, 400);
  }
  return P(h);
}

function tagAt(side) {
  return async (h) => {
  await toDoor(h);
  await h.hold("KeyS", 1200);
  await turn(h, 90, 500);
  for (let i = 0; i < 3; i++) await step(h, "to rail " + i, ["KeyW", "Space"], 500);
  await turn(h, -90, 500);
  for (let i = 0; i < 8; i++) await step(h, "up " + i, ["KeyW", "Space"], 600);
  for (let i = 0; i < 6; i++) await step(h, "over " + i, "KeyW", 1200);
  await turn(h, side * 90, 400);
  for (let i = 0; i < 9; i++) await step(h, "along " + i, "KeyW", 1500);
  const corner = await P(h);
  h.mark("corner", corner);
  await turn(h, 180, 400);
  await walkAxis(h, 0, corner[0] + (corner[0] < 0 ? 2.3 : -2.3), 0.4, "in");
  await turn(h, 90, 400);
  for (const down of [2.0, 3.2, 1.0]) {
    const at = await walkAxis(h, 1, corner[1] - down * 0.83, 0.3, "down " + down);
    await pitchTo(h, 0);
    await h.shot("spot-" + down);
    const t = await seek(h, /tag|price/, { yaw: [-180, 180], pit: [-89, -15], step: 8 });
    h.mark("tag seek " + down, { t, at, hud: await hud(h) });
    if (t) {
      await h.shot("tag-aimed");
      await click(h);
      await h.sleep(2000);
      await h.shot("tag-tapped");
      break;
    }
    await pitchTo(h, 0);
  }
  h.mark("pocket", await pocket(h));
  };
}

async function push(h, label, max) {
  let last = await P(h);
  let still = 0;
  for (let i = 0; i < max && still < 3; i++) {
    await h.hold(["KeyW", "Space"], 700);
    await h.hold("KeyW", 900);
    await h.sleep(300);
    const b = await P(h);
    const moved = Math.hypot(b[0] - last[0], b[1] - last[1], b[2] - last[2]);
    still = moved < 0.5 ? still + 1 : 0;
    h.mark(label + " " + i, { pos: b, moved: +moved.toFixed(2) });
    last = b;
  }
  return last;
}

async function far(h) {
  await toDoor(h);
  await h.hold("KeyS", 1200);
  await turn(h, 90, 500);
  for (let i = 0; i < 3; i++) await step(h, "to rail " + i, ["KeyW", "Space"], 500);
  await turn(h, -90, 500);
  for (let i = 0; i < 8; i++) await step(h, "up " + i, ["KeyW", "Space"], 600);
  const top = await push(h, "climb", 40);
  await h.shot("top");
  await turn(h, 90, 400);
  const corner = await push(h, "left", 50);
  await h.shot("corner");
  h.mark("corner", { top, corner });
  for (const [k, back] of [[0, 0], [1, 600]]) {
    if (back) {
      await pitchTo(h, 0);
      await turn(h, 135, 400);
      await h.hold("KeyW", back);
      await h.sleep(400);
    }
    const t = await seek(h, /tag|price/, { yaw: [-180, 180], pit: [-89, -10], step: 8 });
    h.mark("tag seek " + k, { t, hud: await hud(h) });
    if (t) {
      await h.shot("tag-aimed");
      await click(h);
      await h.sleep(2000);
      await h.shot("tag-tapped");
      break;
    }
  }
  h.mark("pocket", await pocket(h));
}

export const sessions = [{ name: "crates-tag-right", run: tagAt(-1) }];
