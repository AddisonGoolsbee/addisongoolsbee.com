const SECS = Number(process.env.PLAY_SECS ?? 240);

async function open(h, path) {
  await h.goto(path);
  const game = h.page.getByTestId("tiltglobe");
  await game.waitFor({ timeout: 120_000 });
  await h.sleep(3000);
  return () => game.evaluate((e) => ({ ...e.dataset }));
}

function keys(h) {
  const down = new Set();
  return async (want) => {
    for (const k of [...down])
      if (!want.includes(k)) {
        await h.page.keyboard.up(k);
        down.delete(k);
      }
    for (const k of want)
      if (!down.has(k)) {
        await h.page.keyboard.down(k);
        down.add(k);
      }
  };
}

function delta() {
  let acc = 0;
  return (a) => {
    acc += a;
    if (acc >= 0.5) {
      acc -= 1;
      return 1;
    }
    if (acc <= -0.5) {
      acc += 1;
      return -1;
    }
    return 0;
  };
}

async function drive(h, read, label, { pauseAt } = {}) {
  const set = keys(h);
  const ax = delta();
  const ay = delta();
  const t0 = Date.now();
  let gate = -1;
  let falls = 0;
  let shot = 0;
  let paused = false;
  while (Date.now() - t0 < SECS * 1000) {
    const d = await read();
    if (d.state === "done") break;
    if (d.state !== "playing") {
      await set([]);
      await h.sleep(150);
      continue;
    }
    if (Number(d.gate) !== gate) {
      gate = Number(d.gate);
      h.mark(`${label} gate ${gate}/${d.gates} at ${d.time}s falls ${d.falls}`);
      if (gate > 0) await h.shot(`${label}-gate${gate}`);
    }
    if (Number(d.falls) !== falls) {
      falls = Number(d.falls);
      h.mark(`${label} fell at ${d.time}s near gate ${d.gate}`);
      await h.shot(`${label}-fall${falls}`);
    }
    if (Number(d.time) > shot * 10) await h.shot(`${label}-t${String(shot++ * 10).padStart(3, "0")}`);
    if (pauseAt && !paused && Number(d.time) > pauseAt) {
      paused = true;
      await set([]);
      await h.press("Escape");
      await h.sleep(700);
      const p = await read();
      h.mark(`${label} paused`, { state: p.state, time: p.time });
      await h.shot(`${label}-paused`);
      await h.sleep(1200);
      await h.press("Space");
      continue;
    }
    const [x, y] = d.aim.split(",").map(Number);
    const sx = ax(x);
    const sy = ay(y);
    await set([...(sx > 0 ? ["ArrowRight"] : sx < 0 ? ["ArrowLeft"] : []), ...(sy > 0 ? ["ArrowUp"] : sy < 0 ? ["ArrowDown"] : [])]);
    await h.sleep(40);
  }
  await set([]);
  const d = await read();
  h.mark(`${label} ${d.state} time ${d.time} falls ${d.falls} gate ${d.gate}/${d.gates}`, { fps: d.cost, calls: d.calls, triangles: d.triangles });
  return d;
}

export const sessions = [
  {
    name: "tiltglobe-desk",
    async run(h) {
      const read = await open(h, "/arcade?game=tiltglobe");
      await h.shot("legend");
      await h.press("Space");
      await h.sleep(500);
      const a = await drive(h, read, "pebble", { pauseAt: 12 });
      await h.sleep(2500);
      await h.shot("pebble-done");
      if (a.state !== "done") return;
      await h.press("Space");
      await h.sleep(500);
      await drive(h, read, "lantern");
      await h.sleep(2500);
      await h.shot("lantern-done");
      await h.press("Escape");
      await h.sleep(1500);
      await h.shot("room");
    },
  },
  {
    name: "tiltglobe-phone",
    device: "phone",
    async run(h) {
      const read = await open(h, "/arcade?game=tiltglobe");
      await h.shot("legend");
      const box = await h.page.getByTestId("tiltglobe").boundingBox();
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      await h.page.touchscreen.tap(cx, cy);
      await h.sleep(800);
      const cdp = await h.page.context().newCDPSession(h.page);
      const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
      const r = Math.min(box.width, box.height) * 0.16;
      await touch("touchStart", cx, cy);
      const t0 = Date.now();
      let gate = 0;
      while (Date.now() - t0 < 60_000) {
        const d = await read();
        if (d.state !== "playing") break;
        if (Number(d.gate) !== gate) {
          gate = Number(d.gate);
          h.mark(`phone gate ${gate} at ${d.time}s`);
          await h.shot(`phone-gate${gate}`);
        }
        const [x, y] = d.aim.split(",").map(Number);
        await touch("touchMove", cx + x * r, cy - y * r);
        await h.sleep(50);
      }
      await touch("touchEnd");
      const d = await read();
      h.mark(`phone ${d.state} time ${d.time} gate ${d.gate}/${d.gates} falls ${d.falls}`);
      await h.shot("phone-end");
    },
  },
];
