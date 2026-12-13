import { toMoon, lock, turn, pitch, centre } from "./common.mjs";
import { navTo, sweep, hud, TARGETS } from "./nav.mjs";
import { click } from "./moon3.mjs";

async function loft(h) {
  await toMoon(h);
  await lock(h);
  const r = await navTo(h, TARGETS.rope, { stop: 2, label: "to rope", maxMs: 80000 });
  h.mark("arrived rope", r && r.d);
  h.mark("hot at", await sweep(h, { yaw: [-60, 60], pit: [-20, 35], step: 10 }));
  h.mark("hud", await hud(h));
  await click(h);
  for (let i = 0; i < 8; i++) {
    await h.sleep(2000);
    await h.shot("ride-" + i);
    h.mark("hud", await hud(h));
  }
  await h.hold("KeyW", 3000);
  await h.shot("walk-1");
  h.mark("hud", await hud(h));
  await h.hold("KeyW", 4000);
  await h.sleep(3000);
  await h.shot("at-door");
  h.mark("hud", await hud(h));
  h.mark("url", h.page.url());
  await h.hold("Space", 300);
  await h.hold("KeyW", 3000);
  await h.sleep(3000);
  await h.shot("into-door");
  h.mark("url after door", h.page.url());
  h.mark("hud", await hud(h));
  await turn(h, 180, 600);
  await h.hold("KeyW", 5000);
  await h.sleep(1000);
  await h.shot("back-to-grip");
  h.mark("hot back", await sweep(h, { yaw: [-60, 60], pit: [-30, 40], step: 10 }));
  h.mark("hud", await hud(h));
  await click(h);
  for (let i = 0; i < 6; i++) {
    await h.sleep(2000);
    await h.shot("down-" + i);
    h.mark("hud", await hud(h));
  }
  h.mark("storage", await h.storage());
}

async function abuseMoon(h) {
  await h.goto("/");
  await h.sleep(5000);
  await h.page.mouse.click(5, h.H - 10);
  await h.type("moon", 120);
  await h.sleep(1200);
  let n = 0;
  while (n < 8 && !h.page.url().includes("/moon")) {
    const m = (await h.census("c" + n)).find((i) => i.id === "moon");
    if (!m) break;
    n++;
    await h.click(...centre(m));
    await h.sleep(200);
    if (n > 1) for (let i = 0; i < 4; i++) await h.page.mouse.click(400 + i * 80, 300 + i * 40);
    await h.sleep(500);
  }
  h.mark("clicks", n);
  await h.page.setViewportSize({ width: 900, height: 700 });
  await h.sleep(1500);
  await h.page.setViewportSize({ width: 1280, height: 800 });
  await h.sleep(9000);
  await h.shot("moon-after-abuse");
  h.mark("url", h.page.url());
  h.mark("hud", await hud(h));
  const other = await h.page.context().newPage();
  await other.goto("about:blank");
  await other.bringToFront();
  await h.sleep(5000);
  await h.page.bringToFront();
  await other.close();
  await h.sleep(3000);
  await h.shot("tab-back");
  await lock(h);
  await h.hold("KeyW", 2500);
  h.mark("hud before reload", await hud(h));
  await h.page.reload();
  await h.sleep(12000);
  await h.shot("reloaded-moon");
  h.mark("after reload", { url: h.page.url(), hud: await hud(h), pocket: (await h.storage())?.pocket });
  await h.page.goBack();
  await h.sleep(8000);
  await h.shot("back");
  h.mark("after back", { url: h.page.url(), pocket: (await h.storage())?.pocket });
  await h.page.goForward();
  await h.sleep(10000);
  await h.shot("forward");
  h.mark("after forward", { url: h.page.url(), hud: await hud(h), pocket: (await h.storage())?.pocket });
  for (let i = 0; i < 40; i++) await h.page.keyboard.press(["KeyW", "Space", "KeyA", "KeyE", "KeyQ", "Escape", "KeyD"][i % 7], { delay: 20 });
  await h.sleep(2000);
  await h.shot("mashed-on-moon");
  h.mark("after moon mash", { url: h.page.url(), hud: await hud(h) });
  h.mark("storage", await h.storage());
}

export const sessions = [
  { name: "loft", run: loft },
  { name: "abuse-moon", run: abuseMoon },
];
