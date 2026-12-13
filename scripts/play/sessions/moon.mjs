import { toMoon, lock, turn, pitch, pano, where, centre } from "./common.mjs";

async function explore(h) {
  await toMoon(h);
  const hud = await h.census("hud");
  h.mark("hud", hud.filter((i) => i.tag === "button" || i.tag === "a" || i.role).map((i) => [i.text || i.label || i.id, i.box]));
  h.mark("fps arrival", await h.fpsNow());
  await lock(h);
  await pano(h, "p0");
  await pitch(h, 50);
  await h.sleep(600);
  await h.shot("up50");
  await pitch(h, -50);
  for (let leg = 1; leg <= 4; leg++) {
    await h.hold("KeyW", 4000);
    await h.sleep(800);
    await where(h, "leg" + leg);
    await pano(h, "p" + leg, 4);
  }
  h.mark("fps end", await h.fpsNow());
  h.mark("storage", await h.storage());
}

async function jumps(h) {
  await toMoon(h);
  await lock(h);
  await where(h, "start");
  await h.press("Space");
  await h.sleep(2500);
  await h.shot("tap-jump-landed");
  await h.hold("Space", 3000);
  await h.sleep(2500);
  await h.shot("hold-jump-landed");
  await where(h, "after hold");
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < 150000) {
    i++;
    const dir = ["KeyW", "KeyA", "KeyS", "KeyD"][i % 4];
    await h.page.keyboard.down(dir);
    await h.page.keyboard.down("Space");
    await h.sleep(i % 3 === 0 ? 900 : 250);
    await h.page.keyboard.up("Space");
    await h.sleep(600);
    await h.page.keyboard.up(dir);
    if (i % 5 === 0) await turn(h, 37, 300);
    if (i % 20 === 0) {
      await where(h, "jump " + i);
      await h.shot("jump" + i);
    }
  }
  await h.sleep(4000);
  await h.shot("after-jumping");
  await where(h, "end");
  await pitch(h, -80);
  await h.sleep(800);
  await h.shot("look-down-end");
  h.mark("fps end", await h.fpsNow());
}

async function phone(h) {
  await toMoon(h, { phone: true });
  const hud = await h.census("hud");
  h.mark("hud", hud.filter((i) => i.tag === "button" || i.tag === "a" || i.role || i.label).map((i) => [i.text || i.label || i.id, i.box]));
  await h.swipe(300, 500, 150, 500, 500);
  await h.sleep(700);
  await h.shot("swiped-left");
  await h.swipe(300, 500, 300, 650, 500);
  await h.sleep(700);
  await h.shot("swiped-down");
  const stick = [90, h.H - 130];
  const cdp = await h.page.context().newCDPSession(h.page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: stick[0], y: stick[1], id: 5 }] });
  for (let i = 1; i <= 10; i++) {
    await h.sleep(40);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: stick[0], y: stick[1] - i * 5, id: 5 }] });
  }
  await h.sleep(3000);
  await h.shot("stick-walking");
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await where(h, "after stick");
  const jump = (await h.census("hud2")).find((i) => /jump/i.test(i.label + i.text));
  h.mark("jump button", jump?.box);
  if (jump) {
    await h.tap(...centre(jump));
    await h.sleep(400);
    await h.shot("jump");
    await h.sleep(2500);
  }
  await h.tap(h.W / 2, h.H / 2);
  await h.sleep(1500);
  await h.shot("tap-centre");
  await h.page.setViewportSize({ width: 844, height: 390 });
  await h.sleep(2500);
  await h.shot("rotated");
  await h.census("rotated");
  await h.page.setViewportSize({ width: 390, height: 844 });
  await h.sleep(2500);
  await h.shot("rotated-back");
}

export const sessions = [
  { name: "moon-explore", run: explore },
  { name: "moon-jumps", run: jumps },
  { name: "moon-phone", device: "phone", run: phone },
];
