import type { Look } from "./look";

export interface BindOptions {
  claim?: (e: PointerEvent) => boolean;
  keys?: boolean;
}

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export function bindLook(el: HTMLElement, look: Look, o: BindOptions = {}) {
  const touches = new Map<number, { x: number; y: number }>();
  const relative = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    return [(e.clientX - r.left) / Math.max(1, r.width), (e.clientY - r.top) / Math.max(1, r.height)] as const;
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      const last = touches.get(e.pointerId);
      if (!last) return;
      look.move(e.clientX - last.x, e.clientY - last.y, "touch");
      last.x = e.clientX;
      last.y = e.clientY;
      return;
    }
    const [nx, ny] = relative(e);
    look.pointer(nx, ny);
    look.move(e.movementX, e.movementY, "mouse");
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch" || o.claim?.(e)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [nx, ny] = relative(e);
    look.touchAim(nx, ny);
  };
  const onUp = (e: PointerEvent) => touches.delete(e.pointerId);
  const onLeave = (e: PointerEvent) => {
    if (e.pointerType !== "touch") look.leave();
  };
  const stop = () => {
    look.leave();
    touches.clear();
  };
  const onHidden = () => document.hidden && stop();
  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
    if (look.key(e.code, e.type === "keydown")) e.preventDefault();
  };
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointerleave", onLeave);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  window.addEventListener("blur", stop);
  document.addEventListener("visibilitychange", onHidden);
  if (o.keys !== false) {
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
  }
  return () => {
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerdown", onDown);
    el.removeEventListener("pointerleave", onLeave);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("blur", stop);
    document.removeEventListener("visibilitychange", onHidden);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("keyup", onKey);
  };
}
