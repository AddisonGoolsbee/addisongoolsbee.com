import type { Body, MoonRenderer } from "../moon/renderer";
import { grabbable, pointer } from "./interaction";
import type { DestinationId } from "./destinations";
import { subscribe, wake } from "./loop";
import { calm as calmFeel, lively, Toy } from "./physics";

export type Mat = Float32Array;

export const rotX = (a: number): Mat => new Float32Array([1, 0, 0, 0, Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a)]);
export const rotY = (a: number): Mat => new Float32Array([Math.cos(a), 0, -Math.sin(a), 0, 1, 0, Math.sin(a), 0, Math.cos(a)]);
export const rotZ = (a: number): Mat => new Float32Array([Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 1]);

export function mul(...ms: Mat[]): Mat {
  return ms.reduce((a, b) => {
    const out = new Float32Array(9);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) out[j * 3 + i] = a[i] * b[j * 3] + a[3 + i] * b[j * 3 + 1] + a[6 + i] * b[j * 3 + 2];
    return out;
  });
}

export interface Pose {
  t: number;
  toy: Toy;
  tilt: { x: number; y: number };
}

export function animateToy(opts: {
  wrapper: HTMLElement;
  canvas: HTMLCanvasElement;
  renderer: MoonRenderer;
  reach: number;
  destination: DestinationId;
  pose: (p: Pose) => Body[];
}) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const toy = new Toy(calm ? calmFeel : lively);
  const tilt = { x: 0, y: 0 };
  let t = 0;
  let state = "";

  const draw = () => opts.renderer.draw(opts.pose({ t, toy, tilt }));

  const apply = () => {
    const sx = toy.scale * (1 + toy.jelly);
    const sy = toy.scale / (1 + toy.jelly);
    const still = !toy.x && !toy.y && sx === 1 && sy === 1;
    const w = opts.wrapper.style;
    w.translate = still ? "" : `${toy.x}px ${toy.y}px`;
    w.rotate = still ? "" : `${toy.axis}rad`;
    w.scale = still ? "" : `${sx} ${sy}`;
    opts.canvas.style.rotate = still ? "" : `${-toy.axis}rad`;
    if (toy.state !== state) {
      state = toy.state;
      opts.canvas.dataset.state = state;
    }
  };

  const tick = (dt: number) => {
    const busy = toy.step(dt);
    let moving = false;
    if (!calm) {
      t += dt;
      const k = 1 - Math.exp(-dt * 3);
      tilt.x += (pointer.x - tilt.x) * k;
      tilt.y += (pointer.y - tilt.y) * k;
      moving = true;
    }
    apply();
    draw();
    return busy || moving;
  };

  apply();
  const stopLoop = subscribe(tick);
  const stopGrab = grabbable({ el: opts.wrapper, reach: opts.reach, toy, destination: opts.destination });
  return {
    draw,
    shift(dx: number, dy: number) {
      toy.shift(dx, dy);
      apply();
      wake();
    },
    destroy() {
      stopLoop();
      stopGrab();
    },
  };
}
