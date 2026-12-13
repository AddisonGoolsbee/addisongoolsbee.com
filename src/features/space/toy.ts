import { joinStage, onTick, wakeStage } from "../../engine/physics2d/loop";
import type { Layer, MBody, Stage } from "../../engine/physics2d/stage";
import type { Body, MoonRenderer } from "../moon/renderer";
import { grabbable, pointer } from "./interaction";
import type { DestinationId } from "./destinations";
import { calm as calmFeel, lively, Toy } from "./physics";
import { RESET_EVENT } from "../../secrets/resetEvent";

const HITS: Layer[] = ["wall", "piece", "card", "planet", "moon", "cord", "particle"];
const LIFTED = "2420";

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

export interface Band {
  length: number;
  thickness: number;
  angle: number;
}

function makeBody(stage: Stage, x: number, y: number, r: number, band?: Band): MBody {
  const { Bodies, Body } = stage.matter;
  const feel = { frictionAir: 0, friction: 0.05, restitution: 0.55, density: 0.004 };
  const core = Bodies.circle(x, y, r, feel);
  if (!band) return core;
  const ring = Bodies.rectangle(x, y, r * band.length, r * band.thickness, { ...feel, angle: band.angle, chamfer: { radius: (r * band.thickness) / 2 - 0.5 } });
  return Body.create({ ...feel, parts: [core, ring] });
}

export function animateToy(opts: {
  wrapper: HTMLElement;
  canvas: HTMLCanvasElement;
  renderer: MoonRenderer;
  reach: number;
  destination: DestinationId;
  layer: "planet" | "moon";
  band?: Band;
  pose: (p: Pose) => Body[];
}) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const toy = new Toy(calm ? calmFeel : lively);
  const tilt = { x: 0, y: 0 };
  const { wrapper, canvas } = opts;
  let t = 0;
  let state = "";
  let shown = { x: 0, y: 0 };
  let attached = false;
  let stirring = false;
  let lifted = false;
  let moved = false;
  let placed: { x: number; y: number } | null = null;

  const disc = document.createElement("div");
  Object.assign(disc.style, {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: `${opts.reach * 200}%`,
    height: `${opts.reach * 200}%`,
    translate: "-50% -50%",
    borderRadius: "50%",
    touchAction: "none",
  });
  wrapper.append(disc);

  const draw = () => opts.renderer.draw(opts.pose({ t, toy, tilt }));

  const home = () => {
    const r = wrapper.getBoundingClientRect();
    return { x: r.left + r.width / 2 - shown.x, y: r.top + r.height / 2 - shown.y };
  };
  const radius = () => wrapper.offsetWidth * opts.reach * 0.85;

  const limits = (at: { x: number; y: number }) => {
    const r = wrapper.offsetWidth * opts.reach;
    const b = opts.band;
    const along = b ? (radius() * b.length) / 2 : 0;
    const across = b ? (radius() * b.thickness) / 2 : 0;
    const ex = b ? Math.max(r, along * Math.cos(b.angle) + across * Math.sin(b.angle)) : r;
    const ey = b ? Math.max(r, along * Math.sin(b.angle) + across * Math.cos(b.angle)) : r;
    return { minX: ex - at.x, maxX: innerWidth - ex - at.x, minY: ey - at.y, maxY: innerHeight - ey - at.y };
  };

  const lift = () => {
    lifted = true;
    const at = home();
    const size = wrapper.offsetWidth;
    if (getComputedStyle(wrapper).position !== "fixed") {
      canvas.classList.remove("animate-pop-in");
      document.body.append(wrapper);
      moved = true;
    }
    Object.assign(wrapper.style, { position: "fixed", left: `${at.x - size / 2}px`, top: `${at.y - size / 2}px`, zIndex: LIFTED });
    disc.style.pointerEvents = "auto";
  };

  const apply = () => {
    if (toy.free && !lifted) lift();
    const sx = toy.scale * (1 + toy.jelly);
    const sy = toy.scale / (1 + toy.jelly);
    const still = !toy.x && !toy.y && sx === 1 && sy === 1;
    shown = { x: toy.x, y: toy.y };
    const w = wrapper.style;
    w.translate = still ? "" : `${toy.x}px ${toy.y}px`;
    w.rotate = still ? "" : `${toy.axis}rad`;
    w.scale = still ? "" : `${sx} ${sy}`;
    canvas.style.rotate = still ? "" : `${-toy.axis}rad`;
    if (!canvas.getAttribute("style")) canvas.removeAttribute("style");
    if (toy.state !== state) {
      state = toy.state;
      canvas.dataset.state = state;
    }
  };

  const tick = (dt: number) => {
    if (!attached && toy.mode === "flying") toy.limits = limits(home());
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

  const join = (stage: Stage) => {
    const { Body } = stage.matter;
    const owner = `toy-${opts.destination}`;
    let at = home();
    let size = Math.max(radius(), 4);
    const body = makeBody(stage, at.x, at.y, size, opts.band);
    const handle = stage.add(body, { owner, layer: opts.layer, collides: HITS, gravityScale: 0 });
    Body.setStatic(body, true);
    attached = true;
    const target = () => ({ x: at.x + toy.x, y: at.y + toy.y });
    const offFrame = stage.onFrame(() => {
      at = home();
      const r = radius();
      if (r > 4 && Math.abs(r - size) > 0.5) {
        Body.scale(body, r / size, r / size);
        size = r;
      }
      if (body.isStatic) Body.setPosition(body, target());
    });
    let was = toy.mode;
    const offStep = stage.onStep((dt) => {
      toy.limits = limits(at);
      const thrown = was === "held" && toy.mode === "flying";
      was = toy.mode;
      if (toy.pinned) {
        stirring = toy.step(dt);
        if (!body.isStatic) Body.setStatic(body, true);
        Body.setPosition(body, target());
        return;
      }
      if (body.isStatic) {
        Body.setStatic(body, false);
        Body.setInertia(body, Infinity);
        Body.setPosition(body, target());
      } else if (!thrown) {
        const v = stage.speed(body);
        toy.x = body.position.x - at.x;
        toy.y = body.position.y - at.y;
        toy.vx = v.x;
        toy.vy = v.y;
      }
      stirring = toy.step(dt);
      if (toy.pinned) return;
      if (toy.mode === "flying") return stage.velocity(body, toy.vx, toy.vy);
      const to = target();
      stage.velocity(body, (to.x - body.position.x) / dt, (to.y - body.position.y) / dt);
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

  const onResize = () => {
    if (!toy.free) return;
    toy.limits = limits(home());
    toy.contain();
    apply();
  };

  const recall = () => {
    toy.recall();
    wakeStage();
  };

  apply();
  addEventListener("resize", onResize);
  addEventListener(RESET_EVENT, recall);
  const stopLoop = onTick(tick);
  const leaveStage = joinStage(join);
  const stopGrab = grabbable({ el: wrapper, reach: opts.reach, toy, destination: opts.destination });
  return {
    draw,
    place(x: number, y: number, size: number, glide: boolean) {
      if (lifted) {
        const at = home();
        x = at.x;
        y = at.y;
      } else if (placed && glide) toy.shift(placed.x - x, placed.y - y);
      placed = { x, y };
      Object.assign(wrapper.style, { width: `${size}px`, height: `${size}px`, left: `${x - size / 2}px`, top: `${y - size / 2}px` });
      opts.renderer.resize(size, dpr);
      apply();
      draw();
      wakeStage();
    },
    destroy() {
      removeEventListener("resize", onResize);
      removeEventListener(RESET_EVENT, recall);
      stopLoop();
      leaveStage();
      stopGrab();
      if (moved) wrapper.remove();
    },
  };
}
