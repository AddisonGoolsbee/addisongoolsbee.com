import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync } from "node:fs";
import { lock, turn, pitch } from "./common.mjs";
import { BOTS } from "./bots.mjs";

const ROOT = process.env.PT_REPL ?? "/tmp/ptrepl";

async function state(h) {
  return h.page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const a = q("[data-testid=arcade]");
    const room = q("[data-testid=arcade-room]");
    const legend = q("[data-testid=arcade-legend]");
    const stage = q("[data-testid=arcade-stage]");
    const r = stage?.getBoundingClientRect();
    return {
      url: location.pathname,
      mode: a?.dataset.mode,
      game: a?.dataset.game,
      room: a?.dataset.room,
      hover: room?.dataset.hover,
      phase: room?.dataset.phase,
      locked: !!document.pointerLockElement,
      legend: legend ? legend.textContent.slice(0, 300) : null,
      stage: r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null,
      label: q("[data-testid=interact-label]")?.textContent ?? "",
      pocket: localStorage.getItem("pocket"),
    };
  });
}

const hoverNow = (h) => h.page.evaluate(() => document.querySelector("[data-testid=arcade-room]")?.dataset.hover ?? "");

async function seek(h, re, span, step, pitches) {
  for (const p of pitches) {
    if (p) await pitch(h, p, 200);
    await turn(h, -span, 300);
    let y = -span;
    for (; y <= span; y += step) {
      await h.sleep(120);
      const hv = await hoverNow(h);
      if (re.test(hv)) {
        return { yaw: y, pitch: p, hover: hv };
      }
      await turn(h, step, 90);
    }
    await turn(h, -y, 300);
    if (p) await pitch(h, -p, 200);
  }
  return null;
}

export function repl(name) {
  return async (h) => {
    const dir = `${ROOT}/${name}`;
    mkdirSync(dir, { recursive: true });
    let n = 0;
    writeFileSync(`${dir}/ready`, "1");
    const t0 = Date.now();
    while (Date.now() - t0 < 3 * 3600 * 1000) {
      const f = `${dir}/cmd-${n}.json`;
      if (!existsSync(f)) {
        await h.sleep(150);
        continue;
      }
      const res = { n, ops: [], err: null };
      try {
        const ops = JSON.parse(readFileSync(f, "utf8"));
        for (const op of ops) {
          const r = await run(h, op);
          res.ops.push({ op: op.op, r });
          if (op.op === "end") {
            writeFileSync(`${dir}/out-${n}.json`, JSON.stringify(res));
            return;
          }
        }
      } catch (e) {
        res.err = String(e).slice(0, 500);
      }
      res.state = await state(h).catch((e) => String(e));
      await h.page.screenshot({ path: `${dir}/v-${n}.jpg`, type: "jpeg", quality: 55 });
      writeFileSync(`${dir}/out-${n}.tmp`, JSON.stringify(res));
      renameSync(`${dir}/out-${n}.tmp`, `${dir}/out-${n}.json`);
      n++;
    }
  };
}

async function run(h, op) {
  switch (op.op) {
    case "goto":
      return h.goto(op.path ?? "/");
    case "lock":
      return lock(h);
    case "turn":
      return turn(h, op.deg, op.ms ?? 400);
    case "pitch":
      return pitch(h, op.deg, op.ms ?? 300);
    case "hold":
      return h.hold(op.keys, op.ms);
    case "press":
      return h.press(op.key, op.n ?? 1, op.gap ?? 120);
    case "type":
      return h.type(op.text, op.delay ?? 110);
    case "click":
      if (op.x === undefined) {
        await h.page.mouse.down();
        await h.sleep(80);
        return h.page.mouse.up();
      }
      return h.click(op.x, op.y);
    case "clickTestId": {
      const b = await h.page.getByTestId(op.id).first().boundingBox();
      if (!b) return "no box";
      await h.click(b.x + b.width * (op.fx ?? 0.5), b.y + b.height * (op.fy ?? 0.5));
      return b;
    }
    case "move":
      return h.move(op.x, op.y, op.steps ?? 12);
    case "wait":
      return h.sleep(op.ms);
    case "shot":
      return h.shot(op.label);
    case "sound":
      return h.sound(op.label);
    case "mark":
      return h.mark(op.label, op.extra ?? null);
    case "fps":
      return h.fpsNow(op.ms ?? 2000);
    case "seek":
      return seek(h, new RegExp(op.re), op.span ?? 180, op.step ?? 8, op.pitches ?? [0]);
    case "approach": {
      const re = new RegExp(op.re);
      for (let i = 0; i < (op.n ?? 20); i++) {
        if (re.test(await hoverNow(h))) return { i, hover: await hoverNow(h) };
        const f = await seek(h, re, op.span ?? 24, 6, op.pitches ?? [0, -8]);
        if (f) return { i, ...f };
        await h.hold("KeyW", op.ms ?? 300);
        await h.sleep(150);
      }
      return null;
    }
    case "bot":
      return BOTS[op.game](h, op.secs ?? 125);
    case "end":
      return "end";
    default:
      return "unknown " + op.op;
  }
}

export const sessions = [
  { name: "arcade-a", audio: true, run: repl("arcade-a") },
];
