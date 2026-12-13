import { toMoon, lock, turn, pitch, pano } from "./common.mjs";
import { navTo, sweep, sweepAll, hud, TARGETS } from "./nav.mjs";
import { click } from "./moon3.mjs";

const toast = (h) => h.page.evaluate(() => document.querySelector("[data-testid=moon-toast]")?.textContent ?? "");
const label = (h) => h.page.evaluate(() => document.querySelector("[data-testid=interact-label]")?.textContent ?? "");

async function arrive(h) {
  await toMoon(h);
  await lock(h);
}

async function look(h) {
  await arrive(h);
  await pitch(h, -35);
  await h.sleep(800);
  await h.shot("flag");
  await pitch(h, 35);
  await pano(h, "level", 8);
  await pitch(h, 35);
  await pano(h, "up35", 8);
  await pitch(h, -35);
  h.mark("things from the landing", await sweepAll(h, { pit: [-50, 40], step: 10 }));
  h.mark("hud", await hud(h));
}

async function hatch(h) {
  await arrive(h);
  await turn(h, 34);
  const r = await navTo(h, TARGETS.hatch, { stop: 2.2, label: "to hatch" });
  h.mark("arrived hatch", r && r.d);
  await h.shot("at-hatch");
  h.mark("things at the hatch", await sweepAll(h, { pit: [-75, 20], step: 8 }));
  await pano(h, "hatch", 6);
}

async function rocks(h) {
  await arrive(h);
  const seen = await sweepAll(h, { pit: [-60, 0], step: 8 });
  h.mark("things", seen);
  const rock = Object.entries(seen).find(([k]) => /rock|stone|boulder/i.test(k));
  h.mark("rock", rock ?? null);
  if (!rock) return;
  const [, at] = rock;
  await turn(h, at.yaw, 300);
  await pitch(h, at.pitch, 300);
  await h.sleep(500);
  h.mark("aim", { hud: await hud(h), label: await label(h) });
  await click(h);
  await h.sleep(1000);
  await h.shot("picked");
  h.mark("after pick", { hud: await hud(h), toast: await toast(h) });
  await pitch(h, 35 - at.pitch, 400);
  for (const [i, how] of [["flick", "flick"], ["click", "click"], ["hold", "hold"]].entries()) {
    const held = (await hud(h)).held;
    h.mark("held before throw " + how, held);
    if (!held) {
      const again = await sweep(h, { yaw: [-40, 40], pit: [-60, -10], step: 8 });
      if (!again) break;
      await click(h);
      await h.sleep(800);
      await pitch(h, 40, 400);
    }
    if (how === "flick") {
      await h.page.mouse.down();
      await h.look(0, -400, { ms: 120, steps: 6 });
      await h.page.mouse.up();
    } else if (how === "click") {
      await click(h);
    } else {
      await h.page.mouse.down();
      await h.sleep(1500);
      await h.page.mouse.up();
    }
    for (let k = 0; k < 6; k++) {
      await h.sleep(1000);
      const t = await toast(h);
      if (t) {
        h.mark("toast " + how, t);
        break;
      }
    }
    await h.shot("thrown-" + how);
    h.mark("after " + how, { hud: await hud(h), toast: await toast(h) });
    if (i === 0) await pitch(h, -40, 300);
  }
  h.mark("storage", await h.storage());
}

async function light(h) {
  await arrive(h);
  await pitch(h, 30);
  const seen = {};
  for (let i = 0; i < 5; i++) {
    const s = await sweepAll(h, { yaw: [-180, 150], pit: [10, 60], step: 15 });
    Object.assign(seen, s);
    await h.shot("sky-" + i);
    await h.hold("Space", 300);
  }
  h.mark("things in the sky", seen);
}

async function loft(h) {
  await arrive(h);
  const r = await navTo(h, TARGETS.rope, { stop: 1.6, label: "to rope", maxMs: 80000 });
  h.mark("arrived rope", r && r.d);
  await h.hold("KeyS", 250);
  const at = await sweep(h, { yaw: [-60, 60], pit: [-20, 35], step: 8 });
  h.mark("rope hot", { at, label: await label(h), hud: await hud(h) });
  await click(h);
  for (let i = 0; i < 6; i++) {
    await h.sleep(2000);
    h.mark("ride", (await hud(h)).mode);
  }
  await h.shot("loft");
  h.mark("things on the loft", await sweepAll(h, { pit: [-40, 30], step: 10 }));
  for (let i = 0; i < 4; i++) {
    await h.hold("KeyW", 1500);
    await h.shot("walk-" + i);
    h.mark("walk " + i, { hud: await hud(h), label: await label(h) });
  }
  h.mark("things at the door", await sweepAll(h, { yaw: [-60, 60], pit: [-20, 30], step: 8 }));
  await click(h);
  await h.sleep(1500);
  await h.shot("door-click");
  await h.hold("KeyW", 2500);
  await h.sleep(2000);
  await h.shot("into-door");
  h.mark("door", { url: h.page.url(), hud: await hud(h), toast: await toast(h) });
  await turn(h, 180, 600);
  await h.hold("KeyW", 3000);
  await h.hold(["KeyW", "Space"], 700);
  await h.hold("KeyW", 1500);
  for (let i = 0; i < 5; i++) {
    await h.sleep(1500);
    await h.shot("jumped-" + i);
    h.mark("jumped " + i, await hud(h));
  }
  await turn(h, 180, 600);
  await h.shot("look-back");
  h.mark("things after the jump", await sweepAll(h, { pit: [-40, 40], step: 12 }));
}

export const sessions = [
  { name: "moon-look", run: look },
  { name: "moon-hatch", run: hatch },
  { name: "moon-rocks", run: rocks },
  { name: "moon-light", run: light },
  { name: "moon-loft", run: loft },
];
