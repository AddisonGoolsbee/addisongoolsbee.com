import { palette } from "../../../../palette";

export type Ctx = CanvasRenderingContext2D;
export type Pt = readonly [number, number];
export const FONT = "Fredoka, Nunito, ui-rounded, sans-serif";

export function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}

export const lighten = (c: string, t: number) => mix(c, palette.cream, t);
export const darken = (c: string, t: number) => mix(c, palette.space, t);

export function poly(ctx: Ctx, pts: readonly Pt[], fill: string, line = 0) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (line > 0) {
    ctx.lineJoin = "round";
    ctx.lineWidth = line;
    ctx.strokeStyle = palette.ink;
    ctx.stroke();
  }
}

export function ring(sides: number, x: number, y: number, r: number, turn = 0): Pt[] {
  return Array.from({ length: sides }, (_, i) => {
    const a = turn + (i / sides) * Math.PI * 2;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r] as const;
  });
}

export function gem(ctx: Ctx, x: number, y: number, r: number, color: string, sides = 6, turn = 0, line = 0) {
  const pts = ring(sides, x, y, r, turn);
  for (let i = 0; i < sides; i++) {
    const shade = Math.cos(turn + ((i + 0.5) / sides) * Math.PI * 2 + 2.2);
    poly(ctx, [[x, y], pts[i], pts[(i + 1) % sides]], shade > 0 ? lighten(color, shade * 0.3) : darken(color, -shade * 0.3));
  }
  if (line > 0) {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.lineWidth = line;
    ctx.strokeStyle = palette.ink;
    ctx.stroke();
  }
}

export function text(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", weight = 600) {
  ctx.font = `${weight} ${Math.round(size)}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

export function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, line = 0) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (line > 0) {
    ctx.lineWidth = line;
    ctx.strokeStyle = palette.ink;
    ctx.stroke();
  }
}

export function keycap(ctx: Ctx, label: string, x: number, y: number, u: number, lit = false) {
  const w = Math.max(30, 14 + label.length * 11) * u;
  rounded(ctx, x - w / 2, y - 15 * u, w, 30 * u, 8 * u, lit ? palette.gold : palette.moonlit, 2.5 * u);
  text(ctx, label, x, y + 1 * u, 16 * u, palette.ink, "center", 600);
  return w;
}

export class Spring {
  v = 0;
  constructor(
    public x = 0,
    public target = 0,
    private k = 320,
    private d = 16,
  ) {}
  step(dt: number) {
    const steps = Math.ceil(dt / (1 / 240));
    const h = dt / Math.max(1, steps);
    for (let i = 0; i < steps; i++) {
      this.v += ((this.target - this.x) * this.k - this.v * this.d) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  kick(v: number) {
    this.v += v;
  }
}

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  r: number;
  life: number;
  max: number;
  color: string;
}

export class Shards {
  list: Shard[] = [];
  constructor(private gravity = 900) {}
  burst(x: number, y: number, n: number, colors: string[], speed: number, size: number, up = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      const max = 0.5 + Math.random() * 0.5;
      this.list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up, a: Math.random() * 6, va: (Math.random() - 0.5) * 18, r: size * (0.5 + Math.random() * 0.7), life: max, max, color: colors[i % colors.length] });
    }
  }
  step(dt: number) {
    for (const p of this.list) {
      p.vy += this.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.a += p.va * dt;
      p.life -= dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
  }
  draw(ctx: Ctx) {
    for (const p of this.list) {
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 2);
      const c = Math.cos(p.a) * p.r;
      const s = Math.sin(p.a) * p.r;
      poly(ctx, [[p.x + c, p.y + s], [p.x - s * 0.8, p.y + c * 0.8], [p.x - c * 0.7, p.y - s * 0.7]], p.color);
    }
    ctx.globalAlpha = 1;
  }
}

export class Shake {
  amp = 0;
  x = 0;
  y = 0;
  constructor(private calm: boolean) {}
  hit(a: number) {
    if (!this.calm) this.amp = Math.max(this.amp, a);
  }
  step(dt: number) {
    this.amp *= Math.exp(-dt * 16);
    if (this.amp < 0.2) this.amp = 0;
    this.x = (Math.random() - 0.5) * 2 * this.amp;
    this.y = (Math.random() - 0.5) * 2 * this.amp;
  }
}
