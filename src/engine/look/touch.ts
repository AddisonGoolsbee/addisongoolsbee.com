import type { Controls } from "./controls";

const REACH = 56;
const sticks = new Set<number>();

export const onStick = (pointerId: number) => sticks.has(pointerId);

export interface TouchControls {
  readonly layer: HTMLElement;
  readonly actions: HTMLElement;
  claim(e: PointerEvent): boolean;
  dispose(): void;
}

export function createTouchControls(root: HTMLElement, controls: Controls): TouchControls {
  const layer = document.createElement("div");
  layer.dataset.testid = "touch-controls";
  layer.className = "absolute inset-0 pointer-events-none select-none";
  layer.style.display = window.matchMedia("(pointer: coarse)").matches ? "" : "none";
  const base = document.createElement("div");
  base.className = "absolute w-28 h-28 -ml-14 -mt-14 rounded-full bg-night/40 ring-2 ring-starlight/25";
  const knob = document.createElement("div");
  knob.className = "absolute left-7 top-7 w-14 h-14 rounded-full bg-moonlit/90 shadow-float";
  base.append(knob);
  const actions = document.createElement("div");
  actions.className = "absolute right-5 bottom-16 flex flex-col items-end gap-3";
  const jump = document.createElement("button");
  jump.type = "button";
  jump.dataset.testid = "touch-jump";
  jump.textContent = "Jump";
  jump.className = "press pointer-events-auto w-20 h-20 rounded-full bg-moonlit text-ink text-lg font-semibold font-display";
  actions.append(jump);
  layer.append(base, actions);
  root.append(layer);

  let id = -1;
  const origin = { x: 0, y: 0 };
  const rest = () => {
    base.style.left = "5rem";
    base.style.top = "auto";
    base.style.bottom = "5.5rem";
    knob.style.transform = "";
  };
  rest();
  const claim = (e: PointerEvent) => e.pointerType === "touch" && e.clientX < root.clientWidth / 2;
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    layer.style.display = "";
    if (id >= 0 || !claim(e)) return;
    id = e.pointerId;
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
    const k = Math.min(1, REACH / Math.max(1, Math.hypot(dx, dy)));
    controls.stick.x = (dx * k) / REACH;
    controls.stick.y = (dy * k) / REACH;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    sticks.delete(id);
    id = -1;
    controls.stick.x = controls.stick.y = 0;
    rest();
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
  return {
    layer,
    actions,
    claim,
    dispose() {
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
