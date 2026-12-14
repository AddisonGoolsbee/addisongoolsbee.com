import { sfx } from "../../engine/sound";
import { palette } from "../../palette";
import type { Burst } from "../portrait/burst";

const BEAMS = ["berry", "gold", "crystal", "portal", "go", "lagoon"] as const;
const FLASHES = ["berry", "gold", "crystal"] as const;
const SHOTS = [0, 140, 300, 520, 800, 1100];
const SWEEP_MS = 1600;
const CONFETTI_MS = 4200;

export function celebrate(tab: HTMLElement) {
  sfx("party.horn");
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};

  const box = tab.offsetParent!.getBoundingClientRect();
  const x = box.left + tab.offsetLeft + tab.offsetWidth / 2;
  const y = box.top + tab.offsetTop + tab.offsetHeight / 2;
  const reach = Math.hypot(Math.max(x, innerWidth - x), innerHeight - y) * 1.15;

  const root = document.createElement("div");
  root.dataset.testid = "party-arrival";
  root.setAttribute("aria-hidden", "true");
  Object.assign(root.style, { position: "fixed", inset: "0", pointerEvents: "none", zIndex: "1990", overflow: "hidden" });

  const flash = document.createElement("div");
  Object.assign(flash.style, { position: "absolute", inset: "0", opacity: "0" });
  root.append(flash);
  const glow = flash.animate(
    FLASHES.flatMap((c, i) => [
      { offset: i / 3, backgroundColor: palette[c], opacity: 0.3 },
      { offset: i / 3 + 0.16, backgroundColor: palette[c], opacity: 0 },
    ]),
    { duration: 1000, easing: "ease-out", fill: "forwards" },
  );

  const sweeps = BEAMS.map((c, i) => {
    const beam = document.createElement("div");
    const width = reach * 0.24;
    Object.assign(beam.style, {
      position: "absolute",
      left: `${x}px`,
      top: `${y - width / 2}px`,
      width: `${reach}px`,
      height: `${width}px`,
      transformOrigin: "0 50%",
      clipPath: "polygon(0 46%, 100% 0, 100% 100%, 0 54%)",
      background: palette[c],
      mixBlendMode: "screen",
      opacity: "0",
    });
    root.append(beam);
    const from = 70 + i * 22;
    const swing = i % 2 ? -70 : 70;
    return beam.animate(
      [
        { transform: `rotate(${from}deg) scaleX(0.1)`, opacity: 0 },
        { transform: `rotate(${from + swing * 0.3}deg) scaleX(1)`, opacity: 0.55, offset: 0.2 },
        { transform: `rotate(${from + swing * 0.8}deg) scaleX(1)`, opacity: 0.4, offset: 0.7 },
        { transform: `rotate(${from + swing}deg) scaleX(1)`, opacity: 0 },
      ],
      { duration: SWEEP_MS, delay: i * 50, easing: "cubic-bezier(.3,.1,.3,1)", fill: "both" },
    );
  });

  document.body.append(root);

  const timers: number[] = [];
  let burst: Promise<Burst | null> | null = import("../portrait/burst").then((m) => m.createBurst());
  for (const at of SHOTS) timers.push(window.setTimeout(() => void burst?.then((b) => b?.fire(x, y)), at));
  void Promise.all([glow, ...sweeps].map((a) => a.finished)).then(() => root.remove());
  const stop = () => {
    timers.forEach(clearTimeout);
    root.remove();
    void burst?.then((b) => b?.destroy());
    burst = null;
  };
  timers.push(window.setTimeout(stop, CONFETTI_MS));
  return stop;
}
