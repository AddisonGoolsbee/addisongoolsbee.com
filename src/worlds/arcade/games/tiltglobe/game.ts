import type { ArcadeMount } from "../../types";
import { createBot, speeds, steer, type Bot } from "./bot";
import { createHud, type CardData } from "./hud";
import { createView } from "./render";
import { advance, ballWorld, create, take, type Input, type Runner, type Sim } from "./sim";
import { pick as pickSound, roll, start as startSound, voice } from "./sound";
import { tracks } from "./tracks";
import { len } from "./vec";

type State = "ready" | "playing" | "paused" | "done";

const PAR = [40, 56, 100];
const bestKey = (id: string) => `tiltglobe:best:${id}`;
const PICK = "tiltglobe:pick";

function readBest(id: string) {
  const v = localStorage.getItem(bestKey(id));
  return v === null ? null : Number(v);
}

export function score(bests: (number | null)[]) {
  return bests.reduce<number>((sum, b, i) => (b === null ? sum : sum + Math.round((1000 * PAR[i]) / b)), 0);
}

const MOVE: Record<string, [number, number]> = {
  ArrowUp: [0, 1],
  KeyW: [0, 1],
  ArrowDown: [0, -1],
  KeyS: [0, -1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};
const OWN = new Set([...Object.keys(MOVE), "Space", "Enter", "KeyX", "Digit1", "Digit2", "Digit3"]);

const mount: ArcadeMount = (root, host) => {
  const all = tracks();
  const el = document.createElement("div");
  el.dataset.testid = "tiltglobe";
  el.className = "absolute inset-0 overflow-hidden select-none";
  el.style.touchAction = "none";
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 h-full w-full";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Tiltglobe, a ball rolling on a track inside a clear globe");
  el.append(canvas);
  root.append(el);
  const view = createView(canvas, host.reducedMotion);

  let state: State = "ready";
  let pick = Math.max(0, Math.min(all.length - 1, Number(localStorage.getItem(PICK) ?? 0) || 0));
  let sim: Sim = create(all[pick]);
  let bot: Bot = createBot("competent", Math.random, all[pick]);
  let runner: Runner = { acc: 0 };
  let line = speeds(all[pick]);
  let result: CardData["result"];
  let raf = 0;
  let last = 0;
  let frames = 0;
  let rolled = 0;
  let cost = 0;
  let cw = 1;
  let chh = 1;
  const keys = new Set<string>();
  let backQueued = false;
  let legendUp = true;
  let drag: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  const tilt = { on: false, b0: null as number | null, g0: null as number | null, x: 0, y: 0 };

  const hud = createHud(el, { pick: (i) => choose(i), start: () => primary(), back: () => (backQueued = true), tilt: () => void toggleTilt() }, host.touch);

  const bests = () => all.map((t) => readBest(t.id));

  const demo = (i: number) => {
    sim = create(all[i]);
    bot = createBot("competent", Math.random, all[i]);
    runner = { acc: 0 };
    view.setTrack(all[i]);
  };

  const choose = (i: number) => {
    if (state !== "ready" && state !== "done") return;
    const next = (i + all.length) % all.length;
    if (next === pick && state === "ready") return;
    pick = next;
    localStorage.setItem(PICK, String(pick));
    pickSound();
    state = "ready";
    result = undefined;
    demo(pick);
  };

  const begin = () => {
    sim = create(all[pick]);
    line = speeds(all[pick]);
    runner = { acc: 0 };
    view.setTrack(all[pick]);
    state = "playing";
    result = undefined;
    keys.clear();
    drag = null;
    tilt.b0 = tilt.g0 = null;
    host.legend(false);
    legendUp = false;
    startSound();
  };

  const pause = () => {
    if (state !== "playing") return;
    state = "paused";
    keys.clear();
    drag = null;
    host.legend(true);
    legendUp = true;
  };

  const primary = () => {
    if (state === "ready" || state === "done") begin();
    else if (state === "paused") {
      state = "playing";
      host.legend(false);
      legendUp = false;
    }
  };

  const finish = (time: number) => {
    const track = all[pick];
    const prior = readBest(track.id);
    const better = prior === null || time < prior;
    if (better) localStorage.setItem(bestKey(track.id), String(Math.round(time * 1000) / 1000));
    result = { track: pick, time, best: better, falls: sim.falls };
    host.submit(score(bests()));
    state = "done";
    pick = (pick + 1) % all.length;
    localStorage.setItem(PICK, String(pick));
  };

  const input = (): Input => {
    let x = 0;
    let y = 0;
    for (const k of keys) {
      const m = MOVE[k];
      if (m) {
        x += m[0];
        y += m[1];
      }
    }
    if (drag) {
      const r = Math.min(cw, chh) * 0.16;
      x += (drag.x - drag.ox) / r;
      y -= (drag.y - drag.oy) / r;
    }
    if (tilt.on) {
      x += tilt.x;
      y += tilt.y;
    }
    const back = backQueued;
    backQueued = false;
    return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), back };
  };

  const effects = () => {
    const n = sim.track.gates.length - 1;
    for (const e of take(sim)) {
      if (state === "ready") continue;
      voice(e);
      if (e.kind === "gate") {
        view.burst(ballWorld(sim), "gate");
        hud.toast(e.k === n ? `Gate ${e.k} of ${n}. Now the cup!` : `Gate ${e.k} of ${n}`);
      } else if (e.kind === "fall") {
        view.burst(ballWorld(sim), "fall");
        hud.toast("Back on the track", 900);
      } else if (e.kind === "back") {
        view.burst(ballWorld(sim), "fall");
        hud.toast(e.k === 0 ? "Back to the start" : `Back to gate ${e.k}`, 1000);
      } else if (e.kind === "finish") {
        view.burst(ballWorld(sim), "finish");
        finish(e.time);
      }
    }
  };

  const sync = () => {
    const s = view.stats();
    const data: Record<string, string> = {
      state,
      track: sim.track.id,
      pick: String(pick + 1),
      gate: String(sim.cp),
      gates: String(sim.track.gates.length - 1),
      time: sim.t.toFixed(1),
      falls: String(sim.falls),
      done: String(sim.done),
      speed: len(sim.v).toFixed(2),
      tilt: `${sim.tilt[0].toFixed(2)},${sim.tilt[1].toFixed(2)}`,
      ball: sim.p.map((v) => v.toFixed(2)).join(","),
      frame: String(frames),
      paused: String(state === "paused"),
      calls: String(s.calls),
      triangles: String(s.triangles),
      cost: cost.toFixed(2),
      tilting: String(tilt.on),
      aim: state === "playing" ? (({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`)(steer(sim, line, 0.85, 0.55)) : "",
    };
    for (const [key, value] of Object.entries(data)) if (el.dataset[key] !== value) el.dataset[key] = value;
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.25, (now - (last || now)) / 1000);
    last = now;
    frames++;
    const t0 = performance.now();
    const before = sim.rolled;
    if (state === "playing") advance(sim, runner, dt, input());
    else if (state === "ready") {
      advance(sim, runner, dt, (s) => bot.input(s));
      if (sim.done || sim.t > 150) demo(pick);
    } else if (state === "done") advance(sim, runner, dt, { x: 0, y: 0 });
    effects();
    if (state !== "ready" && sim.touchAge < 0.05) {
      rolled += sim.rolled - before;
      const sp = len(sim.v);
      if (rolled > 0.5 && sp > 0.2) {
        roll(sp);
        rolled = 0;
      }
    }
    view.frame(sim, dt, { demo: state === "ready" });
    cost = cost * 0.95 + (performance.now() - t0) * 0.05;
    const gates = sim.track.gates.length - 1;
    hud.top({ track: `${all.indexOf(sim.track) + 1} · ${sim.track.name}`, time: sim.t, gate: sim.cp, gates, best: readBest(sim.track.id), show: state === "playing" || state === "paused" });
    hud.card(
      state === "playing" || legendUp
        ? null
        : { kind: state === "paused" ? "paused" : state === "done" ? "done" : "ready", pick, tracks: all.map((t) => ({ name: t.name, gates: t.gates.length - 1, best: readBest(t.id) })), result, touch: host.touch },
    );
    hud.tick();
    sync();
  };

  const toggleTilt = async () => {
    if (tilt.on) {
      tilt.on = false;
      tilt.x = tilt.y = 0;
      window.removeEventListener("deviceorientation", onOrient);
      hud.tiltOn(false);
      return;
    }
    const D = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
    if (!D) {
      hud.toast("This device has no tilt sensor");
      return;
    }
    if (typeof D.requestPermission === "function" && (await D.requestPermission()) !== "granted") {
      hud.toast("Tilt was not allowed");
      return;
    }
    tilt.on = true;
    tilt.b0 = tilt.g0 = null;
    window.addEventListener("deviceorientation", onOrient);
    hud.tiltOn(true);
    hud.toast("Tilt the phone to tilt the globe");
  };

  const onOrient = (e: DeviceOrientationEvent) => {
    if (e.beta === null || e.gamma === null) return;
    if (tilt.b0 === null || tilt.g0 === null) {
      tilt.b0 = e.beta;
      tilt.g0 = e.gamma;
    }
    tilt.x = Math.max(-1, Math.min(1, (e.gamma - tilt.g0) / 22));
    tilt.y = Math.max(-1, Math.min(1, (tilt.b0 - e.beta) / 22));
  };

  const resize = () => {
    cw = Math.max(1, root.clientWidth);
    chh = Math.max(1, root.clientHeight);
    view.resize(cw, chh, Math.min(window.devicePixelRatio, 2));
    hud.resize(cw);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  resize();
  view.setTrack(all[pick]);

  const onEscape = (e: KeyboardEvent) => {
    if (e.code !== "Escape" || state !== "playing") return;
    e.preventDefault();
    e.stopImmediatePropagation();
    pause();
  };
  const onDown = (e: KeyboardEvent) => {
    if (e.code !== "Escape" && !["Shift", "Control", "Alt", "Meta"].includes(e.key)) legendUp = false;
    if (e.metaKey || e.ctrlKey || e.altKey || !OWN.has(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    if ((state === "playing" || state === "paused") && e.code.startsWith("Digit")) {
      pick = Number(e.code.slice(5)) - 1;
      localStorage.setItem(PICK, String(pick));
      pickSound();
      begin();
      return;
    }
    if (state === "playing") {
      if (e.code === "KeyX") backQueued = true;
      else keys.add(e.code);
      return;
    }
    if (e.code === "Space" || e.code === "Enter") primary();
    else if (state === "ready" || state === "done") {
      if (e.code.startsWith("Digit")) choose(Number(e.code.slice(5)) - 1);
      else if (e.code === "ArrowLeft" || e.code === "KeyA") choose(pick - 1);
      else if (e.code === "ArrowRight" || e.code === "KeyD") choose(pick + 1);
    }
  };
  const onUp = (e: KeyboardEvent) => keys.delete(e.code);
  const local = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onPointerDown = (e: PointerEvent) => {
    legendUp = false;
    if (e.button > 0) return;
    e.preventDefault();
    if (state !== "playing") {
      primary();
      return;
    }
    const p = local(e);
    drag = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
    canvas.setPointerCapture?.(e.pointerId);
    hud.drag({ x: p.x, y: p.y, r: Math.min(cw, chh) * 0.16 }, p);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    const p = local(e);
    drag.x = p.x;
    drag.y = p.y;
    const r = Math.min(cw, chh) * 0.16;
    const dx = p.x - drag.ox;
    const dy = p.y - drag.oy;
    const k = Math.min(1, r / Math.max(1e-6, Math.hypot(dx, dy)));
    hud.drag({ x: drag.ox, y: drag.oy, r }, { x: drag.ox + dx * k, y: drag.oy + dy * k });
  };
  const onPointerUp = (e: PointerEvent) => {
    if (drag?.id !== e.pointerId) return;
    drag = null;
    hud.drag(null);
  };
  const noMenu = (e: Event) => e.preventDefault();
  const onBlur = () => pause();
  const onVisibility = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (document.hidden) {
      pause();
      return;
    }
    last = 0;
    raf = requestAnimationFrame(frame);
  };

  window.addEventListener("keydown", onEscape, true);
  window.addEventListener("keydown", onDown);
  window.addEventListener("keyup", onUp);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  window.addEventListener("blur", onBlur);
  canvas.addEventListener("pointerdown", onPointerDown);
  el.addEventListener("contextmenu", noMenu);
  document.addEventListener("visibilitychange", onVisibility);
  void document.fonts?.load("600 64px Fredoka").then(() => view.relabel());
  sync();
  onVisibility();

  return () => {
    cancelAnimationFrame(raf);
    raf = 0;
    ro.disconnect();
    window.removeEventListener("keydown", onEscape, true);
    window.removeEventListener("keydown", onDown);
    window.removeEventListener("keyup", onUp);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("deviceorientation", onOrient);
    canvas.removeEventListener("pointerdown", onPointerDown);
    el.removeEventListener("contextmenu", noMenu);
    document.removeEventListener("visibilitychange", onVisibility);
    hud.dispose();
    view.dispose();
    el.remove();
  };
};

export default mount;
