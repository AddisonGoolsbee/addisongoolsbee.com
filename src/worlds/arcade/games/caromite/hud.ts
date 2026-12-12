import { palette } from "../../../../palette";
import { W } from "./arenas";
import { KINDS } from "./kinds";
import { facets, mix, ring, shadeRamp } from "./paint";
import { clamp, TAU } from "./rng";
import { FONT, spring } from "./render";
import type { World } from "./world";


const ICON = ring(6, 7, Math.PI / 6);
const HULL_ICON = [8, -3, 8, 3, 5, 6, -6, 6, -8, 4, -8, -4, -6, -6, 5, -6];

export interface Run {
  level: number;
  lives: number;
  score: number;
  mines: number;
}

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
}

export function drawHud(ctx: CanvasRenderingContext2D, world: World, run: Run, k: number) {
  const band = 40;
  ctx.fillStyle = mix(palette.abyss, palette.space, 0.4);
  ctx.globalAlpha = 0.92;
  ctx.fillRect(0, 0, W, band);
  ctx.globalAlpha = 1;
  ctx.textBaseline = "middle";
  const size = 17 * k;
  ctx.font = `700 ${size}px ${FONT}`;
  const label = String(run.level + 1);
  const lw = Math.max(size * 1.6, ctx.measureText(label).width + size);
  pill(ctx, 8, band / 2 - size * 0.72, lw, size * 1.44, palette.gold);
  ctx.fillStyle = palette.ink;
  ctx.textAlign = "center";
  ctx.fillText(label, 8 + lw / 2, band / 2 + 1);
  ctx.textAlign = "left";
  ctx.fillStyle = palette.starlight;
  ctx.font = `600 ${size * 0.9}px ${FONT}`;
  const name = world.arena.name;
  ctx.fillText(name, 16 + lw, band / 2 + 1);
  const nameEnd = 22 + lw + ctx.measureText(name).width;

  ctx.textAlign = "right";
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.fillStyle = palette.gold;
  const score = run.score.toLocaleString("en-US");
  ctx.fillText(score, W - 10, band / 2 + 1);
  let x = W - 22 - ctx.measureText(score).width;
  const iconK = clamp(k, 1, 1.5);
  const you = shadeRamp(KINDS.you.color, KINDS.you.trim);
  for (let i = 0; i < run.lives; i++) {
    ctx.save();
    ctx.translate(x - 9 * iconK, band / 2);
    ctx.scale(iconK, iconK);
    facets(ctx, HULL_ICON, -Math.PI / 2, you);
    ctx.restore();
    x -= 20 * iconK;
  }
  x -= 4;
  for (let i = 0; i < KINDS.you.mines; i++) {
    ctx.fillStyle = i < run.mines ? palette.gold : palette.dusk;
    ctx.beginPath();
    ctx.arc(x - 5 * iconK, band / 2, 4 * iconK, 0, TAU);
    ctx.fill();
    x -= 12 * iconK;
  }

  const foes = world.tanks.filter((t) => !t.player);
  const step = 18 * iconK;
  const mid = (nameEnd + x) / 2;
  let fx = mid - ((foes.length - 1) * step) / 2;
  for (const t of foes) {
    ctx.save();
    ctx.translate(fx, band / 2);
    ctx.scale(iconK, iconK);
    ctx.globalAlpha = t.alive ? 1 : 0.22;
    facets(ctx, ICON, 0, shadeRamp(t.kind.color, t.kind.trim));
    ctx.restore();
    fx += step;
  }
  ctx.globalAlpha = 1;
}

export function drawCard(ctx: CanvasRenderingContext2D, number: number, name: string, t: number, k: number) {
  const s = spring(t * 1.4);
  const fade = clamp((1.5 - t) / 0.3, 0, 1);
  if (fade <= 0) return;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(W / 2, 290);
  ctx.fillStyle = palette.space;
  ctx.globalAlpha = fade * 0.55;
  ctx.fillRect(-W / 2, -70 * k, W, 140 * k);
  ctx.globalAlpha = fade;
  ctx.scale(s, s);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${64 * k}px ${FONT}`;
  ctx.fillStyle = palette.ink;
  ctx.fillText(String(number), 3, -14 * k + 4);
  ctx.fillStyle = palette.gold;
  ctx.fillText(String(number), 0, -14 * k);
  ctx.font = `600 ${24 * k}px ${FONT}`;
  ctx.fillStyle = palette.starlight;
  ctx.fillText(name, 0, 38 * k);
  ctx.restore();
}

export function drawBanner(ctx: CanvasRenderingContext2D, text: string, color: string, t: number, k: number) {
  const s = spring(t * 1.6);
  ctx.save();
  ctx.translate(W / 2, 290);
  ctx.scale(s, s);
  ctx.rotate(-0.04);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${54 * k}px ${FONT}`;
  ctx.fillStyle = palette.ink;
  ctx.fillText(text, 3, 4);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

export function drawTitle(ctx: CanvasRenderingContext2D, t: number, best: number, k: number) {
  ctx.save();
  ctx.translate(W / 2, 250 + Math.sin(t * 1.6) * 6);
  const s = spring(t * 0.9);
  ctx.scale(s, s);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${96 * Math.min(k, 1.25)}px ${FONT}`;
  ctx.fillStyle = palette.ink;
  ctx.fillText("Caromite", 5, 7);
  ctx.fillStyle = palette.gold;
  ctx.fillText("Caromite", 0, 0);
  ctx.restore();
  if (best > 0) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${22 * k}px ${FONT}`;
    ctx.fillStyle = palette.seafoam;
    ctx.globalAlpha = clamp(t - 0.6, 0, 1);
    ctx.fillText(`Best ${best.toLocaleString("en-US")}`, W / 2, 340 + 10 * k);
    ctx.globalAlpha = 1;
  }
}
