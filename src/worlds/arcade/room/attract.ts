import * as THREE from "three";
import type { ArcadeMeta, ArcadeShowcase } from "../types";
import { FONT } from "./textures";

export type ScreenMode = "idle" | "focus" | "enter";

const W = 256;
const H = 192;

export const seedOf = (id: string) => [...id].reduce((h, ch) => (Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0), 2166136261);

const FRAME_MS = 400;

export const attractUrl = (id: string) => `/arcade-attract/${id}.webp`;

function crt() {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "rgba(0,0,0,0.22)";
  for (let y = 0; y < H; y += 3) c.fillRect(0, y, W, 1);
  const v = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.7);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.75)");
  c.fillStyle = v;
  c.fillRect(0, 0, W, H);
  return canvas;
}

const RES = 1.25;

export function createAttract(meta: ArcadeMeta, hasStrip: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = W * RES;
  canvas.height = H * RES;
  const c = canvas.getContext("2d")!;
  const overlay = crt();
  const seed = seedOf(meta.id);
  const offset = (seed % 1000) / 100;
  let strip: HTMLImageElement | null = null;
  if (hasStrip) {
    const img = new Image();
    img.onload = () => (strip = img);
    img.src = attractUrl(meta.id);
  }
  const texture = new THREE.CanvasTexture(canvas);
  let show: { title: string; image: HTMLImageElement | null } | null = null;
  let glitchUntil = -1;

  const garbage = (time: number) => {
    const cell = 12;
    const glyphs = "#%&@$*?!0123456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    c.font = `700 ${cell}px ${FONT}`;
    for (let y = 0; y < H; y += cell)
      for (let x = Math.floor(W / 2 / cell) * cell; x < W; x += cell) {
        const k = Math.sin(x * 12.9898 + y * 78.233 + Math.floor(time * 2) * 0.37) * 43758.5453;
        const r = k - Math.floor(k);
        c.fillStyle = ["#04060d", meta.accent, "#ffcf3f", "#e8edff", "#ff4d6d", "#2dd4bf"][Math.floor(r * 6)];
        if (r < 0.45) c.fillRect(x, y, cell, cell);
        else c.fillText(glyphs[Math.floor(r * 997) % glyphs.length], x + cell / 2, y + cell / 2);
      }
  };

  const drawShowcase = (s: { title: string; image: HTMLImageElement | null }) => {
    const top = 26;
    const bottom = H - 50;
    if (s.image) {
      const k = Math.min((W - 24) / s.image.naturalWidth, (bottom - top) / s.image.naturalHeight);
      const w = s.image.naturalWidth * k;
      const h = s.image.naturalHeight * k;
      c.drawImage(s.image, (W - w) / 2, top + (bottom - top - h) / 2, w, h);
    }
    center(s.title, s.image ? 17 : 26, s.image ? H - 36 : H * 0.45, meta.accent);
  };
  texture.colorSpace = THREE.SRGBColorSpace;

  const center = (text: string, size: number, y: number, color: string) => {
    c.font = `700 ${size}px ${FONT}`;
    const w = c.measureText(text).width;
    if (w > W - 24) c.font = `700 ${Math.floor((size * (W - 24)) / w)}px ${FONT}`;
    c.fillStyle = color;
    c.fillText(text, W / 2, y);
  };

  return {
    texture,
    setShowcase(s: ArcadeShowcase | undefined) {
      if (!s) {
        show = null;
        return;
      }
      const next: { title: string; image: HTMLImageElement | null } = { title: s.title, image: null };
      show = next;
      if (!s.image) return;
      const img = new Image();
      img.onload = () => {
        if (show === next) next.image = img;
      };
      img.src = s.image;
    },
    glitch(until: number) {
      glitchUntil = until;
    },
    glitching: (time: number) => time < glitchUntil,
    draw(time: number, mode: ScreenMode, best: number | null, enter: number) {
      const t = time + offset;
      c.setTransform(RES, 0, 0, RES, 0, 0);
      c.globalAlpha = 1;
      c.fillStyle = "#04060d";
      c.fillRect(0, 0, W, H);
      c.textAlign = "center";
      c.textBaseline = "middle";
      if (mode === "enter") {
        c.fillStyle = meta.accent;
        c.globalAlpha = 0.25 + enter * 0.75;
        c.fillRect(0, 0, W, H);
        c.globalAlpha = 1;
        center(meta.title.toUpperCase(), 44, H * 0.42, "#ffffff");
        center("GET READY", 22, H * 0.66, enter > 0.5 ? "#04060d" : meta.accent);
      } else {
        const card = t % 9 > 6.2;
        if (show && mode === "focus") drawShowcase(show);
        else if (card) center(meta.title.toUpperCase(), 40, H * 0.5, meta.accent);
        else if (strip) {
          const fw = (strip.naturalHeight * 4) / 3;
          const n = Math.max(1, Math.round(strip.naturalWidth / fw));
          c.drawImage(strip, (Math.floor((t * 1000) / FRAME_MS) % n) * fw, 0, fw, strip.naturalHeight, 0, 0, W, H);
        } else center(meta.title.toUpperCase(), 40, H * 0.5, meta.accent);
        c.font = `700 14px ${FONT}`;
        c.textAlign = "left";
        c.fillStyle = "#e8edff";
        c.fillText(`HI ${best ?? "---"}`, 12, 16);
        c.textAlign = "center";
      }
      if (time < glitchUntil && mode !== "enter") garbage(time);
      c.drawImage(overlay, 0, 0);
      texture.needsUpdate = true;
    },
  };
}
