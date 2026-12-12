import { FONT } from "./cabinet";

export type Ctx = CanvasRenderingContext2D;
export type Pt = readonly [number, number];

export function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}

export const lighten = (c: string, t: number) => mix(c, "#ffffff", t);
export const darken = (c: string, t: number) => mix(c, "#05070f", t);

export function poly(ctx: Ctx, pts: readonly Pt[], fill: string) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function gem(ctx: Ctx, x: number, y: number, r: number, color: string, sides = 6, turn = 0) {
  const pts: Pt[] = [];
  for (let i = 0; i < sides; i++) {
    const a = turn + (i / sides) * Math.PI * 2;
    pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  for (let i = 0; i < sides; i++) {
    const shade = Math.cos(turn + ((i + 0.5) / sides) * Math.PI * 2 + 2.2);
    poly(ctx, [[x, y], pts[i], pts[(i + 1) % sides]], shade > 0 ? lighten(color, shade * 0.35) : darken(color, -shade * 0.35));
  }
}

export function block(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, bevel = Math.min(w, h) * 0.18) {
  poly(ctx, [[x, y], [x + w, y], [x + w - bevel, y + bevel], [x + bevel, y + bevel]], lighten(color, 0.22));
  poly(ctx, [[x, y], [x + bevel, y + bevel], [x + bevel, y + h - bevel], [x, y + h]], lighten(color, 0.1));
  poly(ctx, [[x + w, y], [x + w, y + h], [x + w - bevel, y + h - bevel], [x + w - bevel, y + bevel]], darken(color, 0.22));
  poly(ctx, [[x, y + h], [x + bevel, y + h - bevel], [x + w - bevel, y + h - bevel], [x + w, y + h]], darken(color, 0.35));
  ctx.fillStyle = color;
  ctx.fillRect(x + bevel - 0.5, y + bevel - 0.5, w - 2 * bevel + 1, h - 2 * bevel + 1);
}

export function text(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", weight = 600) {
  ctx.font = `${weight} ${Math.round(size)}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

export function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

const STARS = Array.from({ length: 90 }, (_, i) => {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  const r = Math.sin(i * 78.233) * 12543.123;
  const q = Math.sin(i * 39.425) * 9137.77;
  return [s - Math.floor(s), r - Math.floor(r), q - Math.floor(q)] as const;
});

export function sky(ctx: Ctx, w: number, h: number, t: number, top = "#0a0e1f", bottom = "#121838", calm = false) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  for (const [sx, sy, sz] of STARS) {
    const tw = calm ? 0.7 : 0.55 + 0.45 * Math.sin(t * (1 + sz * 2) + sz * 40);
    ctx.globalAlpha = tw * (0.35 + sz * 0.65);
    ctx.fillStyle = sz > 0.85 ? "#ffcf3f" : "#e8edff";
    const r = (0.6 + sz * 1.4) * Math.max(0.6, w / 600);
    ctx.fillRect(sx * w, sy * h, r, r);
  }
  ctx.globalAlpha = 1;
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
      this.list.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - up,
        a: Math.random() * 6,
        va: (Math.random() - 0.5) * 18,
        r: size * (0.5 + Math.random() * 0.7),
        life: max,
        max,
        color: colors[i % colors.length],
      });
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
    this.amp *= Math.exp(-dt * 18);
    if (this.amp < 0.2) this.amp = 0;
    this.x = (Math.random() - 0.5) * 2 * this.amp;
    this.y = (Math.random() - 0.5) * 2 * this.amp;
  }
}

export function card(ctx: Ctx, w: number, h: number, u: number, pop: number, lines: [string, number, string][], cy = h / 2) {
  if (pop <= 0.01) return;
  const cw = Math.min(w * 0.78, 400 * u);
  const ch = lines.reduce((s, [, size]) => s + size * 1.35 * u, 0) + 36 * u;
  ctx.save();
  ctx.translate(w / 2, cy);
  ctx.scale(pop, pop);
  ctx.globalAlpha = Math.min(1, pop);
  rounded(ctx, -cw / 2, -ch / 2 + 6 * u, cw, ch, 22 * u, "rgba(5,7,15,0.45)");
  rounded(ctx, -cw / 2, -ch / 2, cw, ch, 22 * u, "#fff5dc");
  let y = -ch / 2 + 18 * u;
  for (const [s, size, color] of lines) {
    const lh = size * 1.35 * u;
    text(ctx, s, 0, y + lh / 2, size * u, color);
    y += lh;
  }
  ctx.restore();
}

export const pad = (ctx: Ctx, x: number, y: number, r: number, color: string, lit: number) => {
  ctx.globalAlpha = 0.28 + lit * 0.6;
  gem(ctx, x, y, r * (1 + lit * 0.08), color, 8, Math.PI / 8);
  ctx.globalAlpha = 1;
};
