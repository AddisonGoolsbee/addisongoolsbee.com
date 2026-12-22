import { acquireStage, joinStage, releaseStage, wakeStage } from "../../engine/physics2d/loop";
import { createRenderer } from "./renderer";
import { PortraitSim } from "./simulation";

const PIECES = 40;
const POOL = PIECES * 8;
const OWNER = "confetti";

export interface Burst {
  fire(x: number, y: number, amount?: number): void;
  destroy(): void;
}

export function joinFurniture(card: HTMLElement, button: HTMLElement) {
  return joinStage((stage) => {
    const bodies = [
      stage.element(card, { owner: "furniture", layer: "button", static: true, chamfer: 24 }),
      stage.element(button, { owner: "furniture", layer: "button", static: true, chamfer: 6 }),
    ];
    const measure = () => bodies.forEach((b) => b.measure());
    const events = ["transitionend", "animationend", "scroll"];
    window.addEventListener("resize", measure);
    for (const e of events) document.addEventListener(e, measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      for (const e of events) document.removeEventListener(e, measure, true);
      for (const b of bodies) stage.remove(b.handle);
    };
  });
}

export async function createBurst(): Promise<Burst | null> {
  const canvas = document.createElement("canvas");
  canvas.dataset.testid = "high-five-confetti";
  canvas.dataset.pieces = "0";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "2470" });
  const renderer = createRenderer(canvas, () => undefined);
  if (!renderer) return null;
  const stage = await acquireStage(OWNER);
  document.body.append(canvas);
  const sim = new PortraitSim({ portraitCap: 0, looseCount: POOL });
  sim.fleeting = true;
  const { field, remove } = stage.particles(POOL, { radius: 4, restitution: 0.35, friction: 0.3 });
  sim.attach(field);
  let live = 0;
  let shown = false;

  const count = (n: number) => {
    if (n !== live) canvas.dataset.pieces = String(n);
    live = n;
  };

  const fit = () => {
    sim.setView(window.innerWidth, window.innerHeight);
    renderer.resize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 2));
    shown = true;
    wakeStage();
  };

  const offStep = stage.onStep((dt) => {
    if (live) count(sim.step(dt));
  });

  const offFrame = stage.onFrame(() => {
    if ((!live && !shown) || renderer.lost) return false;
    if (sim.staticDirty) {
      renderer.setStatic(sim.staticData);
      sim.staticDirty = false;
    }
    sim.writeDyn();
    renderer.draw(sim.dyn, sim.capacity, 0);
    shown = live > 0;
    return shown;
  });

  fit();
  window.addEventListener("resize", fit);

  return {
    fire(x, y, amount = 1) {
      if (renderer.lost) return;
      const n = Math.max(1, Math.round(PIECES * amount));
      sim.burst(x, y, n, ((60 + Math.random() * 60) * Math.PI) / 180);
      count(Math.min(POOL, live + n));
      wakeStage();
    },
    destroy() {
      offStep();
      offFrame();
      remove();
      releaseStage(OWNER);
      window.removeEventListener("resize", fit);
      renderer.destroy();
      canvas.remove();
    },
  };
}
