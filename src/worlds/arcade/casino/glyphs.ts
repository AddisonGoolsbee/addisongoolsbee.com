import { palette } from "../../../palette";

export const GLYPHS = ["portal", "planet", "crystal", "rocket", "moon", "comet", "satellite", "saucer", "sun"] as const;
export type Glyph = (typeof GLYPHS)[number];

export const GLYPH_COLOR: Record<Glyph, string> = {
  portal: palette.portal,
  planet: palette.gold,
  crystal: palette.crystal,
  rocket: palette.berry,
  moon: palette.moon,
  comet: palette.lagoon,
  satellite: palette.seafoam,
  saucer: palette.go,
  sun: "#ff9f43",
};

export function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const t = k < 0 ? 0 : 255;
  const a = Math.abs(k);
  const mix = (c: number) => Math.round(c + (t - c) * Math.min(1, a));
  return `#${((1 << 24) | (mix(n >> 16) << 16) | (mix((n >> 8) & 255) << 8) | mix(n & 255)).toString(16).slice(1)}`;
}

type Ctx = CanvasRenderingContext2D;

const poly = (ctx: Ctx, pts: number[], fill: string) => {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
};

const ring = (n: number, r: number, rot = 0, sx = 1, sy = 1) =>
  Array.from({ length: n }, (_, i) => {
    const a = rot + (i / n) * Math.PI * 2;
    return [Math.cos(a) * r * sx, Math.sin(a) * r * sy];
  }).flat();

const faceted = (ctx: Ctx, n: number, r: number, c: string, rot = 0) => {
  const p = ring(n, r, rot);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const lit = Math.cos((i + 0.5) / n * Math.PI * 2 + rot + 2.3);
    poly(ctx, [0, 0, p[i * 2], p[i * 2 + 1], p[j * 2], p[j * 2 + 1]], shade(c, lit > 0 ? lit * 0.35 : lit * 0.3));
  }
};

const DRAW: Record<Glyph, (ctx: Ctx, c: string) => void> = {
  portal(ctx, c) {
    for (let k = 0; k < 4; k++) {
      ctx.save();
      ctx.rotate(k * 0.45);
      poly(ctx, ring(7, 1 - k * 0.22), shade(c, k % 2 ? -0.35 - k * 0.1 : 0.1 - k * 0.12));
      ctx.restore();
    }
    poly(ctx, ring(5, 0.16, 0.3), palette.abyss);
  },
  planet(ctx, c) {
    const band = (fill: string) => {
      ctx.beginPath();
      for (const [r, sy] of [[1.05, 0.3], [0.74, 0.17]]) {
        const p = ring(12, r, 0, 1, sy);
        ctx.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
        ctx.closePath();
      }
      ctx.fillStyle = fill;
      ctx.fill("evenodd");
    };
    ctx.rotate(-0.3);
    band(shade(c, -0.45));
    faceted(ctx, 8, 0.62, c, 0.2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-1.2, 0, 2.4, 1);
    ctx.clip();
    band(shade(c, 0.35));
    ctx.restore();
  },
  crystal(ctx, c) {
    poly(ctx, [0, -1, 0.62, -0.35, 0, 1], shade(c, 0.2));
    poly(ctx, [0, -1, -0.62, -0.35, 0, 1], shade(c, -0.15));
    poly(ctx, [-0.62, -0.35, 0.62, -0.35, 0, -1], shade(c, 0.5));
    poly(ctx, [0, -0.35, 0.62, -0.35, 0, 1], shade(c, -0.3));
  },
  rocket(ctx, c) {
    poly(ctx, [0, -1, 0.36, -0.4, 0.36, 0.55, -0.36, 0.55, -0.36, -0.4], shade(palette.cream, -0.05));
    poly(ctx, [0, -1, 0.36, -0.4, 0, -0.4], shade(c, 0.1));
    poly(ctx, [0, -1, -0.36, -0.4, 0, -0.4], shade(c, -0.2));
    poly(ctx, [0.36, 0.1, 0.72, 0.75, 0.36, 0.55], c);
    poly(ctx, [-0.36, 0.1, -0.72, 0.75, -0.36, 0.55], shade(c, -0.3));
    poly(ctx, [-0.22, 0.55, 0.22, 0.55, 0, 1], palette.gold);
    poly(ctx, ring(6, 0.17, 0, 1, 1).map((v, i) => (i % 2 ? v - 0.08 : v)), palette.crystal);
  },
  moon(ctx, c) {
    const arc = (rx: number, from: number, to: number) =>
      Array.from({ length: 7 }, (_, i) => {
        const a = from + ((to - from) * i) / 6;
        return [Math.cos(a) * rx - 0.3, Math.sin(a) * 0.95];
      }).flat();
    poly(ctx, [...arc(1.1, -Math.PI / 2, Math.PI / 2), ...arc(0.4, Math.PI / 2, -Math.PI / 2)], shade(c, -0.12));
    poly(ctx, [...arc(1.1, -Math.PI / 2, 0.2), ...arc(0.62, 0.2, -Math.PI / 2)], shade(c, 0.3));
  },
  comet(ctx, c) {
    poly(ctx, [0.15, -0.55, -1, 0.7, 0.55, -0.05], shade(c, -0.25));
    poly(ctx, [0.1, -0.35, -0.75, 1, 0.4, 0.1], shade(c, 0.25));
    ctx.save();
    ctx.translate(0.45, -0.45);
    faceted(ctx, 6, 0.42, palette.cream, 0.4);
    ctx.restore();
  },
  satellite(ctx, c) {
    poly(ctx, [-1, -0.3, -0.38, -0.3, -0.38, 0.3, -1, 0.3], shade(c, -0.2));
    poly(ctx, [1, -0.3, 0.38, -0.3, 0.38, 0.3, 1, 0.3], shade(c, 0.15));
    poly(ctx, [-0.7, -0.3, -0.66, -0.3, -0.66, 0.3, -0.7, 0.3], palette.abyss);
    poly(ctx, [0.7, -0.3, 0.66, -0.3, 0.66, 0.3, 0.7, 0.3], palette.abyss);
    faceted(ctx, 6, 0.4, palette["paper-dim"], Math.PI / 6);
    poly(ctx, [0, -0.38, 0.08, -0.85, -0.08, -0.85], palette.gold);
  },
  saucer(ctx, c) {
    poly(ctx, [-0.42, -0.1, -0.3, -0.5, 0, -0.62, 0.3, -0.5, 0.42, -0.1], shade(palette.crystal, 0.3));
    poly(ctx, [-1, 0.12, -0.5, -0.12, 0.5, -0.12, 1, 0.12, 0.5, 0.4, -0.5, 0.4], c);
    poly(ctx, [-1, 0.12, 1, 0.12, 0.5, 0.4, -0.5, 0.4], shade(c, -0.35));
    for (const x of [-0.55, 0, 0.55]) poly(ctx, ring(4, 0.09).map((v, i) => (i % 2 ? v + 0.14 : v + x)), palette.gold);
  },
  sun(ctx, c) {
    const rays = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      const r = i % 2 ? 0.62 : 1;
      return [Math.cos(a) * r, Math.sin(a) * r];
    }).flat();
    poly(ctx, rays, shade(c, -0.15));
    faceted(ctx, 9, 0.6, c, 0.3);
  },
};

export function drawGlyph(ctx: Ctx, g: Glyph, x: number, y: number, r: number, color = GLYPH_COLOR[g]) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  DRAW[g](ctx, color);
  ctx.restore();
}

export function mix(a: string, b: string, t: number) {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

export const PICTURES = ["saucer", "comet", "moon", "rocket", "planet", "crystal"] as const satisfies readonly Glyph[];
export type Picture = (typeof PICTURES)[number];
export const rankOf = (p: Picture) => PICTURES.indexOf(p);
