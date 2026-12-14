import { CanvasTexture, SRGBColorSpace } from "three";
import { palette, type PaletteName } from "../../../palette";

export const ink = (name: PaletteName) => palette[name];

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, fonts = true) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const paint = () => {
    g.clearRect(0, 0, w, h);
    draw(g);
    texture.needsUpdate = true;
  };
  if (fonts) void Promise.all([document.fonts.load("600 40px Fredoka"), document.fonts.load("700 40px Nunito")]).then(paint);
  else paint();
  return { texture, canvas, repaint: paint };
}

export function hand(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, tilt = 0, weight = 600) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.font = `${weight} ${size}px Fredoka`;
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 0, 0);
  g.restore();
}
