import { palette } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { CELL, H, HANDMADE, W } from "./arenas";
import { botInput, createBot } from "./bot";
import { drawBanner, drawCard, drawHud, drawTitle, type Run } from "./hud";
import { POINTS } from "./kinds";
import { createView } from "./render";
import { clamp } from "./rng";
import { IDLE, step } from "./sim";
import { createSound } from "./sound";
import { createWorld, STEP, type Input, type World } from "./world";

type State = "ready" | "playing" | "paused" | "over";
type Phase = "intro" | "fight" | "after";

const INTRO = 1.3;
const AFTER = 1.6;
const STICK = 62;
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
const REACHED = "arcade:caromite:reached";
const MINE_KEYS = new Set(["KeyX", "KeyE", "KeyQ", "ShiftLeft", "ShiftRight"]);
const CARD =
  "paper absolute left-1/2 top-1/2 w-[min(88%,25rem)] rounded-3xl px-6 py-5 text-center text-ink shadow-float transition-[transform,opacity] duration-500 ease-spring";
const BUTTON = "press rounded-full px-5 py-1.5 font-bold hover:scale-105 active:scale-95";

function card(html: string) {
  const el = document.createElement("div");
  el.className = CARD;
  el.innerHTML = html;
  return el;
}

const mount: ArcadeMount = (root, host) => {
  const el = document.createElement("div");
  el.dataset.testid = "caromite";
  el.className = "absolute inset-0 overflow-hidden select-none font-display";
  el.style.touchAction = "none";
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 h-full w-full";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Caromite, a tank arena");
  const over = card(
    `<p class="text-lg font-bold text-berry">Wrecked</p>
     <p class="mt-1 text-5xl font-bold leading-none" data-role="score">0</p>
     <p class="mt-3 font-sans text-sm font-bold" data-role="reach"></p>
     <p class="mt-1 font-sans text-sm font-bold text-turquoise" data-role="best"></p>
     <div class="mt-4 flex flex-wrap items-center justify-center gap-2" data-role="starts"><button data-testid="caromite-again" class="${BUTTON} bg-gold text-lg text-ink">Play again</button></div>`,
  );
  const paused = card(
    `<p class="text-2xl font-bold">Paused</p>
     <div class="mt-4 flex justify-center gap-3">
       <button data-testid="caromite-resume" class="${BUTTON} bg-gold text-ink">Resume</button>
       <button data-testid="caromite-restart" class="${BUTTON} bg-ink/10 text-ink">Restart</button>
     </div>`,
  );
  paused.style.top = "85%";
  const mineButton = document.createElement("button");
  mineButton.dataset.testid = "caromite-mine";
  mineButton.setAttribute("aria-label", "Mine");
  mineButton.className = "absolute bottom-2 left-1/2 grid h-11 w-11 -translate-x-1/2 place-items-center rounded-full bg-white/10 active:scale-90";
  mineButton.innerHTML = `<svg viewBox="0 0 20 20" class="h-6 w-6" aria-hidden="true"><path d="M10 2.5l5.3 2.2 2.2 5.3-2.2 5.3-5.3 2.2-5.3-2.2L2.5 10l2.2-5.3Z" fill="${palette.dusk}" stroke="${palette.starlight}" stroke-width="1.2"/><circle cx="10" cy="10" r="2.6" fill="${palette.gold}"/></svg>`;
  mineButton.style.display = host.touch ? "grid" : "none";
  const starts = document.createElement("div");
  starts.dataset.testid = "caromite-starts";
  starts.className = "absolute bottom-[12%] left-1/2 flex -translate-x-1/2 gap-2";
  el.append(canvas, mineButton, starts, over, paused);
  root.append(el);

  const sound = createSound(false);
  const view = createView(canvas, host.reducedMotion);
  const field = (name: string) => over.querySelector<HTMLElement>(`[data-role=${name}]`)!;

  let runStart = 0;
  let reached = Math.max(0, Number(localStorage.getItem(REACHED)) || 0);
  let state: State = "ready";
  let phase: Phase = "intro";
  let phaseT = 0;
  let stateT = 0;
  let run: Run = { level: 0, lives: 3, score: 0, mines: 2 };
  let submitted = true;
  let demoLevel = 0;
  let demoBot = createBot();
  let world: World = createWorld(0, 1, 0.6);
  let raf = 0;
  let last = 0;
  let acc = 0;
  let k = 1;
  const keys = new Set<string>();
  const mouse = { x: W / 2, y: H / 2, down: false, seen: false };
  let fireQueued = false;
  let mineQueued = false;
  type Stick = { x: number; y: number; dx: number; dy: number };
  const sticks = new Map<number, Stick>();

  const show = (c: HTMLElement, on: boolean) => {
    c.style.opacity = on ? "1" : "0";
    c.style.transform = `translate(-50%, -50%) scale(${on ? 1 : 0.85})`;
    c.style.visibility = on ? "visible" : "hidden";
  };

  const sync = () => {
    const data: Record<string, string> = {
      state,
      phase,
      arena: String(run.level + 1),
      lives: String(run.lives),
      score: String(run.score),
      foes: String(world.tanks.filter((t) => !t.player && t.alive).length),
      shells: String(world.shells.length),
      mines: String(world.mines.length),
      tick: String(ticks),
      at: `${Math.floor(world.player.x / CELL)},${Math.floor(world.player.y / CELL)}`,
    };
    for (const [key, value] of Object.entries(data)) if (el.dataset[key] !== value) el.dataset[key] = value;
    canvas.style.cursor = state === "playing" && mouse.seen ? "none" : "";
    mineButton.style.visibility = state === "playing" ? "visible" : "hidden";
  };

  const toLogical = (e: { clientX: number; clientY: number }) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  const enter = (level: number) => {
    world = createWorld(level, (Math.random() * 2 ** 31) | 0, INTRO);
    view.reset();
    phase = "intro";
    phaseT = 0;
    run.mines = world.player.mines;
    sound.start(level);
    if (level > reached) {
      reached = level;
      localStorage.setItem(REACHED, String(level));
    }
  };

  const checkpoints = () => Array.from({ length: Math.floor(reached / 5) }, (_, i) => (i + 1) * 5);

  const startButton = (level: number, extra: string) => {
    const b = document.createElement("button");
    b.className = `${BUTTON} ${extra}`;
    b.textContent = String(level + 1);
    b.dataset.start = String(level);
    b.setAttribute("aria-label", `Start at ${level + 1}`);
    return b;
  };

  const paintStarts = () => {
    starts.replaceChildren(...(checkpoints().length ? [0, ...checkpoints()] : []).map((l) => startButton(l, "bg-white/10 text-starlight")));
    const row = field("starts");
    const others = checkpoints().length ? [0, ...checkpoints()].filter((l) => l !== runStart) : [];
    row.replaceChildren(row.querySelector("[data-testid=caromite-again]")!, ...others.map((l) => startButton(l, "bg-ink/10 text-ink")));
    starts.style.visibility = state === "ready" ? "visible" : "hidden";
  };

  const begin = (level = 0) => {
    sound.unlock();
    sound.resume();
    run = { level, lives: 3, score: 0, mines: 2 };
    runStart = level;
    submitted = false;
    state = "playing";
    stateT = 0;
    show(over, false);
    show(paused, false);
    host.legend(false);
    enter(level);
    paintStarts();
  };

  const finish = () => {
    if (submitted) return;
    submitted = true;
    host.submit(run.score);
  };

  const gameOver = () => {
    const before = host.best();
    finish();
    state = "over";
    stateT = 0;
    field("score").textContent = run.score.toLocaleString("en-US");
    field("reach").textContent = `Reached ${run.level + 1} · ${world.arena.name}`;
    field("best").textContent = run.score > before ? "New best!" : `Best ${host.best().toLocaleString("en-US")}`;
    paintStarts();
    show(over, true);
  };

  const pause = () => {
    if (state !== "playing") return;
    state = "paused";
    keys.clear();
    mouse.down = false;
    show(paused, true);
    host.legend(true);
    sound.pause();
    sync();
  };

  const resume = () => {
    if (state !== "paused") return;
    state = "playing";
    show(paused, false);
    host.legend(false);
    sound.resume();
    sync();
  };

  const playerInput = (): Input => {
    let mx = 0;
    let my = 0;
    for (const code of keys) {
      const m = MOVE[code];
      if (m) {
        mx += m[0];
        my += m[1];
      }
    }
    let aim: number | null = null;
    for (const s of sticks.values()) {
      const len = Math.hypot(s.dx, s.dy);
      if (s.x < W / 2) {
        if (len > 6) {
          const f = Math.min(1, len / STICK);
          mx += (s.dx / len) * f;
          my += (s.dy / len) * f;
        }
      } else if (len > 14) aim = Math.atan2(s.dy, s.dx);
    }
    const p = world.player;
    if (aim === null && mouse.seen) aim = Math.atan2(mouse.y - p.y, mouse.x - p.x);
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    const input = { mx, my, aim, fire: mouse.down || keys.has("Space") || fireQueued, mine: mineQueued };
    fireQueued = false;
    mineQueued = false;
    return input;
  };

  const absorb = () => {
    view.absorb(world, world.events);
    if (state === "playing") {
      sound.play(world.events);
      for (const e of world.events)
        if (e.type === "pop" && !e.player) {
          run.score += POINTS[e.kind];
          view.float(e.x, e.y, `+${POINTS[e.kind]}`);
        }
    }
    world.events.length = 0;
  };

  let ticks = 0;
  const tick = () => {
    ticks++;
    if (state === "ready") {
      step(world, botInput(world, demoBot, STEP), STEP);
      absorb();
      if (world.over) {
        phaseT += STEP;
        if (phaseT > AFTER) {
          demoLevel = (demoLevel + 1) % 10;
          demoBot = createBot();
          world = createWorld(demoLevel, demoLevel + 1, 0.6);
          view.reset();
          phaseT = 0;
        }
      }
      return;
    }
    if (state !== "playing") return;
    phaseT += STEP;
    step(world, world.freeze > 0 ? IDLE : playerInput(), STEP);
    if (phase === "intro" && world.freeze <= 0) phase = "fight";
    run.mines = world.player.mines;
    absorb();
    if (world.over && phase !== "after") {
      phase = "after";
      phaseT = 0;
      if (world.over === "clear") run.score += 250;
    }
    if (phase === "after" && phaseT > AFTER) {
      if (world.over === "clear") {
        run.level++;
        if (run.level % 5 === 0) run.lives = Math.min(6, run.lives + 1);
        enter(run.level);
      } else {
        run.lives--;
        if (run.lives <= 0) gameOver();
        else enter(run.level);
      }
    }
  };

  const draw = (dt: number) => {
    const reticle = state === "playing" && mouse.seen && sticks.size === 0 ? mouse : null;
    const grow = state === "ready" || host.reducedMotion ? 9 : phase === "intro" ? phaseT : 9;
    view.draw({ world, grow, dim: state === "ready" ? 0.5 : state === "over" ? 0.6 : 0, reticle, sticks: [...sticks.values()], pads: host.touch && state === "playing" }, dt);
    const ctx = view.ctx();
    const s = view.scale();
    ctx.setTransform(s, 0, 0, s, 0, 0);
    if (state === "ready") {
      drawTitle(ctx, stateT, host.best(), k);
      return;
    }
    drawHud(ctx, world, run, k);
    if (state === "playing" || state === "paused") {
      if (phase === "intro" || (phase === "fight" && phaseT < INTRO + 0.4)) drawCard(ctx, run.level + 1, world.arena.name, phaseT, k);
      if (phase === "after")
        drawBanner(ctx, world.over === "clear" ? (run.level + 1 === HANDMADE ? "All twenty" : "Clear") : "Hit", world.over === "clear" ? palette.gold : palette.berry, phaseT, k);
    }
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    stateT += dt;
    if (state !== "paused") {
      acc += dt;
      if (acc > STEP * 6) acc = STEP * 6;
      while (acc >= STEP) {
        tick();
        acc -= STEP;
      }
    }
    if (state !== "paused" && !(state === "over" && stateT > 2)) draw(dt);
    sync();
  };

  const resize = () => {
    k = clamp(700 / Math.max(1, root.clientWidth), 1, 1.9);
    view.resize(root.clientWidth, root.clientHeight, Math.min(window.devicePixelRatio, 2));
    draw(0);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);

  const act = () => {
    if (state === "ready") {
      begin();
      return true;
    }
    if (state === "over") {
      if (stateT > 1) begin();
      return true;
    }
    if (state === "paused") {
      resume();
      return true;
    }
    return false;
  };

  const onEscape = (e: KeyboardEvent) => {
    if (e.code !== "Escape" || state !== "playing") return;
    e.preventDefault();
    e.stopImmediatePropagation();
    pause();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.code === "Escape") return;
    const game = MOVE[e.code] || MINE_KEYS.has(e.code) || e.code === "Space" || e.code === "Enter";
    if (e.code === "KeyP") {
      e.preventDefault();
      if (state === "paused") resume();
      else pause();
      return;
    }
    if (!game) return;
    if ((e.target as HTMLElement).closest?.("button") && (e.code === "Space" || e.code === "Enter")) return;
    e.preventDefault();
    if (e.repeat) return;
    if (act()) return;
    keys.add(e.code);
    if (MINE_KEYS.has(e.code)) mineQueued = true;
  };

  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      const s = sticks.get(e.pointerId);
      if (!s) return;
      const p = toLogical(e);
      s.dx = p.x - s.x;
      s.dy = p.y - s.y;
      return;
    }
    const p = toLogical(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.seen = true;
  };

  const onPointerDown = (e: PointerEvent) => {
    e.preventDefault();
    sound.unlock();
    if (act()) return;
    if (state !== "playing") return;
    if (e.pointerType === "touch") {
      const p = toLogical(e);
      sticks.set(e.pointerId, { x: p.x, y: p.y, dx: 0, dy: 0 });
      return;
    }
    const p = toLogical(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.seen = true;
    if (e.button === 2) mineQueued = true;
    else if (e.button === 0) {
      mouse.down = true;
      fireQueued = true;
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      const s = sticks.get(e.pointerId);
      if (!s) return;
      sticks.delete(e.pointerId);
      if (s.x >= W / 2) fireQueued = true;
      return;
    }
    if (e.button === 0) mouse.down = false;
  };

  const onBlur = () => {
    keys.clear();
    sticks.clear();
    mouse.down = false;
  };

  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      pause();
      onBlur();
      sound.pause();
      return;
    }
    if (state === "playing") sound.resume();
    last = 0;
    raf = requestAnimationFrame(frame);
  };

  const buttons: [HTMLElement, () => void][] = [
    [over.querySelector("button")!, () => begin(runStart)],
    [paused.querySelector("[data-testid=caromite-resume]")!, resume],
    [
      paused.querySelector("[data-testid=caromite-restart]")!,
      () => {
        finish();
        begin(runStart);
      },
    ],
    [
      mineButton,
      () => {
        if (state === "playing") mineQueued = true;
      },
    ],
  ];
  const handlers = buttons.map(([button, run]) => {
    const click = (e: Event) => {
      e.stopPropagation();
      run();
    };
    const stop = (e: Event) => e.stopPropagation();
    button.addEventListener("click", click);
    button.addEventListener("pointerdown", stop);
    return () => {
      button.removeEventListener("click", click);
      button.removeEventListener("pointerdown", stop);
    };
  });
  const noMenu = (e: Event) => e.preventDefault();
  const onStart = (e: Event) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-start]");
    if (!b) return;
    e.stopPropagation();
    begin(Number(b.dataset.start));
  };
  const stopDown = (e: Event) => {
    if ((e.target as HTMLElement).closest("[data-start]")) e.stopPropagation();
  };
  for (const box of [starts, over]) {
    box.addEventListener("click", onStart);
    box.addEventListener("pointerdown", stopDown);
  }

  el.addEventListener("pointerdown", onPointerDown);
  el.addEventListener("contextmenu", noMenu);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  window.addEventListener("keydown", onEscape, true);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  document.addEventListener("visibilitychange", onVisibility);

  show(over, false);
  show(paused, false);
  paintStarts();
  resize();
  sync();
  onVisibility();

  return () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (state === "playing" || state === "paused") finish();
    ro.disconnect();
    for (const off of handlers) off();
    for (const box of [starts, over]) {
      box.removeEventListener("click", onStart);
      box.removeEventListener("pointerdown", stopDown);
    }
    el.removeEventListener("pointerdown", onPointerDown);
    el.removeEventListener("contextmenu", noMenu);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
    window.removeEventListener("keydown", onEscape, true);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    document.removeEventListener("visibilitychange", onVisibility);
    sound.dispose();
    el.remove();
  };
};

export default mount;
