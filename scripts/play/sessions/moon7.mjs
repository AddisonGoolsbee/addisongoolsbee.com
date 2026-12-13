import { toMoon, lock, turn, pitch, pano, centre } from "./common.mjs";
import { navTo, sweep, hot, pose, hud, TARGETS } from "./nav.mjs";
import { labels, click, grabTurn } from "./moon3.mjs";

async function plantFlag(h) {
  await pitch(h, -40);
  await click(h);
  await h.sleep(800);
  await pitch(h, 40);
}

async function hatch(h) {
  await toMoon(h);
  await lock(h);
  await plantFlag(h);
  await turn(h, 34);
  const r = await navTo(h, TARGETS.hatch, { stop: 1.8, label: "to hatch" });
  h.mark("arrived hatch", r && r.d);
  await h.shot("at-hatch"); h.mark("hud", await hud(h));
  const s = await sweep(h, { yaw: [-180, 180], pit: [-75, -15], step: 12 });
  h.mark("hot at", s);
  await h.shot("hot-wheel"); h.mark("hud", await hud(h));
  h.mark("labels", await labels(h, "w0"));
  if (s) {
    await click(h);
    await h.sleep(1500);
    await h.shot("wheel-click");
    await h.page.mouse.down();
    await h.sleep(1500);
    await h.shot("wheel-pressed");
    await h.page.mouse.up();
    await grabTurn(h, { dir: 1, turns: 4, ms: 7000, r: 90 });
    await h.sleep(1500);
    await h.shot("wheel-cw"); h.mark("hud", await hud(h));
    h.mark("hot after cw", await hot(h));
    await grabTurn(h, { dir: -1, turns: 4, ms: 7000, r: 90 });
    await h.sleep(1500);
    await h.shot("wheel-ccw"); h.mark("hud", await hud(h));
    for (let i = 0; i < 10; i++) {
      await click(h);
      await h.sleep(350);
    }
    await h.sleep(1500);
    await h.shot("wheel-10-clicks");
    await h.page.mouse.down();
    for (let i = 0; i < 50; i++) await h.look(10, 0, { ms: 40, steps: 1 });
    await h.page.mouse.up();
    await h.sleep(1500);
    await h.shot("wheel-dragged"); h.mark("hud", await hud(h));
  }
  await pitch(h, 30);
  await h.hold("KeyW", 3000);
  await h.sleep(5000);
  await h.shot("stepped-on");
  h.mark("url", h.page.url());
  h.mark("storage", await h.storage());
}

async function pad(h) {
  await toMoon(h);
  await lock(h);
  await plantFlag(h);
  await turn(h, -66);
  const r = await navTo(h, TARGETS.pad, { stop: 0.9, label: "to pad" });
  h.mark("arrived pad", r && r.d);
  await pitch(h, -80);
  await h.sleep(600);
  await h.shot("on-pad-down");
  await pitch(h, 80);
  await h.sleep(5000);
  await h.shot("stood-5s"); h.mark("hud", await hud(h));
  await h.press("Space");
  for (let i = 0; i < 5; i++) {
    await h.sleep(1200);
    await h.shot("jump-" + i);
  }
  await h.hold("Space", 2500);
  await h.sleep(4000);
  await h.shot("hold-jump"); h.mark("hud", await hud(h));
  await pitch(h, -80);
  await h.sleep(500);
  h.mark("hot on pad", await hot(h));
  await click(h);
  await h.sleep(1500);
  await h.shot("pad-clicked");
  h.mark("url", h.page.url());
  h.mark("pose", await pose(h));
  h.mark("storage", await h.storage());
}

async function rope(h) {
  await toMoon(h);
  await lock(h);
  await plantFlag(h);
  const r = await navTo(h, TARGETS.rope, { stop: 2, label: "to rope", maxMs: 80000 });
  h.mark("arrived rope", r && r.d);
  await h.shot("at-rope"); h.mark("hud", await hud(h));
  
  const s = await sweep(h, { yaw: [-180, 180], pit: [-20, 35], step: 12 });
  h.mark("hot at", s);
  await h.shot("rope-hot"); h.mark("hud", await hud(h));
  if (s) {
    await click(h);
    await h.sleep(1500);
    await h.shot("rope-click");
    await h.page.mouse.down();
    await h.sleep(2500);
    await h.shot("rope-held"); h.mark("hud", await hud(h));
    await h.page.mouse.up();
    await h.hold("KeyW", 2000);
    await h.shot("rope-w"); h.mark("hud", await hud(h));
    await h.hold("Space", 1000);
    for (let i = 0; i < 6; i++) {
      await h.sleep(1500);
      await h.shot("rope-after-" + i);
    }
  }
  h.mark("url", h.page.url());
  h.mark("pose", await pose(h));
  h.mark("storage", await h.storage());
}

export const sessions = [
  { name: "hatch5", run: hatch },
  { name: "rope5", run: rope },
];
