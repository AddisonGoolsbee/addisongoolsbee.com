import { acquireStage, releaseStage, wakeStage } from "../../engine/physics2d/loop";
import type { Handle, Stage } from "../../engine/physics2d/stage";
import { palette } from "../../palette";
import { pocket } from "../../pocket";
import { HONK } from "../honk";
import { LAYERS } from "../../engine/physics2d/layers";
import { moonFree } from "./moonFree";

export const DOWN = "goose-down";
const STUN = 1.3;
const HIT = 120;

pocket.register({
  items: [{ id: DOWN, name: "Goose Down", blurb: "Knocked out of a goose by the moon. Very soft. Still a little indignant.", model: "feather" }],
});

export const flockSize = (flight: number) => Math.min(65, 2 ** (flight + 2) + 1);

export function slot(i: number, s: number) {
  const rank = Math.ceil(i / 2);
  const side = i % 2 ? -1 : 1;
  return { back: rank * s * 0.85, across: side * rank * s * 0.55 };
}

interface Goose {
  h: Handle;
  i: number;
  phase: number;
  stun: number;
  spin: number;
  rot: number;
  next: number;
}

interface Feather {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  life: number;
}

let flights = 0;
const voices = Array.from({ length: 3 }, () => Object.assign(new Audio(HONK), { preservesPitch: false, volume: 0.35 }));
let voice = 0;

function call(rate: number) {
  const a = voices[voice++ % voices.length];
  a.playbackRate = rate;
  a.currentTime = 0;
  a.play().catch((err) => console.error("Failed to play sound:", err));
}

type P = [number, number][];
const BODY: P = [[-0.5, 0], [-0.3, -0.12], [0.15, -0.14], [0.36, -0.06], [0.38, 0.04], [0.1, 0.14], [-0.35, 0.1]];
const TAIL: P = [[-0.45, -0.02], [-0.64, -0.08], [-0.62, 0.07], [-0.45, 0.05]];
const NECK: P = [[0.3, -0.1], [0.62, -0.17], [0.66, -0.05], [0.34, 0.03]];
const HEAD: P = [[0.6, -0.2], [0.74, -0.23], [0.81, -0.15], [0.75, -0.07], [0.62, -0.08]];
const BEAK: P = [[0.8, -0.18], [0.94, -0.14], [0.8, -0.1]];
const wing = (f: number): P => [[0.14, -0.1], [0.02, -0.12 - 0.42 * f], [-0.3, -0.12 - 0.62 * f], [-0.2, -0.08]];

function shape(g: CanvasRenderingContext2D, pts: P, s: number, fill: string) {
  g.beginPath();
  pts.forEach(([x, y], k) => (k ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s)));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.stroke();
}

export function drawGoose(g: CanvasRenderingContext2D, s: number, flap: number) {
  g.lineJoin = "round";
  g.lineWidth = Math.max(2, s * 0.045);
  g.strokeStyle = palette.ink;
  shape(g, wing(Math.sin(flap + 0.5)), s, palette["paper-dim"]);
  shape(g, TAIL, s, palette["paper-dim"]);
  shape(g, BODY, s, palette.moonlit);
  shape(g, NECK, s, palette.moonlit);
  shape(g, HEAD, s, palette.moonlit);
  shape(g, BEAK, s, palette.gold);
  g.fillStyle = palette.ink;
  g.beginPath();
  g.arc(0.72 * s, -0.16 * s, Math.max(1.5, s * 0.025), 0, Math.PI * 2);
  g.fill();
  shape(g, wing(Math.sin(flap)), s, palette["moonlit-hi"]);
}

export async function migrate() {
  const flight = flights++;
  const owner = `skein-${flight}`;
  const n = flockSize(flight);
  const dir = flight % 2 ? -1 : 1;
  const W = innerWidth;
  const H = innerHeight;
  const s = Math.min(90, Math.max(40, W * 0.045));
  const speed = Math.max(220, W / 6);
  const span = slot(n - 1, s).back;
  const margin = s * 1.2;
  const x0 = dir > 0 ? -margin : W + margin;
  const travel = W + margin * 2 + span;
  const y0 = H * (0.2 + 0.06 * Math.random());
  const rise = H * 0.08;

  const canvas = document.createElement("canvas");
  canvas.dataset.testid = "skein";
  canvas.dataset.geese = String(n);
  canvas.dataset.flight = String(flight + 1);
  canvas.dataset.struck = "0";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "2100" });
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  document.body.append(canvas);
  const g = canvas.getContext("2d")!;

  const stage: Stage = await acquireStage(owner);
  const { Bodies, Body } = stage.matter;
  let t = 0;
  const lead = (at: number) => {
    const d = Math.min(at * speed, travel);
    return { x: x0 + dir * d, y: y0 - rise * (d / travel) + Math.sin(at * 1.3) * s * 0.15 };
  };
  const target = (i: number, at: number) => {
    const l = lead(at);
    const o = slot(i, s);
    return { x: l.x - dir * o.back, y: l.y + o.across + Math.sin(at * 2.1 + i) * s * 0.06 };
  };
  const geese: Goose[] = Array.from({ length: n }, (_, i) => {
    const at = target(i, 0);
    const body = Bodies.circle(at.x, at.y, s * 0.38, { frictionAir: 0, restitution: 0.4, density: 0.0005 });
    Body.setInertia(body, Infinity);
    const h = stage.add(body, { owner, layer: "piece", collides: [], gravityScale: 0 });
    return { h, i, phase: Math.random() * Math.PI * 2, stun: 0, spin: 0, rot: 0, next: 0.4 + Math.random() * 2 };
  });
  const byBody = new Map(geese.map((q) => [q.h.body.id, q]));
  const feathers: Feather[] = [];
  let struck = 0;
  call(0.2);

  const offHit = stage.onCollide(owner, (c) => {
    const q = byBody.get(c.self.body.id);
    if (!q || q.stun > 0 || c.other.layer !== "moon" || c.speed < HIT) return;
    q.stun = STUN;
    q.h.gravityScale = 1;
    q.spin = (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 5);
    call(1.3 + Math.random() * 0.4);
    const p = q.h.body.position;
    for (let k = 0; k < 7; k++) feathers.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 220, rot: Math.random() * 6, life: 2.4 });
    canvas.dataset.struck = String(++struck);
    pocket.give(DOWN);
  });

  const offStep = stage.onStep((dt) => {
    t += dt;
    const mask = moonFree() ? LAYERS.moon : 0;
    for (const q of geese) {
      const b = q.h.body;
      b.collisionFilter.mask = mask | (q.stun > 0 ? LAYERS.wall : 0);
      if (q.stun > 0) {
        q.stun -= dt;
        q.rot += q.spin * dt;
        if (q.stun <= 0) q.h.gravityScale = 0;
        continue;
      }
      q.rot *= Math.exp(-6 * dt);
      const to = target(q.i, t);
      let vx = (to.x - b.position.x) / 0.15;
      let vy = (to.y - b.position.y) / 0.15;
      const v = Math.hypot(vx, vy);
      const cap = speed * 2.2;
      if (v > cap) [vx, vy] = [(vx / v) * cap, (vy / v) * cap];
      stage.velocity(b, vx, vy);
      q.next -= dt;
      if (q.next <= 0) {
        q.next = 1.5 + Math.random() * 3;
        if (Math.random() < 0.5) call(0.85 + Math.random() * 0.45);
      }
    }
    for (const f of feathers) {
      f.life -= dt;
      f.vx *= Math.exp(-2 * dt);
      f.vy = Math.min(f.vy + 300 * dt, 60);
      f.x += (f.vx + Math.sin(f.life * 5) * 40) * dt;
      f.y += f.vy * dt;
      f.rot += dt * 2;
    }
  });

  const offFrame = stage.onFrame(() => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    for (const q of geese) {
      const p = q.h.body.position;
      const v = stage.speed(q.h.body);
      g.save();
      g.translate(p.x, p.y);
      g.scale(dir, 1);
      g.rotate(q.rot + (q.stun > 0 ? 0 : Math.atan2(v.y, Math.abs(v.x) + speed) * 0.6));
      drawGoose(g, s, t * (q.stun > 0 ? 22 : 9) + q.phase);
      g.restore();
    }
    g.lineWidth = 1.5;
    g.strokeStyle = palette.ink;
    g.fillStyle = palette["moonlit-hi"];
    for (const f of feathers) {
      if (f.life <= 0) continue;
      g.save();
      g.globalAlpha = Math.min(1, f.life);
      g.translate(f.x, f.y);
      g.rotate(f.rot);
      g.beginPath();
      g.ellipse(0, 0, s * 0.14, s * 0.05, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    }
    const l = geese[0].h.body.position;
    canvas.dataset.lead = `${Math.round(l.x)},${Math.round(l.y)}`;
    const gone = t * speed > travel + span && geese.every((q) => q.stun <= 0 && (dir > 0 ? q.h.body.position.x > W + s : q.h.body.position.x < -s));
    if (gone || t > 60) done();
    return !gone;
  });

  let finished = false;
  function done() {
    if (finished) return;
    finished = true;
    offHit();
    offStep();
    offFrame();
    for (const q of geese) stage.remove(q.h);
    canvas.remove();
    releaseStage(owner);
  }
  wakeStage();
}
