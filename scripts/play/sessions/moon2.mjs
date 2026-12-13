import { toMoon, lock, turn, pitch, pano, where, centre, text } from "./common.mjs";

async function walk(h, ms, label, every = 2000) {
  const t0 = Date.now();
  await h.page.keyboard.down("KeyW");
  while (Date.now() - t0 < ms) {
    await h.sleep(Math.min(every, ms - (Date.now() - t0)));
    await h.shot(label + "-" + Math.round((Date.now() - t0) / 1000));
  }
  await h.page.keyboard.up("KeyW");
  await where(h, label);
}

async function hint(h, label) {
  const c = await h.census(label);
  const shown = c.filter((i) => i.text && !/Home|Mute|Sound/.test(i.text)).map((i) => i.text.slice(0, 60));
  h.mark("hud text " + label, shown.slice(0, 8));
}

async function clickHold(h, ms = 120) {
  await h.page.mouse.down();
  await h.sleep(ms);
  await h.page.mouse.up();
}

async function circle(h, r = 120, turns = 2, ms = 3000) {
  await h.page.mouse.down();
  const steps = 48 * turns;
  for (let i = 1; i <= steps; i++) {
    const a = (i / 48) * Math.PI * 2;
    const b = ((i - 1) / 48) * Math.PI * 2;
    await h.look(r * (Math.cos(a) - Math.cos(b)), r * (Math.sin(a) - Math.sin(b)), { ms: ms / steps, steps: 1 });
  }
  await h.page.mouse.up();
}

async function pad(h) {
  await toMoon(h);
  await lock(h);
  await turn(h, -66);
  await h.sleep(600);
  await h.shot("facing-pad");
  await walk(h, 3000, "to-pad", 1000);
  await pitch(h, -45);
  await h.sleep(600);
  await h.shot("pad-look-down");
  await hint(h, "on-pad");
  await clickHold(h);
  await h.sleep(1500);
  await h.shot("pad-clicked");
  await h.press("Space");
  for (let i = 0; i < 6; i++) {
    await h.sleep(1000);
    await h.shot("pad-jump-" + i);
  }
  h.mark("url after pad jump", h.page.url());
  await h.hold("Space", 2500);
  for (let i = 0; i < 8; i++) {
    await h.sleep(1500);
    await h.shot("pad-holdjump-" + i);
  }
  h.mark("url after pad hold jump", h.page.url());
  await pitch(h, 45);
  await h.hold("KeyS", 1500);
  await h.hold("KeyW", 1500);
  await pitch(h, -30);
  await h.shot("pad-walked-on");
  await h.sleep(5000);
  await h.shot("pad-stood");
  h.mark("url end", h.page.url());
  h.mark("storage", await h.storage());
}

async function hatch(h) {
  await toMoon(h);
  await lock(h);
  await turn(h, 30);
  await pitch(h, -25);
  await h.sleep(500);
  await h.shot("trail");
  await pitch(h, 25);
  await walk(h, 20000, "to-hatch", 2500);
  await pitch(h, -40);
  await h.sleep(800);
  await h.shot("hatch-look-down");
  await hint(h, "at-hatch");
  for (let i = 0; i < 4; i++) {
    await clickHold(h);
    await h.sleep(1200);
    await h.shot("wheel-click-" + i);
  }
  await hint(h, "after-clicks");
  await h.page.mouse.down();
  await h.sleep(1500);
  await h.page.mouse.up();
  await h.shot("wheel-held");
  await circle(h, 100, 3, 4000);
  await h.sleep(1500);
  await h.shot("wheel-circled");
  await circle(h, -100, 3, 4000);
  await h.sleep(1500);
  await h.shot("wheel-circled-back");
  await hint(h, "after-circles");
  await h.hold("KeyW", 2500);
  await h.sleep(3000);
  await h.shot("stepped-forward");
  h.mark("url", h.page.url());
  await pano(h, "hatch-pano", 4);
  h.mark("storage", await h.storage());
}

async function rope(h) {
  await toMoon(h);
  await lock(h);
  await walk(h, 18000, "to-rope", 3000);
  await pano(h, "rope-pano", 6);
  await walk(h, 4000, "rope-more", 2000);
  await pano(h, "rope-pano2", 6);
  await hint(h, "rope");
  h.mark("storage", await h.storage());
}

async function things(h) {
  await toMoon(h);
  await lock(h);
  await hint(h, "arrival");
  await pitch(h, -10);
  await h.shot("flag");
  await clickHold(h);
  await h.sleep(1500);
  await h.shot("flag-clicked");
  await hint(h, "flag-clicked");
  await clickHold(h);
  await h.sleep(1500);
  await h.shot("flag-clicked2");
  await turn(h, -20);
  await pitch(h, -25);
  await h.sleep(500);
  await h.shot("rock-aim");
  await hint(h, "rock-aim");
  await h.hold("KeyW", 1200);
  await h.shot("rock-near");
  await hint(h, "rock-near");
  await clickHold(h);
  await h.sleep(1200);
  await h.shot("rock-picked");
  h.mark("storage after pick", await h.storage());
  await pitch(h, 40);
  await clickHold(h);
  for (let i = 0; i < 5; i++) {
    await h.sleep(800);
    await h.shot("rock-thrown-" + i);
  }
  await hint(h, "rock-thrown");
  h.mark("storage after throw", await h.storage());
  await pitch(h, 60);
  await h.sleep(500);
  await h.shot("sky-search");
  await pano(h, "sky", 6);
  h.mark("storage", await h.storage());
}

export const sessions = [
  { name: "moon-pad", run: pad },
  { name: "moon-hatch", run: hatch },
  { name: "moon-rope", run: rope },
  { name: "moon-things", run: things },
];
