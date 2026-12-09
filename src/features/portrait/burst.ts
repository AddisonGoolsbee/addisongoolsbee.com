import { createRenderer, type Renderer } from "./renderer";
import { PortraitSim } from "./simulation";

const PIECES = 40;
const POOL = PIECES * 8;

export interface Burst {
  fire(x: number, y: number): void;
  destroy(): void;
}

export function createBurst(): Burst | null {
  const canvas = document.createElement("canvas");
  canvas.dataset.testid = "high-five-confetti";
  canvas.dataset.pieces = "0";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "500000" });
  const renderer: Renderer | null = createRenderer(canvas, () => stop());
  if (!renderer) return null;
  document.body.append(canvas);
  const sim = new PortraitSim({ portraitCap: 0, looseCount: POOL });
  sim.fleeting = true;
  let raf = 0;
  let last = 0;
  let live = 0;

  const count = (n: number) => {
    live = n;
    canvas.dataset.pieces = String(n);
  };

  const fit = () => {
    sim.setView(window.innerWidth, window.innerHeight);
    renderer.resize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 2));
  };

  const frame = (now: number) => {
    const active = sim.step(Math.min(0.05, (now - last) / 1000));
    last = now;
    if (sim.staticDirty) {
      renderer.setStatic(sim.staticData);
      sim.staticDirty = false;
    }
    sim.writeDyn();
    renderer.draw(sim.dyn, sim.capacity, 0);
    count(active);
    raf = active && !renderer.lost ? requestAnimationFrame(frame) : 0;
  };

  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  const onVisibility = () => {
    if (document.hidden) return stop();
    if (!raf && live) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };

  fit();
  window.addEventListener("resize", fit);
  document.addEventListener("visibilitychange", onVisibility);

  return {
    fire(x, y) {
      if (renderer.lost) return;
      sim.burst(x, y, PIECES, ((60 + Math.random() * 60) * Math.PI) / 180);
      count(Math.min(POOL, live + PIECES));
      if (!raf && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    },
    destroy() {
      stop();
      window.removeEventListener("resize", fit);
      document.removeEventListener("visibilitychange", onVisibility);
      renderer.destroy();
      canvas.remove();
    },
  };
}
