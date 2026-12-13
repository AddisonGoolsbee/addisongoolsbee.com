import { toMoon, lock, turn, pitch, pano, where } from "./common.mjs";
import { aim, approach, blob, COLOURS } from "./aim.mjs";
import { labels, click, grabTurn } from "./moon3.mjs";

export async function reachHatch(h) {
  await turn(h, 34);
  await h.hold("KeyW", 13000);
  await where(h, "trail 13s");
  const b = await approach(h, COLOURS.lid, { maxMs: 30000, until: (b) => b.n > 40000 || b.y > h.H * 0.68, label: "to lid", stride: 900 });
  await h.shot("near-lid");
  await pitch(h, -35);
  await aim(h, COLOURS.lid, { tries: 4 });
  const g = await aim(h, COLOURS.gold, { tries: 3, region: { top: 120 } });
  h.mark("wheel aimed", g && { x: Math.round(g.x), y: Math.round(g.y), n: g.n });
  await h.sleep(400);
  await h.shot("wheel-aimed");
  return { b, g };
}

async function hatch(h) {
  await toMoon(h);
  await lock(h);
  await reachHatch(h);
  h.mark("labels at wheel", await labels(h, "wheel"));
  await click(h);
  await h.sleep(1500);
  await h.shot("wheel-click");
  h.mark("labels after click", await labels(h, "w1"));
  await grabTurn(h, { dir: 1, turns: 4, ms: 6000 });
  await h.sleep(1200);
  await h.shot("wheel-cw");
  h.mark("labels after cw", await labels(h, "w2"));
  await grabTurn(h, { dir: -1, turns: 4, ms: 6000 });
  await h.sleep(1200);
  await h.shot("wheel-ccw");
  await h.page.mouse.down();
  for (let i = 0; i < 40; i++) await h.look(12, 0, { ms: 50, steps: 1 });
  for (let i = 0; i < 40; i++) await h.look(0, 12, { ms: 50, steps: 1 });
  await h.page.mouse.up();
  await h.sleep(1200);
  await h.shot("wheel-dragged");
  h.mark("labels end", await labels(h, "w3"));
  await pitch(h, 20);
  await h.hold("KeyW", 2500);
  await h.sleep(5000);
  await h.shot("walked-on-lid");
  h.mark("url", h.page.url());
  h.mark("storage", await h.storage());
}

async function pad(h) {
  await toMoon(h);
  await lock(h);
  await turn(h, -66);
  await approach(h, COLOURS.teal, { maxMs: 25000, until: (b) => b.y > h.H * 0.75 || b.n > 40000, label: "to pad", stride: 800 });
  await pitch(h, -55);
  for (let i = 0; i < 8; i++) {
    const b = await aim(h, COLOURS.teal, { tries: 1, vertical: false, tol: 40 });
    h.mark("pad under", b && { x: Math.round(b.x), y: Math.round(b.y), n: b.n });
    if (!b || b.y > h.H * 0.85) break;
    await h.hold("KeyW", 350);
    await h.sleep(300);
  }
  await pitch(h, -30);
  await h.shot("centred");
  await h.sleep(4000);
  await h.shot("stood-4s");
  await pitch(h, 85);
  await h.press("Space");
  for (let i = 0; i < 5; i++) {
    await h.sleep(1200);
    await h.shot("jump-" + i);
  }
  h.mark("url", h.page.url());
  await where(h, "after pad jump");
  h.mark("storage", await h.storage());
}

async function rock(h) {
  await toMoon(h);
  await lock(h);
  await pitch(h, -35);
  const region = { top: Math.round(h.H * 0.5) };
  const b = await approach(h, COLOURS.ink, { maxMs: 20000, until: (b) => b.y > h.H * 0.72, label: "to rock", region, stride: 600 });
  await aim(h, COLOURS.ink, { tries: 3, region });
  await h.sleep(400);
  await h.shot("rock-aimed");
  h.mark("labels at rock", await labels(h, "rock"));
  await click(h);
  await h.sleep(1200);
  await h.shot("rock-click");
  h.mark("labels after click", await labels(h, "rk1"));
  h.mark("pocket", (await h.storage())?.pocket);
  await pitch(h, 50);
  const g = await aim(h, COLOURS.gold, { tries: 3 });
  h.mark("light", g && { x: Math.round(g.x), y: Math.round(g.y), n: g.n });
  await h.page.mouse.down();
  await h.sleep(900);
  await h.page.mouse.up();
  for (let i = 0; i < 6; i++) {
    await h.sleep(700);
    await h.shot("thrown-" + i);
  }
  h.mark("labels after throw", await labels(h, "rk2"));
  h.mark("storage", await h.storage());
}

async function rope(h) {
  await toMoon(h);
  await lock(h);
  for (let i = 0; i < 6; i++) {
    await h.hold("KeyW", 4500);
    await h.shot("walk-" + i);
    await where(h, "rope walk " + i);
  }
  await pano(h, "foot", 8);
  h.mark("labels", await labels(h, "rope"));
  await pitch(h, 30);
  await click(h);
  await h.press("Space");
  await h.sleep(2000);
  await h.shot("jump-at-rope");
  h.mark("labels after", await labels(h, "rope2"));
  h.mark("storage", await h.storage());
}

export const sessions = [
  { name: "hatch3", run: hatch },
  { name: "pad3", run: pad },
  { name: "rock3", run: rock },
  { name: "rope3", run: rope },
];
