import { palette } from "../../../palette";
import { font, roundRect, springOut } from "./deck";
import { shade } from "./glyphs";

export type Mood = "idle" | "think" | "glad" | "sad" | "wow";

const SAYS: Record<Mood, string> = { idle: "", think: "Hmm…", glad: "Hehe!", sad: "Aww!", wow: "Whoa!" };
const BODY = "#9b7bff";

export function createDealer() {
  let mood: Mood = "idle";
  let since = -1e9;
  let gaze = 0;
  const poly = (ctx: CanvasRenderingContext2D, pts: number[], fill: string) => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  return {
    get mood() {
      return mood;
    },
    react(m: Mood, now: number) {
      mood = m;
      since = now;
    },
    look(x: number) {
      gaze = Math.max(-1, Math.min(1, x));
    },
    draw(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, calm: boolean, side = 1) {
      const age = now - since;
      if (mood !== "idle" && mood !== "think" && age > 1900) mood = "idle";
      const pop = calm ? 1 : springOut(age / 380);
      const hop = calm || mood !== "wow" ? 0 : Math.abs(Math.sin(age / 130)) * r * 0.25 * Math.max(0, 1 - age / 1400);
      const bob = calm ? 0 : Math.sin(now / 520) * r * 0.05;
      const squash = mood === "idle" ? 1 : 0.88 + 0.12 * pop;
      ctx.save();
      ctx.translate(x, y + bob - hop);
      ctx.scale(1 / Math.sqrt(squash), squash);
      ctx.scale(r, r);
      poly(ctx, [-0.32, 0.78, 0, 0.98, 0.32, 0.78, 0, 0.88], palette.berry);
      poly(ctx, [-0.34, 0.66, -0.05, 0.86, -0.34, 1.02], shade(palette.berry, 0.15));
      poly(ctx, [0.34, 0.66, 0.05, 0.86, 0.34, 1.02], shade(palette.berry, -0.15));
      const n = 9;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2 - Math.PI / 2;
        const a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
        const lit = Math.cos((a0 + a1) / 2 + 2.2);
        poly(ctx, [0, 0, Math.cos(a0) * 0.9, Math.sin(a0) * 0.86, Math.cos(a1) * 0.9, Math.sin(a1) * 0.86], shade(BODY, lit * 0.28));
      }
      ctx.fillStyle = shade(palette.gold, -0.2);
      ctx.beginPath();
      ctx.ellipse(0, -0.7, 0.95, 0.2, -0.12, 0, Math.PI * 2);
      ctx.fill();
      poly(ctx, [-0.42, -0.72, -0.34, -1.2, 0.34, -1.24, 0.42, -0.76], palette.night);
      poly(ctx, [-0.4, -0.86, 0.41, -0.9, 0.42, -0.76, -0.42, -0.72], palette.gold);
      ctx.fillStyle = "rgba(255,77,109,0.35)";
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * 0.5, 0.28, 0.13, 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const blink = !calm && now % 3600 < 120;
      for (const s of [-1, 1]) {
        const ex = s * 0.3;
        const ey = -0.08;
        ctx.strokeStyle = palette.ink;
        ctx.lineWidth = 0.09;
        ctx.lineCap = "round";
        if (blink || mood === "glad") {
          ctx.beginPath();
          ctx.arc(ex, ey + 0.05, 0.12, Math.PI * 1.1, Math.PI * 1.9);
          ctx.stroke();
          continue;
        }
        if (mood === "sad") {
          ctx.beginPath();
          ctx.moveTo(ex - 0.13, ey - (s > 0 ? 0.02 : 0.1));
          ctx.lineTo(ex + 0.13, ey - (s > 0 ? 0.1 : 0.02));
          ctx.stroke();
        }
        const big = mood === "wow" ? 1.25 : 1;
        ctx.fillStyle = palette.cream;
        ctx.beginPath();
        ctx.ellipse(ex, ey + 0.06, 0.13 * big, 0.17 * big, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = palette.ink;
        ctx.beginPath();
        ctx.arc(ex + gaze * 0.05, ey + 0.09 + (mood === "think" ? -0.05 : 0), 0.075 * big, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = palette.ink;
      ctx.fillStyle = shade(palette.berry, -0.3);
      ctx.lineWidth = 0.07;
      ctx.beginPath();
      if (mood === "glad") {
        ctx.moveTo(-0.2, 0.32);
        ctx.quadraticCurveTo(0, 0.6, 0.2, 0.32);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (mood === "sad") {
        ctx.moveTo(-0.15, 0.48);
        ctx.quadraticCurveTo(0, 0.34, 0.15, 0.48);
        ctx.stroke();
        ctx.fillStyle = palette.crystal;
        ctx.beginPath();
        ctx.moveTo(0.72, -0.3);
        ctx.quadraticCurveTo(0.84, -0.08, 0.72, -0.02);
        ctx.quadraticCurveTo(0.6, -0.08, 0.72, -0.3);
        ctx.fill();
      } else if (mood === "wow") {
        ctx.ellipse(0, 0.42, 0.1, 0.13, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (mood === "think") {
        ctx.moveTo(-0.12, 0.42);
        ctx.lineTo(0.14, 0.38);
        ctx.stroke();
      } else {
        ctx.moveTo(-0.14, 0.36);
        ctx.quadraticCurveTo(0, 0.48, 0.14, 0.36);
        ctx.stroke();
      }
      ctx.restore();
      const say = SAYS[mood];
      if (!say) return;
      ctx.save();
      ctx.font = font(r * 0.62);
      const tw = ctx.measureText(say).width + r * 0.6;
      ctx.translate(side ? x + side * r * 1.15 - (side < 0 ? tw : 0) : x - tw / 2, y - r * (side ? 0.9 : 2.05));
      ctx.scale(pop, pop);
      ctx.fillStyle = palette.cream;
      roundRect(ctx, 0, -r * 0.42, tw, r * 0.84, r * 0.42);
      ctx.fill();
      ctx.beginPath();
      if (side) {
        const tip = side > 0 ? 0 : tw;
        ctx.moveTo(tip + side * r * 0.12, r * 0.2);
        ctx.lineTo(tip - side * r * 0.2, r * 0.55);
        ctx.lineTo(tip + side * r * 0.45, r * 0.3);
      } else {
        ctx.moveTo(tw / 2 - r * 0.18, r * 0.38);
        ctx.lineTo(tw / 2, r * 0.66);
        ctx.lineTo(tw / 2 + r * 0.18, r * 0.38);
      }
      ctx.fill();
      ctx.fillStyle = palette.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(say, r * 0.3, r * 0.03);
      ctx.restore();
    },
  };
}

export type Dealer = ReturnType<typeof createDealer>;
