import * as THREE from "three";
import { palette } from "../../../palette";

const W = 1600;
const H = 960;
const PAD = 96;
const FOOTER = 90;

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
  wrap(ctx, "When I'm not coding, you might find me hiking, juggling, foraging for mushrooms, or locked away in a dark room playing video games.", PAD, y + 26, W - PAD * 2, 64);

  ctx.fillStyle = palette.turquoise;
  ctx.fillRect(0, H - FOOTER, W, FOOTER);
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
