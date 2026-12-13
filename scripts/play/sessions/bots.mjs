const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];

async function stage(h) {
  return h.page.evaluate(() => {
    const r = document.querySelector("[data-testid=arcade-stage]")?.getBoundingClientRect();
    return r ? [r.x, r.y, r.width, r.height] : [140, 50, 1000, 750];
  });
}

function loop(body) {
  return async (h, secs) => {
    const s = await stage(h);
    const t0 = Date.now();
    let shot = 0;
    let i = 0;
    while (Date.now() - t0 < secs * 1000) {
      await body(h, s, i++);
      const el = (Date.now() - t0) / 1000;
      if (el > shot * 15) {
        await h.shot(`play-${shot * 15}s`);
        shot++;
      }
    }
    await h.shot("play-end");
    return { secs: Math.round((Date.now() - t0) / 1000), steps: i };
  };
}

const at = (s, fx, fy) => [s[0] + s[2] * fx, s[1] + s[3] * fy];

export const BOTS = {
  snake: loop(async (h, s, i) => {
    await h.press(pick(["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"]));
    await h.sleep(rnd(250, 900));
    if (i % 12 === 0) await h.press("Space");
  }),
  caromite: loop(async (h, s, i) => {
    await h.move(...at(s, rnd(0.1, 0.9), rnd(0.1, 0.9)), 6);
    await h.hold([pick(["KeyW", "KeyA", "KeyS", "KeyD"])], rnd(200, 700));
    await h.press("Space");
    if (i % 9 === 0) await h.press("KeyX");
  }),
  backbeat: loop(async (h) => {
    await h.press(pick(["KeyD", "KeyF", "KeyJ", "KeyK"]), 1, 60);
    await h.sleep(rnd(120, 420));
  }),
  needle: loop(async (h) => {
    await h.sleep(rnd(300, 1600));
    await h.press("Space");
  }),
  hopspire: loop(async (h) => {
    const lean = pick(["ArrowLeft", "ArrowRight", null]);
    await h.hold(lean ? ["Space", lean] : ["Space"], rnd(250, 900));
    if (lean) await h.hold([lean], rnd(100, 400));
    await h.sleep(rnd(200, 700));
  }),
  tidewarden: loop(async (h, s, i) => {
    await h.move(...at(s, rnd(0.2, 0.8), rnd(0.05, 0.5)), 5);
    await h.page.mouse.down();
    await h.hold([pick(["KeyA", "KeyD", "KeyW", "KeyS"])], rnd(250, 700));
    await h.page.mouse.up();
    if (i % 15 === 0) await h.press("KeyX");
  }),
  skyfork: loop(async (h, s, i) => {
    await h.hold([pick(["ArrowLeft", "ArrowRight"])], rnd(300, 1100));
    if (i % 3 === 0) await h.press("Space");
  }),
  reel: loop(async (h) => {
    await h.press("Space");
    await h.sleep(rnd(400, 1100));
  }),
};
