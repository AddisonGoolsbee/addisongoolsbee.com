import { joinStage, onTick, wakeStage } from "../../engine/physics2d/loop";
import type { Layer, MBody, Stage } from "../../engine/physics2d/stage";
import type { Body, MoonRenderer } from "../moon/renderer";
import { grabbable, pointer } from "./interaction";
import type { DestinationId } from "./destinationState";
import { calm as calmFeel, lively, Toy } from "./physics";
import { RESET_EVENT } from "../../secrets/resetEvent";
import { sfx } from "../../engine/sound";
import { coverRect, emptyMask, nearestSeen, type Mask } from "./uncover";

const HITS: Layer[] = ["wall", "piece", "card", "planet", "moon", "cord", "particle"];
const SLOW = 200;
const CELL = 6;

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

const card = () => document.querySelector('[data-testid="blurb"]')?.getBoundingClientRect();

function coverMask(): Mask {
  const mask = emptyMask(innerWidth, innerHeight, CELL);
  const r = card();
  if (r) coverRect(mask, r);
  return mask;
}

function hidden(x: number, y: number) {
  const r = card();
  return !!r && x > r.left && x < r.right && y > r.top && y < r.bottom;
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
  toy.voice = opts.layer;
  const tilt = { x: 0, y: 0 };
  const { wrapper, canvas } = opts;
  let t = 0;
  let state = "";
  let shown = { x: 0, y: 0 };
  let attached = false;
  let stirring = false;
  let lifted = false;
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
  let width = wrapper.offsetWidth;
  const radius = () => width * opts.reach * 0.85;

  const limits = (at: { x: number; y: number }) => {
    const r = width * opts.reach;
    const b = opts.band;
    const along = b ? (radius() * b.length) / 2 : 0;
    const across = b ? (radius() * b.thickness) / 2 : 0;
    const ex = b ? Math.max(r, along * Math.cos(b.angle) + across * Math.sin(b.angle)) : r;
    const ey = b ? Math.max(r, along * Math.sin(b.angle) + across * Math.cos(b.angle)) : r;
    return { minX: ex - at.x, maxX: innerWidth - ex - at.x, minY: ey - at.y, maxY: innerHeight - ey - at.y };
  };

  const lift = () => {
    lifted = true;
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

  let resting = false;
  const settle = (busy: boolean) => {
    const stopped = toy.mode === "rest" && !resting;
    resting = toy.mode === "rest";
    const slow = toy.mode === "flying" && toy.flight > 0.05 && Math.hypot(toy.vx, toy.vy) < SLOW;
    if (!(stopped || slow)) return busy;
    const at = home();
    const end = toy.restsAt();
    if (!hidden(at.x + end.x, at.y + end.y)) return busy;
    const l = limits(at);
    const spot = nearestSeen(coverMask(), at.x + end.x, at.y + end.y, width * opts.reach, {
      minX: at.x + l.minX,
      maxX: at.x + l.maxX,
      minY: at.y + l.minY,
      maxY: at.y + l.maxY,
    });
    if (spot && Math.hypot(spot.x - at.x - end.x, spot.y - at.y - end.y) < 1) return busy;
    if (spot) toy.nudge(spot.x - at.x, spot.y - at.y);
    else toy.recall();
    resting = false;
    return true;
  };

  const tick = (dt: number) => {
    if (!attached && toy.mode === "flying") toy.limits = limits(home());
    const busy = attached ? stirring : settle(toy.step(dt));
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
      stirring = settle(toy.step(dt));
      if (toy.pinned) return;
      if (toy.mode === "flying") return stage.velocity(body, toy.vx, toy.vy);
      const to = target();
      stage.velocity(body, (to.x - body.position.x) / dt, (to.y - body.position.y) / dt);
    });
    const offHit = stage.onCollide(owner, (c) => {
      if (c.speed > 150) {
        toy.bump(c.speed);
        sfx(c.other.layer === "planet" || c.other.layer === "moon" ? "toy.clash" : "toy.bump", { kind: opts.layer, speed: c.speed });
      }
      if (c.other.owner !== "logo" || !toy.pinned || c.speed < 200) return;
      const dx = body.position.x - c.other.body.position.x;
      const dy = body.position.y - c.other.body.position.y;
      const d = Math.hypot(dx, dy) || 1;
      const kick = Math.min(c.speed * 0.6, 1400);
      toy.release((dx / d) * kick, (dy / d) * kick);
      wakeStage();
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
    shake(level: number) {
      toy.shake(level);
      draw();
      wakeStage();
    },
    swell(amount: number) {
      toy.swell = amount;
      wakeStage();
    },
    place(x: number, y: number, size: number, glide: boolean) {
      if (placed && toy.free) {
        const dx = placed.x - x;
        const dy = placed.y - y;
        toy.x += dx;
        toy.y += dy;
        toy.tx += dx;
        toy.ty += dy;
      } else if (placed && glide) toy.shift(placed.x - x, placed.y - y);
      placed = { x, y };
      Object.assign(wrapper.style, { width: `${size}px`, height: `${size}px`, left: `${x - size / 2}px`, top: `${y - size / 2}px` });
      width = size;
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
    },
  };
}
