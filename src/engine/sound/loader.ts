import { unlockAudio } from "../audio/context";

const GESTURES = ["pointerdown", "keydown", "touchend"] as const;

type Site = typeof import("./site");

export function installSound() {
  let loading: Promise<Site> | undefined;
  const load = () => (loading ??= import("./site"));
  window.addEventListener("load", () => setTimeout(load, 1000), { once: true });
  let first: Parameters<Site["start"]>[0] | null = null;
  const onGesture = (e: Event) => {
    if (e.type === "keydown" && (e as KeyboardEvent).key === "Escape") return;
    unlockAudio();
    if (first) return;
    first = { type: e.type, target: e.composedPath()[0], mouse: (e as PointerEvent).pointerType === "mouse", button: (e as PointerEvent).button };
    const go = first;
    void load().then((m) => m.start(go));
  };
  for (const g of GESTURES) window.addEventListener(g, onGesture, { capture: true, passive: true });
}
