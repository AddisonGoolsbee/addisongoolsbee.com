import { unlockAudio } from "../audio/context";
import "./index";

const GESTURES = ["pointerdown", "keydown", "touchend"] as const;

export function installSound() {
  let loading = false;
  const onGesture = (e: Event) => {
    if (e.type === "keydown" && (e as KeyboardEvent).key === "Escape") return;
    unlockAudio();
    if (loading) return;
    loading = true;
    void import("./site").then((m) => m.start(e));
  };
  for (const g of GESTURES) window.addEventListener(g, onGesture, { capture: true, passive: true });
}
