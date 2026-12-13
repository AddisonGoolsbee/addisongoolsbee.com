import { toMoon, lock, turn } from "./common.mjs";
import { navTo, sweep, hud, sweepAll, TARGETS } from "./nav.mjs";
import { click } from "./moon3.mjs";
import { seek } from "./r2finds.mjs";

const hover = (h) => h.page.evaluate(() => document.querySelector("[data-testid=moon-world]")?.dataset.hover ?? "");
const found = (h) => h.page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}"));

export async function toDoor(h, { start = true } = {}) {
  if (start) {
    await toMoon(h);
    await lock(h);
  }
  const r = await navTo(h, TARGETS.rope, { stop: 1.6, label: "to rope", maxMs: 80000 });
  h.mark("arrived rope", r && r.d);
  await h.hold("KeyS", 250);
  h.mark("rope", await sweep(h, { yaw: [-60, 60], pit: [-20, 35], step: 8 }));
  await click(h);
  for (let i = 0; i < 12 && (await hud(h)).mode === "line"; i++) await h.sleep(1000);
  await h.sleep(1500);
  let seen = "";
  for (let i = 0; i < 14 && !/door/.test(seen); i++) {
    await h.hold("KeyW", 700);
    await h.sleep(300);
    seen = await hover(h);
  }
  h.mark("at door", { seen, hud: await hud(h) });
  await h.shot("at-door");
}

function crates(side) {
  return async (h) => {
    await toDoor(h);
    await h.hold("KeyS", 1200);
    await turn(h, side * 90, 500);
    await h.shot("facing-side");
    for (let i = 0; i < 10; i++) {
      await h.hold(["KeyW", "Space"], 500);
      await h.hold("KeyW", 500);
      await h.sleep(500);
      h.mark("climb " + i, await hud(h));
      if (i % 3 === 2) await h.shot("climb-" + i);
    }
    h.mark("around after climb", await sweepAll(h, { pit: [-50, 40], step: 12 }));
    for (const t of [-side * 90, 180]) {
      await turn(h, t, 500);
      for (let i = 0; i < 4; i++) {
        await h.hold(["KeyW", "Space"], 500);
        await h.hold("KeyW", 900);
        await h.sleep(500);
        h.mark("over " + t + " " + i, await hud(h));
      }
      await h.shot("over-" + t);
    }
    const tag = await seek(h, /tag|price/, { yaw: [-180, 180], pit: [-60, 40], step: 10 });
    h.mark("tag seek", tag);
    if (tag) {
      await click(h);
      await h.sleep(2000);
      await h.shot("tag-tapped");
    }
    h.mark("pocket", await found(h));
  };
}

export const sessions = [
  { name: "crates-left", run: crates(-1) },
  { name: "crates-right", run: crates(1) },
];
