import * as THREE from "three";
import { palette } from "../../../palette";

const W = 1600;
const H = 1100;
const PAD = 96;
const FOOTER = 170;

export const CARD_ASPECT = H / W;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, lineHeight: number) {
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      line = word;
    } else line = next;
  }
  ctx.fillText(line, x, y);
  return y + lineHeight;
}

function icons(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.strokeStyle = ctx.fillStyle = palette.moonlit;
  ctx.lineWidth = 7;
  ctx.lineJoin = ctx.lineCap = "round";
  const gap = 150;
  const xs = [-1.5, -0.5, 0.5, 1.5].map((k) => cx + k * gap);
  roundRect(ctx, xs[0] - 30, cy - 30, 60, 60, 10);
  ctx.fill();
  ctx.fillStyle = palette.turquoise;
  ctx.font = `800 40px Nunito`;
  ctx.textAlign = "center";
  ctx.fillText("in", xs[0], cy + 14);
  ctx.fillStyle = palette.moonlit;
  ctx.beginPath();
  ctx.arc(xs[1], cy, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.turquoise;
  ctx.beginPath();
  ctx.arc(xs[1], cy + 4, 15, 0, Math.PI * 2);
  ctx.moveTo(xs[1] - 15, cy - 2);
  ctx.lineTo(xs[1] - 14, cy - 22);
  ctx.lineTo(xs[1] - 4, cy - 12);
  ctx.moveTo(xs[1] + 15, cy - 2);
  ctx.lineTo(xs[1] + 14, cy - 22);
  ctx.lineTo(xs[1] + 4, cy - 12);
  ctx.fill();
  roundRect(ctx, xs[2] - 34, cy - 24, 68, 48, 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(xs[2] - 30, cy - 18);
  ctx.lineTo(xs[2], cy + 4);
  ctx.lineTo(xs[2] + 30, cy - 18);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(xs[3] - 24, cy - 34);
  ctx.lineTo(xs[3] + 10, cy - 34);
  ctx.lineTo(xs[3] + 24, cy - 20);
  ctx.lineTo(xs[3] + 24, cy + 34);
  ctx.lineTo(xs[3] - 24, cy + 34);
  ctx.closePath();
  ctx.stroke();
  for (const dy of [-6, 8, 22]) {
    ctx.beginPath();
    ctx.moveTo(xs[3] - 12, cy + dy);
    ctx.lineTo(xs[3] + 12, cy + dy);
    ctx.stroke();
  }
}

export function drawCard(canvas: HTMLCanvasElement) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  roundRect(ctx, 0, 0, W, H, 64);
  ctx.clip();
  const paper = ctx.createLinearGradient(0, 0, 0, H);
  paper.addColorStop(0, palette["moonlit-hi"]);
  paper.addColorStop(0.55, palette.moonlit);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.font = `500 104px Fredoka`;
  ctx.fillStyle = palette.ink;
  const lead = "My name is ";
  ctx.fillText(lead, PAD, PAD + 104);
  ctx.font = `600 104px Fredoka`;
  ctx.fillStyle = palette.turquoise;
  ctx.fillText("Addison Goolsbee", PAD + ctx.measureText(lead).width * 1.02, PAD + 104);

  ctx.fillStyle = "rgba(26,33,56,0.1)";
  roundRect(ctx, PAD, PAD + 150, W - PAD * 2, 4, 2);
  ctx.fill();

  ctx.fillStyle = palette.ink;
  ctx.font = `500 44px Nunito`;
  let y = PAD + 240;
  y = wrap(
    ctx,
    "Hey there! I'm an Amazon software engineer living in Seattle with a love for building stuff. I've made web apps, video games, physical gadgets, five gallon water jug 'art installations', and more.",
    PAD,
    y,
    W - PAD * 2,
    64,
  );
  y = wrap(ctx, "When I'm not coding, you might find me hiking, juggling, foraging for mushrooms, or locked away in a dark room playing video games.", PAD, y + 26, W - PAD * 2, 64);

  const bw = 330;
  const bh = 100;
  const by = H - FOOTER - bh - 70;
  const gold = ctx.createLinearGradient(0, by, 0, by + bh);
  gold.addColorStop(0, "#ffe07a");
  gold.addColorStop(0.6, palette.gold);
  gold.addColorStop(1, "#f7c22a");
  ctx.fillStyle = gold;
  roundRect(ctx, W / 2 - bw / 2, by, bw, bh, bh / 2);
  ctx.fill();
  ctx.fillStyle = palette.ink;
  ctx.font = `600 50px Fredoka`;
  ctx.textAlign = "center";
  ctx.fillText("High five", W / 2, by + 66);

  ctx.fillStyle = palette.turquoise;
  ctx.fillRect(0, H - FOOTER, W, FOOTER);
  icons(ctx, W / 2, H - FOOTER / 2);
  ctx.restore();
}

export const cardFonts = () => Promise.all([document.fonts.load("600 104px Fredoka"), document.fonts.load("500 44px Nunito")]);

export function cardTexture() {
  const canvas = document.createElement("canvas");
  drawCard(canvas);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const redraw = () => {
    drawCard(canvas);
    texture.needsUpdate = true;
  };
  return { texture, redraw };
}
