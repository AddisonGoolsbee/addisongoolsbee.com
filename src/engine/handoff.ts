import { useIsRouting, useLocation, type Navigator } from "@solidjs/router";
import { createEffect } from "solid-js";
import type { EdgeId, Relative } from "./portals";

export type Handoff = Relative & {
  edge: EdgeId;
  phase?: "fall" | "climb" | "ride";
  t?: number;
};

export const still = (edge: EdgeId): Handoff => ({ edge, offset: [0, 0, 0], yaw: 0, pitch: 0, velocity: [0, 0, 0] });

export const DISSOLVE_MS = 200;
export const OVERLAY_TIMEOUT_MS = 2000;

let overlay: { el: HTMLCanvasElement; timer: number } | null = null;

function snapshot(canvas: HTMLCanvasElement) {
  overlay?.el.remove();
  if (overlay) clearTimeout(overlay.timer);
  const box = canvas.getBoundingClientRect();
  const el = document.createElement("canvas");
  el.width = canvas.width;
  el.height = canvas.height;
  el.getContext("2d")!.drawImage(canvas, 0, 0);
  el.dataset.testid = "handoff-overlay";
  el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, {
    position: "fixed",
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    zIndex: "2600",
    pointerEvents: "none",
    opacity: "1",
  });
  document.body.appendChild(el);
  overlay = { el, timer: window.setTimeout(dissolve, OVERLAY_TIMEOUT_MS) };
}

// Call right after renderer.render() in the same frame: a WebGL canvas without preserveDrawingBuffer reads back blank later.
export function leave(navigate: Navigator, route: string, handoff: Handoff, canvas: HTMLCanvasElement) {
  snapshot(canvas);
  navigate(route, { state: { handoff } });
}

export function dissolve() {
  if (!overlay) return;
  const { el, timer } = overlay;
  overlay = null;
  clearTimeout(timer);
  el.style.transition = `opacity ${DISSOLVE_MS}ms linear`;
  el.style.opacity = "0";
  window.setTimeout(() => el.remove(), DISSOLVE_MS);
}

const taken = new WeakSet<object>();

function strip(key: string) {
  const s = history.state as { handoff?: Handoff } | null;
  if (!s?.handoff || JSON.stringify(s.handoff) !== key) return false;
  const { handoff: _, ...rest } = s;
  history.replaceState(rest, "");
  return true;
}

export function take(): Handoff | null {
  const location = useLocation<{ handoff?: Handoff } | null>();
  const routing = useIsRouting();
  const h = location.state?.handoff;
  if (!h || taken.has(h)) return null;
  taken.add(h);
  const key = JSON.stringify(h);
  if (!strip(key)) {
    let done = false;
    createEffect(() => {
      if (!done && !routing()) done = strip(key);
    });
  }
  return h;
}
