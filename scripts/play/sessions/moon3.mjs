import { toMoon, lock, turn, pitch, pano, where, centre } from "./common.mjs";
import { aim, approach, blob, COLOURS } from "./aim.mjs";

export async function labels(h, label) {
  const c = await h.census(label);
  return c.filter((i) => i.text && !/^(← )?Home$|Mute|Sound|^Your flag/.test(i.text) && i.box[1] > 60).map((i) => i.text.slice(0, 40));
}

export async function click(h, ms = 110) {
  await h.page.mouse.down();
  await h.sleep(ms);
  await h.page.mouse.up();
}

export async function grabTurn(h, { r = 110, turns = 3, ms = 4500, dir = 1 } = {}) {
  await h.page.mouse.down();
  const steps = 40 * turns;
  for (let i = 1; i <= steps; i++) {
    const a = dir * (i / 40) * Math.PI * 2;
    const b = dir * ((i - 1) / 40) * Math.PI * 2;
    await h.look(r * (Math.cos(a) - Math.cos(b)), r * (Math.sin(a) - Math.sin(b)), { ms: ms / steps, steps: 1 });
  }
  await h.page.mouse.up();
}

export async function toHatch(h) {
  await turn(h, 34);
  const b = await approach(h, COLOURS.lid, { maxMs: 40000, until: (b) => b.n > 45000 || b.y > h.H * 0.7, label: "to lid" });
  await where(h, "near lid");
  await aim(h, COLOURS.lid, { tries: 4 });
  await h.sleep(500);
  await h.shot("lid-aimed");
  const g = await aim(h, COLOURS.gold, { tries: 3 });
  h.mark("gold wheel", g && { x: g.x, y: g.y, n: g.n });
  await h.shot("wheel-aimed");
  return b;
}

async function hatch(h) {
  await toMoon(h);
  await lock(h);
  await toHatch(h);
  h.mark("labels at wheel", await labels(h, "wheel"));
  await click(h);
  await h.sleep(1500);
  await h.shot("wheel-click");
  h.mark("labels after click", await labels(h, "w1"));
  await h.page.mouse.down();
  await h.sleep(2000);
  await h.shot("wheel-pressed");
  await h.page.mouse.up();
  await grabTurn(h, { dir: 1 });
  await h.sleep(1500);
  await h.shot("wheel-turned-cw");
  h.mark("labels after cw", await labels(h, "w2"));
  await grabTurn(h, { dir: -1 });
  await h.sleep(1500);
  await h.shot("wheel-turned-ccw");
  await h.page.mouse.down();
  for (let i = 0; i < 30; i++) await h.look(14, 0, { ms: 60, steps: 1 });
  await h.page.mouse.up();
  await h.sleep(1500);
  await h.shot("wheel-dragged-right");
  for (let i = 0; i < 8; i++) {
    await click(h);
    await h.sleep(400);
  }
  await h.sleep(1500);
  await h.shot("wheel-clicked-8");
  h.mark("labels end", await labels(h, "w3"));
  await h.hold("KeyW", 2000);
  await h.sleep(4000);
  await h.shot("walked-onto-lid");
  h.mark("url", h.page.url());
  h.mark("storage", await h.storage());
}

async function pad(h) {
  await toMoon(h);
  await lock(h);
  await turn(h, -66);
  const b = await approach(h, COLOURS.teal, { maxMs: 25000, until: (b) => b.y > h.H * 0.8 || b.n > 50000, label: "to pad" });
  await h.hold("KeyW", 900);
  await pitch(h, -70);
  await h.sleep(600);
  await h.shot("on-pad-looking-down");
  h.mark("labels on pad", await labels(h, "pad"));
  await pitch(h, 70);
  await h.sleep(3000);
  await h.shot("stood-3s");
  await h.press("Space");
  for (let i = 0; i < 6; i++) {
    await h.sleep(1000);
    await h.shot("jump-" + i);
  }
  await h.hold("Space", 3000);
  for (let i = 0; i < 6; i++) {
    await h.sleep(1500);
    await h.shot("holdjump-" + i);
  }
  h.mark("url after jumps", h.page.url());
  await pitch(h, -70);
  await click(h);
  await h.sleep(2000);
  await h.shot("clicked-pad");
  h.mark("labels", await labels(h, "pad2"));
  await pitch(h, 70);
  await h.page.keyboard.down("KeyC");
  await h.sleep(1500);
  await h.page.keyboard.up("KeyC");
  await h.press("Space");
  await h.sleep(5000);
  await h.shot("crouch-jump");
  h.mark("url end", h.page.url());
  await where(h, "end");
  h.mark("storage", await h.storage());
}

async function rock(h) {
  await toMoon(h);
  await lock(h);
  let got = null;
  await pitch(h, -30);
  for (let yaw = 0; yaw < 360 && !got; yaw += 12) {
    await turn(h, 12, 150);
    await h.sleep(250);
    const l = await labels(h, "scan");
    if (l.length) got = { yaw, l };
  }
  h.mark("first label found", got);
  await h.shot("label-found");
  if (got) {
    await h.hold("KeyW", 700);
    await click(h);
    await h.sleep(1200);
    await h.shot("picked");
    h.mark("labels after pick", await labels(h, "held"));
    h.mark("pocket", (await h.storage())?.pocket);
    await pitch(h, 45);
    const g = await aim(h, COLOURS.gold, { tries: 3 });
    h.mark("light aimed", g && { x: g.x, y: g.y, n: g.n });
    await click(h, 600);
    for (let i = 0; i < 6; i++) {
      await h.sleep(700);
      await h.shot("throw-" + i);
    }
    h.mark("labels after throw", await labels(h, "thrown"));
  }
  await pitch(h, 20);
  for (let i = 0; i < 4; i++) {
    const g = await aim(h, COLOURS.gold, { tries: 2 });
    h.mark("chase light " + i, g && { x: Math.round(g.x), y: Math.round(g.y), n: g.n });
    if (!g) break;
    await h.hold(["KeyW", "Space"], 1500);
  }
  await h.shot("chased-light");
  h.mark("storage", await h.storage());
}

async function rope(h) {
  await toMoon(h);
  await lock(h);
  await h.hold("KeyW", 11000);
  await where(h, "after 11s");
  await pano(h, "near-rope", 8);
  await pitch(h, 40);
  await h.sleep(600);
  await h.shot("up");
  h.mark("labels", await labels(h, "rope"));
  h.mark("storage", await h.storage());
}

export const sessions = [
  { name: "hatch2", run: hatch },
  { name: "pad2", run: pad },
  { name: "rock2", run: rock },
  { name: "rope2", run: rope },
];
