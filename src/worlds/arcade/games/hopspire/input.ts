import { REACH } from "./rig";

const HOLD = new Set(["Space", "KeyZ", "KeyW", "ArrowUp", "KeyK"]);
const LEFT = new Set(["KeyA", "ArrowLeft", "KeyJ"]);
const RIGHT = new Set(["KeyD", "ArrowRight", "KeyL"]);
const KEY_TURN = 3.2;
const MOUSE_SPAN = 0.8;
const DRAG_SPAN = 0.6;

export const aimFromX = (fraction: number) => {
  const t = Math.max(0, Math.min(1, (fraction - (1 - MOUSE_SPAN) / 2) / MOUSE_SPAN));
  return (t * 2 - 1) * REACH;
};

export function createInput(el: HTMLElement, touch: boolean, onFirst: () => void) {
  const held = new Set<string>();
  const pads = new Map<number, { kind: "tilt" | "hold"; x: number }>();
  let aim = 0;
  let mouseHold = false;
  let dirty = false;

  const first = () => {
    if (dirty) return;
    dirty = true;
    onFirst();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!HOLD.has(e.code) && !LEFT.has(e.code) && !RIGHT.has(e.code)) return;
    if ((e.target as HTMLElement).closest?.("button") && e.code === "Space") return;
    e.preventDefault();
    held.add(e.code);
    first();
  };
  const onKeyUp = (e: KeyboardEvent) => held.delete(e.code);
  const onBlur = () => {
    held.clear();
    pads.clear();
    mouseHold = false;
  };

  const fraction = (clientX: number) => {
    const box = el.getBoundingClientRect();
    return (clientX - box.left) / box.width;
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      const pad = pads.get(e.pointerId);
      if (!pad || pad.kind !== "tilt") return;
      const box = el.getBoundingClientRect();
      aim = Math.max(-REACH, Math.min(REACH, aim + ((e.clientX - pad.x) / (box.width * DRAG_SPAN)) * 2 * REACH));
      pad.x = e.clientX;
      return;
    }
    if (touch) return;
    aim = aimFromX(fraction(e.clientX));
  };
  const onDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest?.("button")) return;
    e.preventDefault();
    first();
    if (e.pointerType === "touch") {
      const kind = fraction(e.clientX) < 0.5 ? "tilt" : "hold";
      pads.set(e.pointerId, { kind, x: e.clientX });
      return;
    }
    if (e.button !== 0) return;
    aim = aimFromX(fraction(e.clientX));
    mouseHold = true;
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerType === "touch") pads.delete(e.pointerId);
    else if (e.button === 0) mouseHold = false;
  };
  const noMenu = (e: Event) => e.preventDefault();

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("contextmenu", noMenu);

  return {
    read(dt: number) {
      let turn = 0;
      for (const k of held) {
        if (LEFT.has(k)) turn -= 1;
        if (RIGHT.has(k)) turn += 1;
      }
      if (turn) aim = Math.max(-REACH, Math.min(REACH, aim + turn * KEY_TURN * dt));
      let hold = mouseHold;
      for (const k of held) if (HOLD.has(k)) hold = true;
      for (const p of pads.values()) if (p.kind === "hold") hold = true;
      return { aim, hold };
    },
    get touching() {
      return [...pads.values()].map((p) => p.kind);
    },
    set(next: number) {
      aim = next;
    },
    release: onBlur,
    dispose() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("contextmenu", noMenu);
    },
  };
}
