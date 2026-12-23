import { turn } from "./common.mjs";
import { hud } from "./nav.mjs";
import { click } from "./moon3.mjs";
import { seek, pitchTo } from "./r2finds.mjs";
import { toDoor } from "./r2crates.mjs";

const pocket = (h) => h.page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}"));

async function step(h, label, keys, ms) {
  await h.hold(keys, ms);
  await h.sleep(400);
  const s = await hud(h);
  h.mark(label, { pos: s.pos, place: s.place, hover: s.hover });
  return s;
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



export const sessions = [{ name: "crates-tag-right", run: tagAt(-1) }];
