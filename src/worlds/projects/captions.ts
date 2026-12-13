import * as THREE from "three";
import { palette } from "../../palette";
import { dateLabel, type Repo } from "./data";

export const CELL = { w: 512, h: 64 };
const COLS = 2;
const PAD = 22;
const TITLE = [31, 28, 25, 22].map((px) => `600 ${px}px Fredoka, Nunito, sans-serif`);
const DATE = "800 19px Nunito, sans-serif";

export interface Cell {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

function fitted(g: CanvasRenderingContext2D, text: string, width: number) {
  for (const font of TITLE) {
    g.font = font;
    if (g.measureText(text).width <= width) return text;
  }
  let s = text;
  while (s.length > 1 && g.measureText(`${s}…`).width > width) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

export function createCaptions(repos: Repo[]) {
  const rows = Math.ceil(repos.length / COLS);
  const canvas = document.createElement("canvas");
  canvas.width = CELL.w * COLS;
  canvas.height = CELL.h * rows;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const cells: Cell[] = repos.map((_, i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    return {
      u0: (col * CELL.w + 1) / canvas.width,
      u1: ((col + 1) * CELL.w - 1) / canvas.width,
      v1: 1 - (row * CELL.h + 1) / canvas.height,
      v0: 1 - ((row + 1) * CELL.h - 1) / canvas.height,
    };
  });

  const draw = () => {
    const g = canvas.getContext("2d")!;
    g.fillStyle = palette.turquoise;
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.textBaseline = "middle";
    repos.forEach((repo, i) => {
      const x = (i % COLS) * CELL.w;
      const y = Math.floor(i / COLS) * CELL.h + CELL.h / 2 + 1;
      const date = dateLabel(repo).toUpperCase();
      g.font = DATE;
      g.fillStyle = palette.seafoam;
      g.textAlign = "right";
      const dateW = g.measureText(date).width;
      g.fillText(date, x + CELL.w - PAD, y);
      g.fillStyle = palette.moonlit;
      g.textAlign = "left";
      g.fillText(fitted(g, repo.name, CELL.w - PAD * 3 - dateW), x + PAD, y);
    });
    texture.needsUpdate = true;
  };

  const ready = Promise.all([TITLE[0], DATE].map((f) => document.fonts.load(f))).then(draw);
  return { texture, cells, ready };
}

export type Captions = ReturnType<typeof createCaptions>;
