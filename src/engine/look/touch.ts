import type { Controls } from "./controls";

const STICK = { min: 80, max: 112, share: 0.28, rest: 0.16, restMin: 52, restMax: 80, fade: 400 };
const sticks = new Set<number>();
const pads = new Set<{ root: HTMLElement; pause(on: boolean): void }>();

export function pauseTouch(el: Element, on: boolean) {
  for (const p of pads) if (p.root.contains(el)) p.pause(on);
}

const takers = new Set<(x: number, y: number) => boolean>();

const raised = new Map<object, number>();
const raise = (owner: object, floor: number | null) => {
  if (floor === null) raised.delete(owner);
  else raised.set(owner, floor);
  const html = document.documentElement;
  html.toggleAttribute("data-touch-hud", raised.size > 0);
  html.style.setProperty("--touch-floor", `${Math.max(0, ...raised.values())}px`);
};

export const onStick = (pointerId: number) => sticks.has(pointerId);

export function takeTouch(wants: (x: number, y: number) => boolean) {
  takers.add(wants);
  return () => takers.delete(wants);
}

export interface TouchControls {
  readonly layer: HTMLElement;
  readonly actions: HTMLElement;
  claim(e: PointerEvent): boolean;
  show(on: boolean): void;
  dispose(): void;
}

export function createTouchControls(root: HTMLElement, controls: Controls): TouchControls {
  const layer = document.createElement("div");
  layer.dataset.testid = "touch-controls";
  layer.className = "absolute inset-0 pointer-events-none select-none";
  layer.style.display = window.matchMedia("(pointer: coarse)").matches ? "" : "none";
  layer.style.transition = `opacity ${STICK.fade}ms ease-out`;
  const base = document.createElement("div");
  base.dataset.testid = "touch-stick";
  base.className = "absolute rounded-full bg-night/40 ring-2 ring-starlight/25";
  const knob = document.createElement("div");
  knob.className = "absolute left-1/4 top-1/4 w-1/2 h-1/2 rounded-full bg-moonlit/90 shadow-float";
  base.append(knob);
  const actions = document.createElement("div");
  actions.className = "absolute right-5 bottom-16 flex flex-col items-end gap-3";
  const jump = document.createElement("button");
  jump.type = "button";
  jump.dataset.testid = "touch-jump";
  jump.setAttribute("aria-label", "Jump");
  jump.className = "press pointer-events-auto w-20 h-20 rounded-full bg-moonlit text-ink grid place-items-center";
  jump.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 15l7-7 7 7"/><path d="M5 20h14"/></svg>';
  actions.append(jump);
  layer.append(base, actions);
  root.append(layer);

  let id = -1;
  let shown = true;
  let paused = false;
  let reach = 0;
  const origin = { x: 0, y: 0 };
  const lift = () => raise(layer, shown && !paused && layer.style.display !== "none" ? floor() : null);
  const fade = () => {
    const on = shown && !paused;
    layer.style.opacity = on ? "1" : "0";
    jump.style.pointerEvents = on ? "" : "none";
    lift();
  };
  const floor = () => Math.ceil(layer.offsetHeight - Math.min(base.offsetTop, actions.offsetTop)) + 12;
  const relayout = new MutationObserver(lift);
  relayout.observe(actions, { childList: true, attributes: true });
  const size = () => {
    const d = Math.min(STICK.max, Math.max(STICK.min, STICK.share * root.clientWidth));
    reach = d / 2;
    Object.assign(base.style, { width: `${d}px`, height: `${d}px`, marginLeft: `${-d / 2}px`, marginTop: `${-d / 2}px` });
    return d;
  };
  const rest = () => {
    const d = size();
    base.style.left = `${Math.min(STICK.restMax, Math.max(STICK.restMin, STICK.rest * root.clientWidth, d / 2 + 8))}px`;
    base.style.top = "auto";
    base.style.bottom = "5.5rem";
    knob.style.transform = "";
  };
  rest();
  const onHome = (e: PointerEvent) => {
    const r = base.getBoundingClientRect();
    return Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < r.width;
  };
  const claim = (e: PointerEvent) =>
    shown &&
    !paused &&
    e.pointerType === "touch" &&
    e.clientX - root.getBoundingClientRect().left < root.clientWidth / 2 &&
    (onHome(e) || ![...takers].some((wants) => wants(e.clientX, e.clientY)));
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    layer.style.display = "";
    fade();
    if (id >= 0 || !claim(e)) return;
    id = e.pointerId;
    size();
    sticks.add(id);
    const r = root.getBoundingClientRect();
    origin.x = e.clientX;
    origin.y = e.clientY;
    base.style.left = `${e.clientX - r.left}px`;
    base.style.top = `${e.clientY - r.top}px`;
    base.style.bottom = "auto";
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    const k = Math.min(1, reach / Math.max(1, Math.hypot(dx, dy)));
    controls.stick.x = (dx * k) / reach;
    controls.stick.y = (dy * k) / reach;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  };
  const free = () => {
    sticks.delete(id);
    id = -1;
    controls.stick.x = controls.stick.y = 0;
    rest();
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId === id) free();
  };
  const press = (on: boolean) => (e: Event) => {
    e.stopPropagation();
    controls.touchJump = on;
  };
  const jumpDown = press(true);
  const jumpUp = press(false);
  jump.addEventListener("pointerdown", jumpDown);
  jump.addEventListener("pointerup", jumpUp);
  jump.addEventListener("pointercancel", jumpUp);
  jump.addEventListener("pointerleave", jumpUp);
  root.addEventListener("pointerdown", onDown, true);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  window.addEventListener("resize", lift);
  const end = () => {
    free();
    controls.touchJump = false;
  };
  const pad = {
    root,
    pause(on: boolean) {
      paused = on;
      if (on) end();
      fade();
    },
  };
  pads.add(pad);
  fade();
  return {
    layer,
    actions,
    claim,
    show(on: boolean) {
      shown = on;
      if (!on) end();
      fade();
    },
    dispose() {
      pads.delete(pad);
      relayout.disconnect();
      window.removeEventListener("resize", lift);
      raise(layer, null);
      root.removeEventListener("pointerdown", onDown, true);
      sticks.delete(id);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      layer.remove();
      controls.stick.x = controls.stick.y = 0;
      controls.touchJump = false;
    },
  };
}
