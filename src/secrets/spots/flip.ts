import { unseal } from "../places";

const HOLD_MS = 1200;

export function phoneFlip() {
  if (!("DeviceOrientationEvent" in window) || !matchMedia("(pointer: coarse)").matches) return () => {};
  let since = 0;
  let note: HTMLElement | null = null;
  const clear = () => {
    note?.remove();
    note = null;
  };
  const turn = (e: DeviceOrientationEvent) => {
    if (e.beta === null || e.beta > -50) {
      since = 0;
      clear();
      return;
    }
    since ||= performance.now();
    if (note || performance.now() - since < HOLD_MS) return;
    note = document.createElement("p");
    note.dataset.testid = "flip-note";
    note.setAttribute("aria-hidden", "true");
    note.className = "fixed inset-x-0 bottom-3 z-[700] text-center font-display text-2xl text-starlight rotate-180 pointer-events-none";
    document.body.append(note);
    const mine = note;
    void unseal("flip").then((w) => (mine.textContent = w));
  };
  window.addEventListener("deviceorientation", turn);
  return () => {
    window.removeEventListener("deviceorientation", turn);
    clear();
  };
}
