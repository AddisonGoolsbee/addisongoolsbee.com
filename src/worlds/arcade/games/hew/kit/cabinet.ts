import { AudioEngine } from "../../../../../vendor/pulsegrid/audio";
import type { ArcadeHost } from "../../../types";

export interface Press {
  action: string;
  down: boolean;
  time: number;
}

export interface Cabinet {
  readonly el: HTMLDivElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly host: ArcadeHost;
  readonly calm: boolean;
  readonly touch: boolean;
  w: number;
  h: number;
  u: number;
  audio: AudioEngine | null;
  paused: boolean;
}

export interface Game {
  frame(dt: number, now: number): void;
  press(p: Press): void;
  busy(): boolean;
  data(): Record<string, string | number>;
  pause?(): void;
  resume?(): void;
  dispose?(): void;
}

export interface Options {
  id: string;
  label: string;
  keys: Record<string, string>;
  tap(x: number, y: number, c: Cabinet): string | null;
}

export const FONT = "Fredoka, Nunito, ui-rounded, sans-serif";

export function cabinet(root: HTMLElement, host: ArcadeHost, opts: Options, create: (c: Cabinet) => Game) {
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

  const c: Cabinet = {
    el,
    ctx: canvas.getContext("2d")!,
    host,
    calm: host.reducedMotion,
    touch: host.touch,
    w: 1,
    h: 1,
    u: 1,
    audio: null,
    paused: false,
  };
  const game = create(c);
  let raf = 0;
  let last = 0;
  let frames = 0;
  let dpr = 1;
  const held = new Map<number, string>();

  const sync = () => {
    const data = { ...game.data(), paused: String(c.paused), frame: frames };
    for (const [key, value] of Object.entries(data)) {
      const v = String(value);
      if (el.dataset[key] !== v) el.dataset[key] = v;
    }
  };

  const veil = () => {
    const { ctx, w, h, u } = c;
    ctx.fillStyle = "rgba(5,7,15,0.62)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fff5dc";
    ctx.font = `600 ${Math.round(40 * u)}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Paused", w / 2, h / 2);
  };

  const paint = (dt: number, now: number) => {
    c.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    game.frame(dt, now);
    if (c.paused) veil();
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (c.paused) return;
    frames++;
    paint(dt, now);
    sync();
  };

  const resize = () => {
    c.w = Math.max(1, root.clientWidth);
    c.h = Math.max(1, root.clientHeight);
    c.u = Math.min(c.w / 600, c.h / 450);
    dpr = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(c.w * dpr);
    canvas.height = Math.round(c.h * dpr);
    paint(0, performance.now());
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);

  const pause = () => {
    if (c.paused || !game.busy()) return;
    c.paused = true;
    host.legend(true);
    game.pause?.();
    c.audio?.suspend();
    paint(0, performance.now());
    sync();
  };

  const unpause = () => {
    c.paused = false;
    host.legend(false);
    last = 0;
    c.audio?.resume();
    game.resume?.();
    sync();
  };

  const send = (p: Press) => {
    if (p.down) {
      c.audio ??= new AudioEngine();
      c.audio.resume();
      if (c.paused) return unpause();
    }
    if (c.paused) return;
    game.press(p);
    sync();
  };

  const onEscape = (e: KeyboardEvent) => {
    if (e.code !== "Escape" || c.paused || !game.busy()) return;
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

  const local = (e: PointerEvent) => {
    const box = el.getBoundingClientRect();
    return [((e.clientX - box.left) * c.w) / box.width, ((e.clientY - box.top) * c.h) / box.height];
  };

  const onDown = (e: PointerEvent) => {
    if (e.button > 0) return;
    e.preventDefault();
    const [x, y] = local(e);
    const action = opts.tap(x, y, c);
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
      c.audio?.suspend();
      return;
    }
    if (!c.paused) c.audio?.resume();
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
    game.dispose?.();
    c.audio?.close();
    c.audio = null;
    el.remove();
  };
}
