import { toMoon, lock, turn, pitch } from "./common.mjs";
import { navTo, sweep, hud, TARGETS } from "./nav.mjs";
import { click } from "./moon3.mjs";

const hover = (h) => h.page.evaluate(() => document.querySelector("[data-testid=moon-world]")?.dataset.hover ?? "");

async function door(h) {
  await toMoon(h);
  await lock(h);
  const r = await navTo(h, TARGETS.rope, { stop: 1.6, label: "to rope", maxMs: 80000 });
  h.mark("arrived rope", r && r.d);
  await h.hold("KeyS", 250);
  const at = await sweep(h, { yaw: [-60, 60], pit: [-20, 35], step: 8 });
  h.mark("rope", { at, hud: await hud(h) });
  await click(h);
  for (let i = 0; i < 12 && (await hud(h)).mode === "line"; i++) await h.sleep(1000);
  await h.sleep(1500);
  await h.shot("off-the-line");
  h.mark("on loft", await hud(h));
  let seen = "";
  for (let i = 0; i < 14 && !/door/.test(seen); i++) {
    await h.hold("KeyW", 700);
    await h.sleep(300);
    seen = await hover(h);
    h.mark("step " + i, { hover: seen, pos: (await hud(h)).pos });
  }
  await h.shot("at-door");
  if (/door/.test(seen)) {
    for (let k = 1; k <= 3; k++) {
      await h.sound("tap door " + k);
      await click(h);
      await h.sleep(1500);
      await h.shot("door-tap-" + k);
    }
    await h.sound("walk into door");
    await h.hold("KeyW", 2000);
    await h.sleep(1500);
    h.mark("after door", { hud: await hud(h), url: h.page.url() });
  }
  await h.sound("end");
  h.mark("found", await h.page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? []));
}

export const sessions = [{ name: "loft-door", audio: true, run: door }];
