import { palette } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { createBot } from "./bots";
import { createView, FONT } from "./render";
import { arena, create, mulberry32, STEP, step, take, W, type Input, type Sim } from "./sim";
import { voice } from "./sound";

type State = "ready" | "playing" | "paused" | "over";
type Ctx = CanvasRenderingContext2D;

const MOVE: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
const OWN = new Set([...Object.keys(MOVE), "Space", "KeyX", "Enter"]);
function label(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", weight = 600) {
  ctx.font = `${weight} ${Math.round(size)}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function pill(ctx: Ctx, s: string, x: number, y: number, size: number, fill: string, ink: string) {
  ctx.font = `600 ${Math.round(size)}px ${FONT}`;
  const w = ctx.measureText(s).width + size * 1.4;
  const h = size * 1.8;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 3;
  ctx.stroke();
  label(ctx, s, x, y + 1, size, ink);
}

function card(ctx: Ctx, cx: number, cy: number, w: number, h: number) {
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 24);
  ctx.fillStyle = palette.moonlit;
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy + h / 2 - 54, w, 54, [0, 0, 24, 24]);
  ctx.fillStyle = palette.turquoise;
  ctx.fill();
}

const mount: ArcadeMount = (root, host) => {
  const el = document.createElement("div");
  el.dataset.testid = "tidewarden";
  el.className = "absolute inset-0 overflow-hidden select-none";
  el.style.touchAction = "none";
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 h-full w-full";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Tidewarden, an arena shooter");
  el.append(canvas);
  root.append(el);
  const ctx = canvas.getContext("2d")!;
  const view = createView(host.reducedMotion);

  let state: State = "ready";
  let sim: Sim = create(1);
  let demo: Sim = create((Math.random() * 2 ** 31) | 0);
  let demoBot = createBot("competent", mulberry32(5));
  let best = host.best();
  let bestBefore = best;
  let overAt = 0;
  let raf = 0;
  let last = 0;
  let acc = 0;
  let frames = 0;
  let cw = 1;
  let chh = 1;
  let dpr = 1;
  const keys = new Set<string>();
  const mouse = { x: W / 2, y: 0, seen: false, down: false };
  let bombQueued = false;
  type Stick = { id: number; ox: number; oy: number; x: number; y: number };
  let moveStick: Stick | null = null;
  let aimStick: Stick | null = null;
  let bombTouch = -1;

  const sync = () => {
    const p = sim.player;
    const data: Record<string, string> = {
      state,
      score: String(sim.score),
      hull: String(p.hull),
      power: String(p.power),
      bombs: String(p.bombs),
      wave: String(sim.phase + 1),
      mult: String(sim.mult),
      foes: String(sim.foes.length),
      pickups: String(sim.pickups.length),
      seen: sim.foes.filter((f) => f.wake <= 0).map((f) => `${Math.round(f.x)}:${Math.round(f.y)}`).join(" "),
      loot: sim.pickups.map((k) => `${Math.round(k.x)}:${Math.round(k.y)}`).join(" "),
      beacon: sim.beacon ? `${Math.round(sim.beacon.x)}:${Math.round(sim.beacon.y)}:${Math.round(sim.beacon.charge * 100)}` : "",
      lit: String(sim.lit),
      rocks: sim.rocks.map((r) => `${Math.round(r.x)}:${Math.round(r.y)}:${Math.round(r.r)}`).join(" "),
      danger: [...sim.bolts.map((b) => `${Math.round(b.x)}:${Math.round(b.y)}`), ...sim.mines.map((m) => `${Math.round(m.x)}:${Math.round(m.y)}:${m.r}`)].join(" "),
      px: String(Math.round(p.x)),
      py: String(Math.round(p.y)),
      t: String(Math.floor(sim.t)),
      frame: String(frames),
      paused: String(state === "paused"),
      arena: `${shown().w}:${shown().h}`,
    };
    for (const [key, value] of Object.entries(data)) if (el.dataset[key] !== value) el.dataset[key] = value;
    canvas.style.cursor = state === "playing" ? "crosshair" : "";
  };

  const shown = () => (state === "ready" ? demo : sim);

  const toWorld = (cx: number, cy: number) => {
    const rect = canvas.getBoundingClientRect();
    const { k, ox, oy } = view.layout(cw, chh, shown());
    const lx = ((cx - rect.left) / rect.width) * cw;
    const ly = ((cy - rect.top) / rect.height) * chh;
    return { x: (lx - ox) / k, y: (ly - oy) / k, lx, ly };
  };

  const begin = () => {
    sim = create((Math.random() * 2 ** 31) | 0, arena(cw, chh));
    view.reset();
    bestBefore = best;
    state = "playing";
    host.legend(false);
    keys.clear();
    mouse.down = false;
    bombQueued = false;
    acc = 0;
  };

  const finish = () => {
    state = "over";
    overAt = performance.now();
    host.submit(sim.score);
    best = host.best();
  };

  const pause = () => {
    if (state !== "playing") return;
    state = "paused";
    keys.clear();
    mouse.down = false;
    moveStick = aimStick = null;
    host.legend(true);
  };

  const primary = () => {
    if (state === "ready") begin();
    else if (state === "paused") {
      state = "playing";
      host.legend(false);
    }
    else if (state === "over" && performance.now() - overAt > 900) begin();
  };

  const nearest = () => {
    const p = sim.player;
    let bestD = Infinity;
    let a: [number, number] | null = null;
    for (const f of sim.foes) {
      if (f.wake > 0) continue;
      const d = Math.hypot(f.x - p.x, f.y - p.y);
      if (d < bestD) {
        bestD = d;
        a = [f.x - p.x, f.y - p.y];
      }
    }
    return a;
  };

  const input = (): Input => {
    const p = sim.player;
    let mx = 0;
    let my = 0;
    for (const k of keys) {
      const m = MOVE[k];
      if (m) {
        mx += m[0];
        my += m[1];
      }
    }
    let ax = p.vx || Math.cos(p.facing);
    let ay = p.vy || Math.sin(p.facing);
    let fire = mouse.down || keys.has("Space");
    if (mouse.seen) {
      ax = mouse.x - p.x;
      ay = mouse.y - p.y;
    } else if (fire) {
      const n = nearest();
      if (n) [ax, ay] = n;
    }
    if (moveStick) {
      const dx = moveStick.x - moveStick.ox;
      const dy = moveStick.y - moveStick.oy;
      const r = Math.min(cw, chh) * 0.12;
      mx = dx / r;
      my = dy / r;
    }
    if (aimStick) {
      const dx = aimStick.x - aimStick.ox;
      const dy = aimStick.y - aimStick.oy;
      if (Math.hypot(dx, dy) > 6) {
        ax = dx;
        ay = dy;
      } else {
        const n = nearest();
        if (n) [ax, ay] = n;
      }
      fire = true;
    }
    const bomb = bombQueued;
    bombQueued = false;
    return { mx, my, ax, ay, fire, bomb };
  };

  const drawTouch = () => {
    if (!host.touch || state !== "playing") return;
    const r = Math.min(cw, chh) * 0.12;
    const stick = (s: Stick | null, hx: number) => {
      const ox = s ? s.ox : hx;
      const oy = s ? s.oy : chh - r * 1.4;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.strokeStyle = palette.starlight;
      ctx.lineWidth = 3;
      ctx.stroke();
      const dx = s ? s.x - s.ox : 0;
      const dy = s ? s.y - s.oy : 0;
      const d = Math.min(r, Math.hypot(dx, dy)) / (Math.hypot(dx, dy) || 1);
      ctx.beginPath();
      ctx.arc(ox + dx * d, oy + dy * d, r * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = palette.starlight;
      ctx.fill();
      ctx.globalAlpha = 1;
    };
    stick(moveStick, r * 1.4);
    stick(aimStick, cw - r * 1.4);
    const b = bombButton();
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = palette.crystal;
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.globalAlpha = 1;
    label(ctx, "Bomb", b.x, b.y + 1, b.r * 0.55, palette.ink, "center", 700);
  };

  const bombButton = () => {
    const r = Math.min(cw, chh) * 0.075;
    return { x: cw - r * 1.4, y: chh * 0.42, r };
  };

  const overlay = () => {
    const s = shown();
    const { k, ox, oy } = view.layout(cw, chh, s);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(k, k);
    if (state === "ready") {
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = palette.space;
      ctx.fillRect(0, 0, s.w, s.h);
      ctx.globalAlpha = 1;
      card(ctx, s.w / 2, s.h / 2, 400, 220);
      label(ctx, "Tidewarden", s.w / 2, s.h / 2 - 56, 46, palette.turquoise);
      label(ctx, "Light the beacons. Grab the gold shards.", s.w / 2, s.h / 2 - 10, 17, palette.ink, "center", 600);
      label(ctx, best > 0 ? `Best ${best.toLocaleString("en-US")}` : "WASD move · mouse aim · click fire · X bomb", s.w / 2, s.h / 2 + 20, 15, palette["gold-deep"], "center", 700);
      pill(ctx, host.touch ? "Tap to start" : "Space to start", s.w / 2, s.h / 2 + 83, 18, palette.gold, palette.ink);
    } else if (state === "paused") {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = palette.space;
      ctx.fillRect(0, 0, s.w, s.h);
      ctx.globalAlpha = 1;
      card(ctx, s.w / 2, s.h / 2, 360, 180);
      label(ctx, "Paused", s.w / 2, s.h / 2 - 36, 38, palette.turquoise);
      pill(ctx, host.touch ? "Tap to resume" : "Space to resume", s.w / 2, s.h / 2 + 63, 16, palette.gold, palette.ink);
    } else if (state === "over") {
      const t = Math.min(1, (performance.now() - overAt) / 500);
      const pop = host.reducedMotion ? 1 : 0.7 + 0.3 * t + Math.sin(t * Math.PI) * 0.08;
      ctx.globalAlpha = 0.55 * t;
      ctx.fillStyle = palette.space;
      ctx.fillRect(0, 0, s.w, s.h);
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(s.w / 2, s.h / 2);
      ctx.scale(pop, pop);
      card(ctx, 0, 0, 380, 300);
      label(ctx, "Hull breached", 0, -104, 20, palette.berry, "center", 700);
      label(ctx, sim.score.toLocaleString("en-US"), 0, -56, 52, palette.ink);
      const secs = Math.floor(sim.t);
      label(ctx, `wave ${sim.phase + 1} · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")} · ${sim.kills} down · ${sim.lit} lit`, 0, -10, 16, palette.muted, "center", 700);
      label(ctx, sim.score > bestBefore ? "New best!" : `Best ${best.toLocaleString("en-US")}`, 0, 24, 18, palette.turquoise, "center", 700);
      pill(ctx, host.touch ? "Tap to play again" : "Space to play again", 0, 123, 17, palette.gold, palette.ink);
      ctx.restore();
    }
    ctx.restore();
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    frames++;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (state === "playing") {
      acc += dt;
      while (acc >= STEP && state === "playing") {
        acc -= STEP;
        step(sim, input());
        const es = take(sim);
        view.events(es, sim);
        for (const e of es) voice(e);
        if (sim.over) finish();
      }
      view.frame(ctx, cw, chh, sim, dt, false);
    } else if (state === "ready") {
      step(demo, demoBot.input(demo));
      view.events(take(demo), demo);
      if (demo.over || demo.t > 90) {
        demo = create((Math.random() * 2 ** 31) | 0, arena(cw, chh));
        demoBot = createBot("competent", mulberry32((Math.random() * 1e9) | 0));
      }
      view.frame(ctx, cw, chh, demo, dt, true);
    } else view.frame(ctx, cw, chh, sim, state === "over" ? dt : 0, false);
    overlay();
    drawTouch();
    sync();
  };

  const resize = () => {
    cw = Math.max(1, root.clientWidth);
    chh = Math.max(1, root.clientHeight);
    dpr = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(chh * dpr);
    const size = arena(cw, chh);
    if (state === "ready" && (size.w !== demo.w || size.h !== demo.h)) demo = create((Math.random() * 2 ** 31) | 0, size);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  resize();

  const onEscape = (e: KeyboardEvent) => {
    if (e.code !== "Escape" || state !== "playing") return;
    e.preventDefault();
    e.stopImmediatePropagation();
    pause();
  };
  const onDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || !OWN.has(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (state !== "playing") {
      if (e.code === "Space" || e.code === "Enter") primary();
      return;
    }
    keys.add(e.code);
    if (e.code === "KeyX") bombQueued = true;
  };
  const onUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") {
      for (const s of [moveStick, aimStick]) {
        if (s && s.id === e.pointerId) {
          const w = toWorld(e.clientX, e.clientY);
          s.x = w.lx;
          s.y = w.ly;
        }
      }
      return;
    }
    const w = toWorld(e.clientX, e.clientY);
    mouse.x = w.x;
    mouse.y = w.y;
    mouse.seen = true;
  };
  const onPointerDown = (e: PointerEvent) => {
    if (e.button > 0) return;
    e.preventDefault();
    if (state !== "playing") {
      primary();
      return;
    }
    const w = toWorld(e.clientX, e.clientY);
    if (e.pointerType === "mouse") {
      mouse.x = w.x;
      mouse.y = w.y;
      mouse.seen = true;
      mouse.down = true;
      return;
    }
    const b = bombButton();
    if (Math.hypot(w.lx - b.x, w.ly - b.y) < b.r * 1.3) {
      bombQueued = true;
      bombTouch = e.pointerId;
      return;
    }
    const s = { id: e.pointerId, ox: w.lx, oy: w.ly, x: w.lx, y: w.ly };
    if (w.lx < cw / 2) moveStick = s;
    else aimStick = s;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === "mouse") mouse.down = false;
    if (moveStick?.id === e.pointerId) moveStick = null;
    if (aimStick?.id === e.pointerId) aimStick = null;
    if (bombTouch === e.pointerId) bombTouch = -1;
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
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  window.addEventListener("blur", onBlur);
  el.addEventListener("pointerdown", onPointerDown);
  el.addEventListener("contextmenu", noMenu);
  document.addEventListener("visibilitychange", onVisibility);
  sync();
  onVisibility();

  return () => {
    cancelAnimationFrame(raf);
    raf = 0;
    ro.disconnect();
    window.removeEventListener("keydown", onEscape, true);
    window.removeEventListener("keydown", onDown);
    window.removeEventListener("keyup", onUp);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
    window.removeEventListener("blur", onBlur);
    el.removeEventListener("pointerdown", onPointerDown);
    el.removeEventListener("contextmenu", noMenu);
    document.removeEventListener("visibilitychange", onVisibility);
    el.remove();
  };
};

export default mount;
