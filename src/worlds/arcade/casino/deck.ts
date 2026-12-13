import { palette } from "../../../palette";
import { drawGlyph, GLYPH_COLOR, mix, rankOf, type Picture } from "./glyphs";

export const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const springOut = (t: number) => {
  const u = clamp01(t) - 1;
  return 1 + 2.4 * u * u * u + 1.4 * u * u;
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const font = (px: number, weight = 600) => `${weight} ${Math.round(px)}px Fredoka, Nunito, sans-serif`;

export interface CardLook {
  flip?: number;
  lift?: number;
  ring?: string;
  dim?: boolean;
}

export function drawCard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, card: Picture | null, look: CardLook = {}, face?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const h = w * 1.4;
  const p = look.flip ?? 1;
  const sx = Math.max(0.02, Math.abs(Math.cos(p * Math.PI)));
  const up = (card !== null || face !== undefined) && p >= 0.5;
  ctx.save();
  ctx.translate(x, y - (look.lift ?? 0));
  ctx.scale(sx, 1);
  ctx.fillStyle = palette.ink;
  roundRect(ctx, -w / 2 - w * 0.035, -h / 2 - w * 0.035, w * 1.07, h + w * 0.07, w * 0.13);
  ctx.fill();
  roundRect(ctx, -w / 2, -h / 2, w, h, w * 0.1);
  if (up && face) {
    ctx.fillStyle = palette.cream;
    ctx.fill();
    face(ctx, w, h);
  } else if (up) drawFace(ctx, w, h, card!);
  else drawBack(ctx, w, h);
  if (look.dim) {
    ctx.fillStyle = "rgba(5,7,15,0.5)";
    roundRect(ctx, -w / 2, -h / 2, w, h, w * 0.1);
    ctx.fill();
  }
  if (look.ring) {
    ctx.strokeStyle = look.ring;
    ctx.lineWidth = w * 0.06;
    roundRect(ctx, -w / 2 - w * 0.09, -h / 2 - w * 0.09, w * 1.18, h + w * 0.18, w * 0.16);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFace(ctx: CanvasRenderingContext2D, w: number, h: number, card: Picture) {
  const c = GLYPH_COLOR[card];
  ctx.fillStyle = palette.cream;
  ctx.fill();
  ctx.fillStyle = mix(palette.cream, c, 0.3);
  roundRect(ctx, -w * 0.4, -h * 0.42, w * 0.8, h * 0.68, w * 0.08);
  ctx.fill();
  drawGlyph(ctx, card, 0, -h * 0.08, w * 0.3);
  const n = rankOf(card) + 1;
  ctx.fillStyle = mix(palette.ink, c, 0.25);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w * 0.12;
    ctx.beginPath();
    ctx.moveTo(x, h * 0.335);
    ctx.lineTo(x + w * 0.045, h * 0.37);
    ctx.lineTo(x, h * 0.405);
    ctx.lineTo(x - w * 0.045, h * 0.37);
    ctx.fill();
  }
}

function drawBack(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = palette.night;
  ctx.fill();
  ctx.lineWidth = w * 0.05;
  ctx.strokeStyle = palette.gold;
  roundRect(ctx, -w / 2 + w * 0.08, -h / 2 + w * 0.08, w * 0.84, h - w * 0.16, w * 0.06);
  ctx.stroke();
  ctx.save();
  ctx.clip();
  for (let i = -3; i <= 3; i++)
    for (let j = -4; j <= 4; j++) {
      if ((i + j) % 2) continue;
      ctx.fillStyle = (i * 3 + j) % 4 ? palette.dusk : palette["plum-deep"];
      const cx = i * w * 0.16;
      const cy = j * w * 0.16;
      ctx.beginPath();
      ctx.moveTo(cx, cy - w * 0.08);
      ctx.lineTo(cx + w * 0.08, cy);
      ctx.lineTo(cx, cy + w * 0.08);
      ctx.lineTo(cx - w * 0.08, cy);
      ctx.fill();
    }
  ctx.restore();
  drawGlyph(ctx, "crystal", 0, 0, w * 0.17, palette.gold);
}

export interface Sprite {
  x: number;
  y: number;
  vx: number;
  vy: number;
  at: number;
  flipAt: number;
  live: boolean;
}

export const sprite = (at: number, flipAt = at): Sprite => ({ x: 0, y: 0, vx: 0, vy: 0, at, flipAt, live: false });

export function steer(s: Sprite, tx: number, ty: number, fx: number, fy: number, now: number, dt: number, calm: boolean) {
  if (now < s.at) return false;
  if (!s.live) {
    s.live = true;
    s.x = calm ? tx : fx;
    s.y = calm ? ty : fy;
  }
  if (calm) {
    s.x = tx;
    s.y = ty;
    return true;
  }
  for (let left = dt / 1000; left > 0; left -= 0.016) {
    const step = Math.min(0.016, left);
    s.vx += (260 * (tx - s.x) - 21 * s.vx) * step;
    s.vy += (260 * (ty - s.y) - 21 * s.vy) * step;
    s.x += s.vx * step;
    s.y += s.vy * step;
  }
  return true;
}

export const flipOf = (s: Sprite, now: number, calm: boolean) => (s.flipAt < 0 || now < s.flipAt ? 0 : calm ? 1 : clamp01((now - s.flipAt) / 280));

export function pill(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, bg: string = palette.cream, fg: string = palette.ink) {
  ctx.font = font(size);
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = bg;
  roundRect(ctx, x - tw / 2 - size * 0.5, y - size * 0.68, tw + size, size * 1.36, size * 0.68);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y + size * 0.04);
}

export function drawStack(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, n = 4) {
  for (let i = n - 1; i >= 0; i--) drawCard(ctx, x + i * w * 0.03, y + i * w * 0.04, w, null);
}

export function drawSlot(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  ctx.strokeStyle = "rgba(232,237,255,0.14)";
  ctx.lineWidth = Math.max(1, w * 0.025);
  ctx.setLineDash([w * 0.08, w * 0.06]);
  roundRect(ctx, x - w / 2, y - w * 0.7, w, w * 1.4, w * 0.1);
  ctx.stroke();
  ctx.setLineDash([]);
}
