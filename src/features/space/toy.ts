import { joinStage, onTick, wakeStage } from "../../engine/physics2d/loop";
import type { Layer, Stage } from "../../engine/physics2d/stage";
import type { Body, MoonRenderer } from "../moon/renderer";
import { grabbable, pointer } from "./interaction";
import type { DestinationId } from "./destinations";
import { calm as calmFeel, lively, Toy } from "./physics";

const HITS: Layer[] = ["wall", "piece", "card", "planet", "moon", "cord", "particle"];
const resting = (toy: Toy) => toy.mode === "home";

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
  layer: "planet" | "moon";
  pose: (p: Pose) => Body[];
}) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const toy = new Toy(calm ? calmFeel : lively);
  const tilt = { x: 0, y: 0 };
  let t = 0;
  let state = "";
  let shown = { x: 0, y: 0 };
  let attached = false;
  let stirring = false;

  const draw = () => opts.renderer.draw(opts.pose({ t, toy, tilt }));

  const apply = () => {
    const sx = toy.scale * (1 + toy.jelly);
    const sy = toy.scale / (1 + toy.jelly);
    const still = !toy.x && !toy.y && sx === 1 && sy === 1;
    shown = { x: toy.x, y: toy.y };
    const w = opts.wrapper.style;
    w.translate = still ? "" : `${toy.x}px ${toy.y}px`;
    w.rotate = still ? "" : `${toy.axis}rad`;
    w.scale = still ? "" : `${sx} ${sy}`;
    opts.canvas.style.rotate = still ? "" : `${-toy.axis}rad`;
    if (!opts.canvas.getAttribute("style")) opts.canvas.removeAttribute("style");
    if (toy.state !== state) {
      state = toy.state;
      opts.canvas.dataset.state = state;
    }
  };

  const tick = (dt: number) => {
    const busy = attached ? stirring : toy.step(dt);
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

  const home = () => {
    const r = opts.wrapper.getBoundingClientRect();
    return { x: r.left + r.width / 2 - shown.x, y: r.top + r.height / 2 - shown.y };
  };
  const radius = () => opts.wrapper.offsetWidth * opts.reach * 0.85;

  const join = (stage: Stage) => {
    const { Bodies, Body } = stage.matter;
    const owner = `toy-${opts.destination}`;
    let at = home();
    let size = Math.max(radius(), 4);
    const body = Bodies.circle(at.x, at.y, size, { frictionAir: 0, friction: 0.05, restitution: 0.55, density: 0.004 });
    const handle = stage.add(body, { owner, layer: opts.layer, collides: HITS, gravityScale: 0 });
    Body.setStatic(body, true);
    attached = true;
    const offFrame = stage.onFrame(() => {
      at = home();
      const r = radius();
      if (r > 4 && Math.abs(r - size) > 0.5) {
        Body.scale(body, r / size, r / size);
        size = r;
      }
      if (body.isStatic) Body.setPosition(body, at);
    });
    const offStep = stage.onStep((dt) => {
      if (resting(toy)) {
        stirring = toy.step(dt);
        if (!body.isStatic) Body.setStatic(body, true);
        Body.setPosition(body, at);
        return;
      }
      if (body.isStatic) {
        Body.setStatic(body, false);
        Body.setPosition(body, { x: at.x + toy.x, y: at.y + toy.y });
      } else {
        const v = stage.speed(body);
        toy.x = body.position.x - at.x;
        toy.y = body.position.y - at.y;
        toy.vx = v.x;
        toy.vy = v.y;
      }
      stirring = toy.step(dt);
      if (resting(toy)) return;
      stage.velocity(body, (at.x + toy.x - body.position.x) / dt, (at.y + toy.y - body.position.y) / dt);
    });
    const offHit = stage.onCollide(owner, (c) => {
      if (c.speed > 150) toy.bump(c.speed);
    });
    return () => {
      attached = false;
      offFrame();
      offStep();
      offHit();
      stage.remove(handle);
    };
  };

  apply();
  const stopLoop = onTick(tick);
  const leaveStage = joinStage(join);
  const stopGrab = grabbable({ el: opts.wrapper, reach: opts.reach, toy, destination: opts.destination });
  return {
    draw,
    shift(dx: number, dy: number) {
      toy.shift(dx, dy);
      apply();
      wakeStage();
    },
    destroy() {
      stopLoop();
      leaveStage();
      stopGrab();
    },
  };
}
