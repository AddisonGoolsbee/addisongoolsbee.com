import { acquireStage, joinStage, releaseStage, wakeStage } from "../../engine/physics2d/loop";
import { createRenderer } from "./renderer";
import { PortraitSim } from "./simulation";
import { palette } from "../../palette";

const PIECES = 40;
const BLAST = 200;
const POOL = PIECES * 8;
const OWNER = "confetti";

export interface Burst {
  fire(x: number, y: number): void;
  explode(x: number, y: number, size: number): void;
  destroy(): void;
}

function flash(x: number, y: number, size: number) {
  const el = document.createElement("div");
  el.dataset.testid = "high-five-flash";
  el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, {
    position: "fixed",
    left: `${x - size / 2}px`,
    top: `${y - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: "50%",
    background: palette.cream,
    boxShadow: `0 0 0 ${size * 0.06}px ${palette.gold}`,
    pointerEvents: "none",
    zIndex: "548",
  });
  document.body.append(el);
  el.animate(
    [
      { transform: "scale(0.15)", opacity: 1 },
      { transform: "scale(1)", opacity: 0.9, offset: 0.25 },
      { transform: "scale(1.7)", opacity: 0 },
    ],
    { duration: 420, easing: "cubic-bezier(.2,.8,.3,1)" },
  ).onfinish = () => el.remove();
}

function jolt(card: Element | null) {
  card?.animate(
    [
      { translate: "0 0" },
      { translate: "18px -10px" },
      { translate: "-12px 6px" },
      { translate: "7px -3px" },
      { translate: "-3px 1px" },
      { translate: "0 0" },
    ],
    { duration: 480, easing: "ease-out" },
  );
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
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "500000" });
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
    live = n;
    canvas.dataset.pieces = String(n);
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
    fire(x, y) {
      if (renderer.lost) return;
      sim.burst(x, y, PIECES, ((60 + Math.random() * 60) * Math.PI) / 180);
      count(Math.min(POOL, live + PIECES));
      wakeStage();
    },
    explode(x, y, size) {
      if (renderer.lost) return;
      flash(x, y, size);
      jolt(document.querySelector('[data-testid="blurb"]'));
      sim.burst(x, y, BLAST, Math.PI * 2, 2.4);
      count(Math.min(POOL, live + BLAST));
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
