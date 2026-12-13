import * as THREE from "three";
import { palette } from "../../../palette";
import { formatRecord } from "../scores";

export const FONT = "Fredoka, Nunito, ui-rounded, sans-serif";

export function canvasTexture(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export const glowTexture = () =>
  canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.35)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });

export const dotTexture = () =>
  canvasTexture(32, 32, (c) => {
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.45, "rgba(255,255,255,0.9)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 32);
  });

function neon(c: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, blur: number, core = "rgba(255,255,255,0.85)") {
  c.shadowColor = color;
  for (const b of [blur * 2, blur]) {
    c.shadowBlur = b;
    c.fillStyle = color;
    c.fillText(text, x, y);
  }
  c.shadowBlur = blur * 0.3;
  c.fillStyle = core;
  c.fillText(text, x, y);
  c.shadowBlur = 0;
}

function fit(c: CanvasRenderingContext2D, text: string, weight: number, size: number, width: number) {
  c.font = `${weight} ${size}px ${FONT}`;
  const w = c.measureText(text).width;
  const fitted = w > width ? Math.floor((size * width) / w) : size;
  c.font = `${weight} ${fitted}px ${FONT}`;
  return fitted;
}

function lines(c: CanvasRenderingContext2D, text: string) {
  if (fit(c, text, 700, 96, 440) >= 64 || !text.includes(" ")) return [text];
  const words = text.split(" ");
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  return splits.reduce((a, b) => (Math.max(a[0].length, a[1].length) <= Math.max(b[0].length, b[1].length) ? a : b));
}

export const marqueeTexture = (title: string, accent: string) =>
  canvasTexture(512, 192, (c) => {
    const bg = c.createLinearGradient(0, 0, 0, 192);
    bg.addColorStop(0, "#0d1126");
    bg.addColorStop(1, "#05070f");
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 192);
    const wash = c.createRadialGradient(256, 80, 10, 256, 80, 300);
    wash.addColorStop(0, `${accent}55`);
    wash.addColorStop(1, `${accent}00`);
    c.fillStyle = wash;
    c.fillRect(0, 0, 512, 192);
    c.strokeStyle = accent;
    c.lineWidth = 5;
    c.shadowColor = accent;
    c.shadowBlur = 14;
    c.strokeRect(12, 12, 488, 168);
    c.shadowBlur = 0;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const rows = lines(c, title.toUpperCase());
    if (rows.length === 1) return neon(c, rows[0], 256, 98, accent, 18);
    const size = Math.min(...rows.map((r) => fit(c, r, 700, 72, 440)));
    c.font = `700 ${size}px ${FONT}`;
    rows.forEach((r, i) => neon(c, r, 256, 98 + (i - 0.5) * size * 0.98, accent, 14));
  });

export const signTexture = (text: string, color: string, core: string, width: number, height: number) =>
  canvasTexture(width, height, (c) => {
    c.textAlign = "center";
    c.textBaseline = "middle";
    fit(c, text, 700, height * 0.72, width * 0.86);
    neon(c, text, width / 2, height * 0.54, color, height * 0.09, core);
  });

export const floorTexture = () =>
  canvasTexture(1024, 1024, (c) => {
    const g = c.createRadialGradient(512, 512, 0, 512, 512, 512);
    g.addColorStop(0, "rgba(10,14,31,0.5)");
    g.addColorStop(0.75, "rgba(10,14,31,0.72)");
    g.addColorStop(0.97, "rgba(8,11,26,0.96)");
    g.addColorStop(1, "rgba(8,11,26,1)");
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 1024);
    c.strokeStyle = "rgba(45,212,191,0.16)";
    c.lineWidth = 2;
    for (let r = 80; r < 500; r += 80) {
      c.beginPath();
      c.arc(512, 512, r, 0, Math.PI * 2);
      c.stroke();
    }
    c.strokeStyle = "rgba(45,212,191,0.08)";
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      c.beginPath();
      c.moveTo(512 + Math.cos(a) * 80, 512 + Math.sin(a) * 80);
      c.lineTo(512 + Math.cos(a) * 500, 512 + Math.sin(a) * 500);
      c.stroke();
    }
    c.strokeStyle = "rgba(255,207,63,0.35)";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(512, 512, 46, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "rgba(255,207,63,0.28)";
    c.font = `700 40px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("AG", 512, 514);
  });

export interface Score {
  title: string;
  accent: string;
  unit: string | undefined;
  best: number | null;
  date: string | null;
}

export function paintBoard(c: CanvasRenderingContext2D, scores: Score[]) {
  const { width: W, height: H } = c.canvas;
  c.fillStyle = "#070a18";
  c.fillRect(0, 0, W, H);
  c.strokeStyle = "rgba(255,207,63,0.6)";
  c.lineWidth = 4;
  c.strokeRect(10, 10, W - 20, H - 20);
  c.textBaseline = "middle";
  c.textAlign = "center";
  c.font = `700 46px ${FONT}`;
  neon(c, "HIGH SCORES", W / 2, 58, palette.gold, 10);
  const rows = Math.max(scores.length, 1);
  const top = 112;
  const step = Math.min(56, (H - top - 30) / rows);
  if (!scores.length) {
    c.font = `600 26px ${FONT}`;
    c.fillStyle = palette.starlight;
    c.fillText("no cabinets yet", W / 2, top + 30);
  }
  scores.forEach((s, i) => {
    const y = top + step * (i + 0.5);
    const size = Math.min(32, step * 0.6);
    c.font = `700 ${size}px ${FONT}`;
    c.textAlign = "left";
    c.fillStyle = s.accent;
    c.fillText(s.title.toUpperCase(), 36, y);
    c.textAlign = "right";
    if (s.best === null) {
      c.font = `600 ${size * 0.72}px ${FONT}`;
      c.fillStyle = "rgba(232,237,255,0.4)";
      c.fillText("NOT PLAYED", W - 36, y);
    } else {
      c.fillStyle = palette.starlight;
      c.fillText(formatRecord(s.best, s.unit), W - 36, y);
      if (s.date) {
        c.font = `600 ${size * 0.5}px ${FONT}`;
        c.textAlign = "center";
        c.fillStyle = "rgba(232,237,255,0.45)";
        c.fillText(s.date, W * 0.46, y);
      }
    }
    c.fillStyle = "rgba(232,237,255,0.08)";
    c.fillRect(36, y + step * 0.42, W - 72, 2);
  });
}

export const LOCK_LINES = ["LOCKED", "find a secret to open it"] as const;

export const lockTagTexture = () =>
  canvasTexture(384, 224, (c) => {
    c.fillStyle = palette.moonlit;
    c.beginPath();
    c.moveTo(48, 8);
    c.lineTo(376, 8);
    c.lineTo(376, 216);
    c.lineTo(48, 216);
    c.lineTo(8, 112);
    c.closePath();
    c.fill();
    c.lineWidth = 8;
    c.strokeStyle = palette.ink;
    c.lineJoin = "round";
    c.stroke();
    c.fillStyle = palette.ink;
    c.beginPath();
    c.arc(52, 112, 13, 0, Math.PI * 2);
    c.fill();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = palette.ink;
    fit(c, LOCK_LINES[0], 700, 78, 270);
    c.fillText(LOCK_LINES[0], 214, 84);
    c.fillStyle = palette.muted;
    fit(c, LOCK_LINES[1], 600, 34, 290);
    c.fillText(LOCK_LINES[1], 214, 162);
  });
