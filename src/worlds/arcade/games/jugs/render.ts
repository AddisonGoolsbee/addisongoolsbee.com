import { drawCritic, type CriticLook } from "./critic";
import type { Effects } from "./effects";
import { JUG, jugOutline, PLINTH, rotate, UNITS_PER_CM, type Poly, type Vec } from "./geometry";
import { CEILING_CM } from "./placard";
import { drawEdges, drawOverhang } from "./marks";
import { FLOOR_Y } from "./physics";
import { seeded } from "./rng";
import type { Water } from "./slosh";
import type { Overhang } from "./structure";

export const CEILING = -CEILING_CM * UNITS_PER_CM;
const RULER_X = PLINTH.left - 44;
const LIGHT = { x: -0.55, y: -0.83 };

export interface JugLook {
  x: number;
  y: number;
  angle: number;
  offset: Vec;
  fill: number;
  water: Water;
  wave: number;
  gilded: boolean;
  capped: boolean;
}

export interface Camera {
  scale: number;
  x: number;
  y: number;
  shakeX: number;
  shakeY: number;
}

export interface Frame {
  camera: Camera;
  jugs: JugLook[];
  held?: JugLook & { rope: number };
  guide?: { x: number; from: number; to: number };
  wind: number;
  t: number;
  effects: Effects;
  critic?: CriticLook;
  top?: { y: number; cm: number };
  light: number;
  rise: number;
  overhangs: Overhang[];
  preview?: Overhang;
  artwork?: Artwork;
}

export interface Artwork {
  jugs: JugLook[];
  title: string;
  score: number;
  wide: boolean;
}

export const artworkFrame = (wide: boolean) =>
  wide ? { x: 222, y: -250, w: 150, h: 112 } : { x: 138, y: -360, w: 116, h: 88 };

function toPath(poly: Poly) {
  const p = new Path2D();
  poly.forEach((v, i) => (i ? p.lineTo(v.x, v.y) : p.moveTo(v.x, v.y)));
  p.closePath();
  return p;
}

const OUTER = toPath(jugOutline());
const STARS = (() => {
  const rand = seeded(5);
  return Array.from({ length: 220 }, () => ({
    x: (rand() - 0.5) * 3600,
    y: CEILING - 20 - rand() * 4200,
    r: 0.6 + rand() * rand() * 2.2,
    phase: rand() * 6.28,
  }));
})();
const STREAKS = (() => {
  const rand = seeded(9);
  return Array.from({ length: 26 }, () => ({ y: rand(), offset: rand(), length: 50 + rand() * 90, speed: 0.7 + rand() * 0.6 }));
})();

interface Sprites {
  scale: number;
  back: HTMLCanvasElement;
  front: HTMLCanvasElement;
  silhouette: HTMLCanvasElement;
  cap: HTMLCanvasElement;
  gold: HTMLCanvasElement;
}

const BOX = { x: -JUG.halfWidth - 3, y: JUG.capTop - 3, w: JUG.halfWidth * 2 + 6, h: JUG.bottom - JUG.capTop + 6 };

function sprite(scale: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = Math.ceil(BOX.w * scale);
  c.height = Math.ceil(BOX.h * scale);
  const ctx = c.getContext("2d")!;
  ctx.setTransform(scale, 0, 0, scale, -BOX.x * scale, -BOX.y * scale);
  paint(ctx);
  return c;
}

function paintBack(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(-JUG.halfWidth, 0, JUG.halfWidth, 0);
  g.addColorStop(0, "rgba(58,128,214,0.62)");
  g.addColorStop(0.12, "rgba(126,190,248,0.34)");
  g.addColorStop(0.45, "rgba(190,226,255,0.16)");
  g.addColorStop(0.82, "rgba(120,182,246,0.3)");
  g.addColorStop(1, "rgba(48,114,204,0.66)");
  ctx.fillStyle = g;
  ctx.fill(OUTER);
}

function paintFront(ctx: CanvasRenderingContext2D) {
  ctx.lineWidth = 1.6;
  for (const y of [6, 24]) {
    ctx.strokeStyle = "rgba(34,96,178,0.28)";
    ctx.beginPath();
    ctx.moveTo(-JUG.halfWidth, y);
    ctx.quadraticCurveTo(0, y + 4, JUG.halfWidth, y);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.beginPath();
    ctx.moveTo(-JUG.halfWidth, y + 2.4);
    ctx.quadraticCurveTo(0, y + 6.4, JUG.halfWidth, y + 2.4);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(28,80,160,0.55)";
  ctx.lineWidth = 1.3;
  ctx.stroke(OUTER);
}

export class Scene {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly highlight: CanvasGradient;
  private sprites?: Sprites;
  private w = 1;
  private h = 1;
  private dpr = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.highlight = this.ctx.createLinearGradient(0, JUG.shoulder, 0, JUG.bottom);
    this.highlight.addColorStop(0, "rgba(255,255,255,0)");
    this.highlight.addColorStop(0.15, "rgba(255,255,255,0.7)");
    this.highlight.addColorStop(0.7, "rgba(255,255,255,0.45)");
    this.highlight.addColorStop(1, "rgba(255,255,255,0)");
  }

  private spritesFor(scale: number): Sprites {
    const want = Math.max(0.5, Math.ceil(scale * 2) / 2);
    if (this.sprites && this.sprites.scale === want) return this.sprites;
    this.sprites = {
      scale: want,
      back: sprite(want, paintBack),
      front: sprite(want, paintFront),
      silhouette: sprite(want, (ctx) => {
        ctx.fillStyle = "rgb(36,78,150)";
        ctx.fill(OUTER);
      }),
      cap: sprite(want, (ctx) => drawCap(ctx, false)),
      gold: sprite(want, (ctx) => drawCap(ctx, true)),
    };
    return this.sprites;
  }

  private stamp(image: HTMLCanvasElement) {
    this.ctx.drawImage(image, BOX.x, BOX.y, BOX.w, BOX.h);
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  toWorld(camera: Camera, sx: number, sy: number): Vec {
    return { x: camera.x + (sx - this.w / 2) / camera.scale, y: camera.y + (sy - this.h / 2) / camera.scale };
  }

  draw(f: Frame) {
    const { ctx, w, h, dpr } = this;
    const cam = f.camera;
    const k = dpr * cam.scale;
    this.spritesFor(k);
    ctx.setTransform(k, 0, 0, k, dpr * (w / 2 + cam.shakeX) - cam.x * k, dpr * (h / 2 + cam.shakeY) - cam.y * k);
    const left = cam.x - w / 2 / cam.scale - 40;
    const right = cam.x + w / 2 / cam.scale + 40;
    const top = cam.y - h / 2 / cam.scale - 40;
    const bottom = cam.y + h / 2 / cam.scale + 40;
    if (top < CEILING) this.sky(left, right, top, f.t);
    this.wall(left, right, Math.max(top, CEILING), f.light, right - left > 900);
    if (f.artwork) this.artwork(f.artwork, f.t);
    this.ruler(f.top);
    this.floor(left, right, bottom, f);
    this.plinth(f.rise);
    for (const j of f.jugs) this.shadow(j);
    for (const p of f.effects.puddles) this.puddle(p.x, p.y, p.volume);
    if (f.critic) drawCritic(ctx, f.critic);
    for (const j of f.jugs) this.jug(j, f.t);
    drawEdges(ctx, {
      left: f.overhangs.some((o) => o.edge === PLINTH.left) || f.preview?.edge === PLINTH.left,
      right: f.overhangs.some((o) => o.edge === PLINTH.right) || f.preview?.edge === PLINTH.right,
    });
    for (const o of f.overhangs) drawOverhang(ctx, o, false);
    if (f.guide) this.guide(f.guide);
    if (f.preview) drawOverhang(ctx, f.preview, true);
    if (f.held) {
      this.rope(f.held, top);
      this.jug(f.held, f.t);
    }
    this.particles(f.effects);
    if (f.wind !== 0) this.streaks(left, right, top, bottom, f.wind, f.t);
  }

  private sky(left: number, right: number, top: number, t: number) {
    const ctx = this.ctx;
    const g = ctx.createLinearGradient(0, CEILING, 0, CEILING - 900);
    g.addColorStop(0, "#121838");
    g.addColorStop(1, "#05070f");
    ctx.fillStyle = g;
    ctx.fillRect(left, top, right - left, CEILING - top);
    for (const s of STARS) {
      if (s.x < left || s.x > right || s.y < top) continue;
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 1.3 + s.phase);
      ctx.fillStyle = s.r > 1.8 ? "#ffcf3f" : "#e8edff";
      ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
    }
    ctx.globalAlpha = 1;
  }

  private wall(left: number, right: number, top: number, light: number, wide: boolean) {
    const ctx = this.ctx;
    if (light < 1) {
      ctx.fillStyle = "#c9c6bc";
      ctx.fillRect(left, top, right - left, FLOOR_Y - top);
    }
    const g = ctx.createRadialGradient(0, -200, 40, 0, -150, 980);
    g.addColorStop(0, "#fffdf6");
    g.addColorStop(0.35, "#f3f2ee");
    g.addColorStop(0.75, "#dedbd2");
    g.addColorStop(1, "#c9c6bc");
    ctx.globalAlpha = light;
    ctx.fillStyle = g;
    ctx.fillRect(left, top, right - left, FLOOR_Y - top);
    const cone = ctx.createLinearGradient(0, CEILING, 0, PLINTH.top);
    cone.addColorStop(0, "rgba(255,250,232,0.55)");
    cone.addColorStop(1, "rgba(255,250,232,0)");
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(-26, CEILING + 26);
    ctx.lineTo(26, CEILING + 26);
    ctx.lineTo(300, PLINTH.top + 40);
    ctx.lineTo(-300, PLINTH.top + 40);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (top <= CEILING + 30) {
      ctx.fillStyle = "#fbfbf9";
      ctx.fillRect(left, CEILING - 8, right - left, 14);
      ctx.fillStyle = "rgba(26,33,56,0.16)";
      ctx.fillRect(left, CEILING + 6, right - left, 3);
      ctx.fillStyle = "#1a2138";
      ctx.fillRect(-40, CEILING - 2, 80, 6);
      ctx.save();
      ctx.translate(0, CEILING + 4);
      ctx.rotate(0.12);
      ctx.fillStyle = "#303f6f";
      ctx.fillRect(-14, 0, 28, 24);
      ctx.fillStyle = `rgba(255,236,170,${0.4 + 0.6 * light})`;
      ctx.fillRect(-12, 22, 24, 4);
      ctx.restore();
    }
    if (!wide) return;
    ctx.fillStyle = "rgba(26,33,56,0.72)";
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "right";
    ctx.font = "600 54px Fredoka, sans-serif";
    ctx.fillText("Jugs", -215, -196);
    ctx.font = "500 15px Fredoka, sans-serif";
    ctx.fillStyle = "rgba(26,33,56,0.55)";
    ctx.fillText("Recent work in polycarbonate", -215, -170);
    ctx.font = "500 11px Nunito, sans-serif";
    ctx.fillText("Please do not drink the art", -215, -151);
  }

  private artwork(a: Artwork, t: number) {
    const ctx = this.ctx;
    const box = artworkFrame(a.wide);
    const x = box.x - box.w / 2;
    const y = box.y - box.h / 2;
    const glow = ctx.createRadialGradient(box.x, y - 10, 4, box.x, box.y, box.h);
    glow.addColorStop(0, "rgba(255,250,232,0.55)");
    glow.addColorStop(1, "rgba(255,250,232,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - box.w * 0.4, y - 30, box.w * 1.8, box.h * 1.7);
    ctx.fillStyle = "rgba(26,33,56,0.14)";
    ctx.fillRect(x + 5, y + 6, box.w, box.h);
    ctx.fillStyle = "#1a2138";
    ctx.fillRect(x, y, box.w, box.h);
    ctx.fillStyle = "#fbfbf9";
    ctx.fillRect(x + 4, y + 4, box.w - 8, box.h - 8);
    const inner = { x: x + 10, y: y + 10, w: box.w - 20, h: box.h - 20 };
    const sky = ctx.createRadialGradient(inner.x + inner.w / 2, inner.y, 2, inner.x + inner.w / 2, inner.y + inner.h / 2, inner.w);
    sky.addColorStop(0, "#fffdf6");
    sky.addColorStop(1, "#d9d6cc");
    ctx.fillStyle = sky;
    ctx.fillRect(inner.x, inner.y, inner.w, inner.h);
    this.layout(a.jugs, inner, t);
    const plaque = { w: box.w - 20, h: 30 };
    const py = y + box.h + 10;
    ctx.fillStyle = "#fbfbf9";
    ctx.fillRect(box.x - plaque.w / 2, py, plaque.w, plaque.h);
    ctx.strokeStyle = "rgba(26,33,56,0.18)";
    ctx.lineWidth = 1;
    ctx.strokeRect(box.x - plaque.w / 2 + 0.5, py + 0.5, plaque.w - 1, plaque.h - 1);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#1a2138";
    ctx.font = "italic 600 10px Fredoka, sans-serif";
    ctx.fillText(fit(ctx, a.title, plaque.w - 10), box.x, py + 10);
    ctx.fillStyle = "rgba(26,33,56,0.6)";
    ctx.font = "600 8px Nunito, sans-serif";
    ctx.fillText(`YOUR BEST · ${a.score.toLocaleString("en-US")}`, box.x, py + 22);
  }

  snapshot(jugs: JugLook[]) {
    const ctx = this.ctx;
    const box = { x: 0, y: 0, w: this.w, h: this.h };
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const wall = ctx.createRadialGradient(box.w / 2, 0, 4, box.w / 2, box.h / 2, box.w);
    wall.addColorStop(0, "#fffdf6");
    wall.addColorStop(1, "#d9d6cc");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, box.w, box.h);
    this.layout(jugs, box, 0);
  }

  private layout(jugs: JugLook[], inner: { x: number; y: number; w: number; h: number }, t: number) {
    const ctx = this.ctx;
    let l = PLINTH.left - 16;
    let r = PLINTH.right + 16;
    let top = PLINTH.top - 70;
    for (const j of jugs) {
      l = Math.min(l, j.x - 52);
      r = Math.max(r, j.x + 52);
      top = Math.min(top, j.y - 62);
    }
    const bottom = FLOOR_Y + 8;
    const k = Math.min(inner.w / (r - l), inner.h / (bottom - top));
    if (!this.sprites) this.spritesFor(k * this.dpr);
    ctx.save();
    ctx.beginPath();
    ctx.rect(inner.x, inner.y, inner.w, inner.h);
    ctx.clip();
    ctx.translate(inner.x + inner.w / 2, inner.y + inner.h / 2);
    ctx.scale(k, k);
    ctx.translate(-(l + r) / 2, -(top + bottom) / 2);
    ctx.fillStyle = "#a9a59b";
    ctx.fillRect(l - 400, FLOOR_Y, r - l + 800, 400);
    ctx.fillStyle = "#fbfbf9";
    ctx.fillRect(PLINTH.left, PLINTH.top, PLINTH.right - PLINTH.left, PLINTH.bottom - PLINTH.top);
    ctx.strokeStyle = "rgba(26,33,56,0.25)";
    ctx.lineWidth = 2 / k;
    ctx.strokeRect(PLINTH.left, PLINTH.top, PLINTH.right - PLINTH.left, PLINTH.bottom - PLINTH.top);
    for (const j of jugs) this.jug(j, t);
    ctx.restore();
  }

  private ruler(top?: { y: number; cm: number }) {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(255,253,246,0.7)";
    ctx.fillRect(RULER_X - 3, CEILING + 10, 14, -CEILING - 10);
    ctx.strokeStyle = "rgba(26,33,56,0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let cm = 0; cm * 2 < -CEILING - 20; cm += 10) {
      const y = -cm * 2;
      const len = cm % 50 === 0 ? 14 : 7;
      ctx.moveTo(RULER_X + 11 - len, y);
      ctx.lineTo(RULER_X + 11, y);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(26,33,56,0.5)";
    ctx.font = "600 11px Fredoka, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let cm = 50; cm * 2 < -CEILING - 20; cm += 50) ctx.fillText(`${(cm / 100).toFixed(1)} m`, RULER_X - 7, -cm * 2);
    if (!top || top.cm <= 0) return;
    ctx.fillStyle = "#ffcf3f";
    ctx.strokeStyle = "#b98a00";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(RULER_X + 12, top.y);
    ctx.lineTo(RULER_X + 24, top.y - 7);
    ctx.lineTo(RULER_X + 24, top.y + 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = "rgba(185,138,0,0.55)";
    ctx.beginPath();
    ctx.moveTo(RULER_X + 26, top.y);
    ctx.lineTo(PLINTH.left - 4, top.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private floor(left: number, right: number, bottom: number, f: Frame) {
    const ctx = this.ctx;
    ctx.fillStyle = "#f3f2ee";
    ctx.fillRect(left, FLOOR_Y - 9, right - left, 9);
    ctx.fillStyle = "rgba(26,33,56,0.2)";
    ctx.fillRect(left, FLOOR_Y - 10, right - left, 1.5);
    const g = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + 160);
    g.addColorStop(0, "#a9a59b");
    g.addColorStop(1, "#6f6c66");
    ctx.fillStyle = g;
    ctx.fillRect(left, FLOOR_Y, right - left, bottom - FLOOR_Y);
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, FLOOR_Y, right - left, bottom - FLOOR_Y);
    ctx.clip();
    ctx.transform(1, 0, 0, -0.6, 0, FLOOR_Y * 1.6);
    ctx.globalAlpha = 0.16;
    this.plinth(f.rise);
    for (const j of f.jugs) this.jug(j, f.t);
    ctx.restore();
    const shade = ctx.createRadialGradient(0, FLOOR_Y + 2, 10, 0, FLOOR_Y + 2, 170);
    shade.addColorStop(0, "rgba(26,33,56,0.35)");
    shade.addColorStop(1, "rgba(26,33,56,0)");
    ctx.fillStyle = shade;
    ctx.save();
    ctx.translate(0, FLOOR_Y + 2);
    ctx.scale(1, 0.12);
    ctx.fillRect(-180, -170, 360, 340);
    ctx.restore();
  }

  private plinth(rise: number) {
    const ctx = this.ctx;
    const drop = (1 - rise) * (PLINTH.bottom - PLINTH.top + 10);
    const x = PLINTH.left;
    const w = PLINTH.right - PLINTH.left;
    const h = PLINTH.bottom - PLINTH.top;
    ctx.save();
    if (rise < 1) {
      ctx.beginPath();
      ctx.rect(x - 20, -2000, w + 40, 2000 + FLOOR_Y);
      ctx.clip();
      ctx.translate(0, drop);
    }
    const face = ctx.createLinearGradient(x, 0, x + w, 0);
    face.addColorStop(0, "#fbfbf9");
    face.addColorStop(0.6, "#f1f0ea");
    face.addColorStop(1, "#dcdad2");
    ctx.fillStyle = face;
    ctx.fillRect(x, PLINTH.top, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, PLINTH.top, w, 3);
    const foot = ctx.createLinearGradient(0, PLINTH.bottom - 30, 0, PLINTH.bottom);
    foot.addColorStop(0, "rgba(26,33,56,0)");
    foot.addColorStop(1, "rgba(26,33,56,0.12)");
    ctx.fillStyle = foot;
    ctx.fillRect(x, PLINTH.bottom - 30, w, 30);
    ctx.strokeStyle = "rgba(26,33,56,0.18)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, PLINTH.top + 0.5, w - 1, h - 1);
    ctx.restore();
  }

  private place(j: JugLook) {
    const ctx = this.ctx;
    ctx.translate(j.x, j.y);
    ctx.rotate(j.angle);
    ctx.translate(-j.offset.x, -j.offset.y);
  }

  private shadow(j: JugLook) {
    const ctx = this.ctx;
    ctx.globalAlpha = 0.028 + j.fill * 0.02;
    for (const k of [0.6, 1, 1.4]) {
      ctx.save();
      ctx.translate(12 * k, 10 * k);
      this.place(j);
      this.stamp(this.sprites!.silhouette);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private jug(j: JugLook, t: number) {
    const ctx = this.ctx;
    const sprites = this.sprites!;
    ctx.save();
    this.place(j);
    this.stamp(sprites.back);
    if (j.fill > 0 && j.water.poly.length) this.water(j, t);
    this.stamp(sprites.front);
    const light = rotate(LIGHT, -j.angle);
    const hx = Math.max(-1, Math.min(1, light.x * 1.4)) * 15;
    ctx.fillStyle = this.highlight;
    ctx.fillRect(hx - 3.5, JUG.shoulder - 2, 7, JUG.bottom - JUG.shoulder - 6);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(-hx * 0.9 - 1.2, JUG.shoulder + 6, 2.4, JUG.bottom - JUG.shoulder - 20);
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(hx - 9, JUG.shoulder - 3);
    ctx.quadraticCurveTo(hx * 0.6 - 6, JUG.neck + 6, -2, JUG.neck + 3);
    ctx.stroke();
    if (j.capped) this.stamp(j.gilded ? sprites.gold : sprites.cap);
    else {
      ctx.strokeStyle = "rgba(28,80,160,0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-JUG.neckHalf, JUG.capBottom);
      ctx.lineTo(JUG.neckHalf, JUG.capBottom);
      ctx.stroke();
    }
    ctx.restore();
  }

  private water(j: JugLook, t: number) {
    const ctx = this.ctx;
    const { poly, down, level } = j.water;
    const perp = { x: down.y, y: -down.x };
    const wave = (s: number) =>
      j.wave * (Math.sin(s * 0.11 + t * 7.5) * 0.7 + Math.sin(s * 0.27 - t * 11) * 0.3) + Math.sin(s * 0.05 + t * 2) * 0.5;
    const onSurface = (p: Vec) => Math.abs(p.x * down.x + p.y * down.y - level) < 1e-3;
    const surface: Vec[][] = [];
    ctx.beginPath();
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      if (i) ctx.lineTo(a.x, a.y);
      else ctx.moveTo(a.x, a.y);
      if (!onSurface(a) || !onSurface(b)) continue;
      const line: Vec[] = [a];
      const steps = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 6));
      for (let k = 1; k < steps; k++) {
        const u = k / steps;
        const x = a.x + (b.x - a.x) * u;
        const y = a.y + (b.y - a.y) * u;
        const lift = wave(x * perp.x + y * perp.y) * Math.sin(Math.PI * u);
        const p = { x: x - down.x * lift, y: y - down.y * lift };
        ctx.lineTo(p.x, p.y);
        line.push(p);
      }
      line.push(b);
      surface.push(line);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(down.x * level, down.y * level, down.x * (level + 110), down.y * (level + 110));
    g.addColorStop(0, "rgba(120,200,255,0.62)");
    g.addColorStop(0.25, "rgba(64,150,236,0.6)");
    g.addColorStop(1, "rgba(24,92,196,0.78)");
    ctx.fillStyle = g;
    ctx.fill();
    for (const [width, color, sink] of [
      [3, "rgba(200,236,255,0.45)", 2.5],
      [1.5, "rgba(240,251,255,0.95)", 0],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const line of surface) line.forEach((p, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, p.x + down.x * sink, p.y + down.y * sink));
      ctx.stroke();
    }
  }

  private guide(g: { x: number; from: number; to: number }) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setLineDash([5, 7]);
    ctx.strokeStyle = "rgba(17,94,89,0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(g.x, g.from);
    ctx.lineTo(g.x, g.to);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(17,94,89,0.3)";
    ctx.beginPath();
    ctx.ellipse(g.x, g.to, 10, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private rope(j: JugLook & { rope: number }, top: number) {
    const ctx = this.ctx;
    const tip = rotate({ x: -j.offset.x, y: JUG.capTop - j.offset.y }, j.angle);
    const x = j.x + tip.x;
    const y = j.y + tip.y;
    ctx.strokeStyle = "rgba(26,33,56,0.55)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + j.rope, top);
    ctx.stroke();
    ctx.fillStyle = "#303f6f";
    ctx.beginPath();
    ctx.arc(x, y - 3, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  private puddle(x: number, y: number, volume: number) {
    const ctx = this.ctx;
    const r = 8 + Math.sqrt(volume) * 1.9;
    ctx.fillStyle = "rgba(96,168,236,0.38)";
    ctx.beginPath();
    ctx.ellipse(x, y + 1, r, Math.min(5, 1.5 + r * 0.05), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(235,248,255,0.55)";
    ctx.fillRect(x - r * 0.5, y - 0.5, r * 0.6, 1);
  }

  private particles(e: Effects) {
    const ctx = this.ctx;
    for (const p of e.puffs) {
      ctx.fillStyle = `rgba(236,233,224,${0.55 * p.life})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(110,186,250,0.85)";
    ctx.beginPath();
    for (const d of e.drops) {
      ctx.moveTo(d.x + d.r, d.y);
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath();
    for (const d of e.drops) ctx.rect(d.x - d.r * 0.5, d.y - d.r * 0.5, d.r * 0.5, d.r * 0.5);
    ctx.fill();
    for (const c of e.caps) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.translate(0, (JUG.capTop + JUG.capBottom) / -2);
      this.stamp(c.gilded ? this.sprites!.gold : this.sprites!.cap);
      ctx.restore();
    }
  }

  private streaks(left: number, right: number, top: number, bottom: number, wind: number, t: number) {
    const ctx = this.ctx;
    const span = right - left;
    const dir = Math.sign(wind);
    const strength = Math.min(1.3, Math.abs(wind));
    const heads: number[] = [];
    ctx.lineCap = "round";
    ctx.strokeStyle = `rgba(48,63,111,${0.13 * strength})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const s of STREAKS) {
      const p = (s.offset + t * s.speed * 1.2) % 1;
      const x = dir > 0 ? left + p * (span + 300) - 150 : right - p * (span + 300) + 150;
      const y = top + s.y * (Math.min(bottom, FLOOR_Y) - top) + Math.sin(t * 3 + s.offset * 20) * 4;
      const len = s.length * (0.5 + strength * 0.6);
      ctx.moveTo(x, y);
      ctx.lineTo(x - dir * len, y + Math.sin(t * 5 + s.offset * 9) * 2);
      heads.push(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = `rgba(48,63,111,${0.3 * strength})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < heads.length; i += 2) {
      ctx.moveTo(heads[i], heads[i + 1]);
      ctx.lineTo(heads[i] - dir * 18, heads[i + 1]);
    }
    ctx.stroke();
    ctx.lineCap = "butt";
  }
}

function fit(ctx: CanvasRenderingContext2D, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

function drawCap(ctx: CanvasRenderingContext2D, gilded: boolean) {
  const g = ctx.createLinearGradient(-JUG.capHalf, 0, JUG.capHalf, 0);
  if (gilded) {
    g.addColorStop(0, "#b98a00");
    g.addColorStop(0.35, "#ffe58a");
    g.addColorStop(1, "#c99a12");
  } else {
    g.addColorStop(0, "#1d5fb3");
    g.addColorStop(0.35, "#5aa0f0");
    g.addColorStop(1, "#1a4f9c");
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(-JUG.capHalf, JUG.capTop, JUG.capHalf * 2, JUG.capBottom - JUG.capTop + 1, 2.5);
  ctx.fill();
  ctx.strokeStyle = gilded ? "rgba(120,80,0,0.5)" : "rgba(10,40,90,0.45)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let x = -JUG.capHalf + 3; x < JUG.capHalf; x += 3) {
    ctx.moveTo(x, JUG.capTop + 2);
    ctx.lineTo(x, JUG.capBottom - 1);
  }
  ctx.stroke();
}
