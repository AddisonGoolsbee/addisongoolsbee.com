import { unlockAudio } from "../audio/context";
import "./index";

const GESTURES = ["pointerdown", "keydown", "touchend"] as const;

export function installSound() {
  let site: Promise<typeof import("./site")> | undefined;
  const load = () => (site ??= import("./site"));
  window.addEventListener("load", () => setTimeout(load, 1000), { once: true });
  let started = false;
  const onGesture = (e: Event) => {
    if (e.type === "keydown" && (e as KeyboardEvent).key === "Escape") return;
    unlockAudio();
    if (started) return;
    started = true;
    const first = { type: e.type, target: e.composedPath()[0], mouse: (e as PointerEvent).pointerType === "mouse", button: (e as PointerEvent).button };
    void load().then((m) => m.start(first));
  };
  for (const g of GESTURES) window.addEventListener(g, onGesture, { capture: true, passive: true });
}
