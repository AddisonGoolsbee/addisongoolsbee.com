import type { ArcadeHost } from "../../types";

export interface Press {
  action: string;
  down: boolean;
  time: number;
}

export interface Screen {
  readonly el: HTMLDivElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly host: ArcadeHost;
  readonly calm: boolean;
  readonly touch: boolean;
  w: number;
  h: number;
  u: number;
  paused: boolean;
}

export interface Game {
  frame(dt: number, now: number): void;
  press(p: Press): void;
  busy(): boolean;
  data(): Record<string, string | number>;
  pause(): void;
  resume(): void;
  veil(): void;
}

export interface Options {
  id: string;
  label: string;
  keys: Record<string, string>;
  tap(x: number, y: number, s: Screen): string | null;
}

export function screen(root: HTMLElement, host: ArcadeHost, opts: Options, create: (s: Screen) => Game) {
  const el = document.createElement("div");
  el.dataset.testid = opts.id;
  el.className = "absolute inset-0 overflow-hidden select-none";
  el.style.touchAction = "none";
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 h-full w-full";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", opts.label);
  el.append(canvas);
  root.append(el);

  const s: Screen = { el, ctx: canvas.getContext("2d")!, host, calm: host.reducedMotion, touch: host.touch, w: 1, h: 1, u: 1, paused: false };
  const game = create(s);
  let raf = 0;
  let last = 0;
  let frames = 0;
  let dpr = 1;
  const held = new Map<number, string>();

  const sync = () => {
    const data = { ...game.data(), paused: String(s.paused), frame: frames };
    for (const [key, value] of Object.entries(data)) {
      const v = String(value);
      if (el.dataset[key] !== v) el.dataset[key] = v;
    }
  };

  const paint = (dt: number, now: number) => {
    s.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    game.frame(dt, now);
    if (s.paused) game.veil();
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (s.paused) return;
    frames++;
    paint(dt, now);
    sync();
  };

  const resize = () => {
    s.w = Math.max(1, root.clientWidth);
    s.h = Math.max(1, root.clientHeight);
    s.u = Math.min(s.w / 600, s.h / 450);
    dpr = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(s.w * dpr);
    canvas.height = Math.round(s.h * dpr);
    paint(0, performance.now());
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);

  const pause = () => {
    if (s.paused || !game.busy()) return;
    s.paused = true;
    game.pause();
    paint(0, performance.now());
    sync();
  };

  const send = (p: Press) => {
    if (p.down && s.paused) {
      s.paused = false;
      last = 0;
      game.resume();
      sync();
      return;
    }
    if (s.paused) return;
    game.press(p);
    sync();
  };

  const onEscape = (e: KeyboardEvent) => {
    if (e.code !== "Escape" || s.paused || !game.busy()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    pause();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const action = opts.keys[e.code];
    if (!action) return;
    e.preventDefault();
    send({ action, down: e.type === "keydown", time: e.timeStamp });
  };

  const onDown = (e: PointerEvent) => {
    if (e.button > 0) return;
    e.preventDefault();
    const box = el.getBoundingClientRect();
    const action = opts.tap(((e.clientX - box.left) * s.w) / box.width, ((e.clientY - box.top) * s.h) / box.height, s);
    if (!action) return;
    held.set(e.pointerId, action);
    send({ action, down: true, time: e.timeStamp });
  };

  const onUp = (e: PointerEvent) => {
    const action = held.get(e.pointerId);
    if (!action) return;
    held.delete(e.pointerId);
    send({ action, down: false, time: e.timeStamp });
  };

  const noMenu = (e: Event) => e.preventDefault();

  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      pause();
      return;
    }
    last = 0;
    raf = requestAnimationFrame(frame);
  };

  el.addEventListener("pointerdown", onDown);
  el.addEventListener("contextmenu", noMenu);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  window.addEventListener("keydown", onEscape, true);
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKey);
  document.addEventListener("visibilitychange", onVisibility);
  resize();
  sync();
  onVisibility();

  return () => {
    cancelAnimationFrame(raf);
    raf = 0;
    ro.disconnect();
    el.removeEventListener("pointerdown", onDown);
    el.removeEventListener("contextmenu", noMenu);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("keydown", onEscape, true);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("keyup", onKey);
    document.removeEventListener("visibilitychange", onVisibility);
    el.remove();
  };
}
