import * as THREE from "three";
import type { ArcadeMeta, ArcadeShowcase } from "../types";
import { FONT } from "./textures";

export type ScreenMode = "idle" | "focus" | "enter";

const W = 256;
const H = 192;

export const seedOf = (id: string) => [...id].reduce((h, ch) => (Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0), 2166136261);

type Pattern = (c: CanvasRenderingContext2D, t: number, accent: string, seed: number) => void;

const bounce: Pattern = (c, t, accent, seed) => {
  for (let i = 0; i < 5; i++) {
    const speed = 0.9 + ((seed >> i) & 7) * 0.12;
    for (let k = 4; k >= 0; k--) {
      const s = t - k * 0.05;
      const x = ((s * 60 * speed + i * 53) % (W + 40)) - 20;
      const y = H * 0.82 - Math.abs(Math.sin(s * 2.6 * speed + i)) * H * 0.55;
      c.globalAlpha = k ? 0.18 * (5 - k) : 1;
      c.fillStyle = i % 2 ? accent : "#ffffff";
      c.beginPath();
      c.arc(x, y, k ? 5 : 7, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.globalAlpha = 1;
};

const warp: Pattern = (c, t, accent, seed) => {
  c.lineCap = "round";
  for (let i = 0; i < 70; i++) {
    const a = ((i * 2654435761 + seed) % 6283) / 1000;
    const z = 1 - ((t * 0.35 + i / 70) % 1);
    const r0 = 6 / z;
    const r1 = 6 / Math.min(1, z + 0.06);
    c.strokeStyle = i % 4 ? "#ffffff" : accent;
    c.globalAlpha = Math.min(1, (1 - z) * 1.6);
    c.lineWidth = 2.5 - z * 1.5;
    c.beginPath();
    c.moveTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1);
    c.lineTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0);
    c.stroke();
  }
  c.globalAlpha = 1;
};

const tunnel: Pattern = (c, t, accent) => {
  for (let i = 0; i < 9; i++) {
    const u = ((i + t * 1.2) % 9) / 9;
    const size = Math.pow(u, 2.2) * W * 1.1;
    c.strokeStyle = i % 2 ? accent : "#ffffff";
    c.globalAlpha = u;
    c.lineWidth = 1 + u * 4;
    c.beginPath();
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI * 2 + t * 0.4 + u;
      const x = W / 2 + Math.cos(a) * size * 0.5;
      const y = H / 2 + Math.sin(a) * size * 0.42;
      if (k) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.stroke();
  }
  c.globalAlpha = 1;
};

const bars: Pattern = (c, t, accent, seed) => {
  const n = 14;
  const bw = W / n;
  for (let i = 0; i < n; i++) {
    const h = (0.25 + 0.75 * Math.abs(Math.sin(t * (2 + (seed % 3)) + i * 0.7) * Math.cos(t * 1.3 + i * 0.31))) * H * 0.7;
    const steps = Math.floor(h / 10);
    for (let k = 0; k < steps; k++) {
      c.fillStyle = k > 11 ? "#ffffff" : accent;
      c.globalAlpha = 0.45 + (k / 14) * 0.55;
      c.fillRect(i * bw + 3, H - 18 - k * 10, bw - 6, 7);
    }
  }
  c.globalAlpha = 1;
};

const orbit: Pattern = (c, t, accent) => {
  c.save();
  c.translate(W / 2, H / 2);
  c.rotate(t * 0.7);
  c.fillStyle = accent;
  c.strokeStyle = "#ffffff";
  c.lineWidth = 3;
  c.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    if (k) c.lineTo(Math.cos(a) * 34, Math.sin(a) * 34);
    else c.moveTo(34, 0);
  }
  c.closePath();
  c.globalAlpha = 0.7;
  c.fill();
  c.globalAlpha = 1;
  c.stroke();
  c.restore();
  for (let i = 0; i < 6; i++) {
    const a = t * (1.2 + i * 0.15) + i;
    c.fillStyle = i % 2 ? "#ffffff" : accent;
    c.beginPath();
    c.arc(W / 2 + Math.cos(a) * (60 + i * 8), H / 2 + Math.sin(a) * (40 + i * 6), 5, 0, Math.PI * 2);
    c.fill();
  }
};

const PATTERNS = [bounce, warp, tunnel, bars, orbit];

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

export function createAttract(meta: ArcadeMeta) {
  const canvas = document.createElement("canvas");
  canvas.width = W * RES;
  canvas.height = H * RES;
  const c = canvas.getContext("2d")!;
  const overlay = crt();
  const seed = seedOf(meta.id);
  const pattern = PATTERNS[seed % PATTERNS.length];
  const offset = (seed % 1000) / 100;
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
        else if (card) {
          center(meta.title.toUpperCase(), 40, H * 0.4, meta.accent);
          c.globalAlpha = 0.85;
          center(meta.tagline, 15, H * 0.6, "#e8edff");
          c.globalAlpha = 1;
        } else pattern(c, t, meta.accent, seed);
        c.font = `700 14px ${FONT}`;
        c.textAlign = "left";
        c.fillStyle = "#e8edff";
        c.fillText(`HI ${best ?? "---"}`, 12, 16);
        c.textAlign = "center";
        const blink = mode === "focus" ? Math.sin(time * 9) > -0.3 : Math.sin(time * 3) > 0;
        if (blink) center(mode === "focus" ? "PRESS START" : "FREE PLAY", 18, H - 18, mode === "focus" ? "#ffffff" : meta.accent);
      }
      if (time < glitchUntil && mode !== "enter") garbage(time);
      c.drawImage(overlay, 0, 0);
      texture.needsUpdate = true;
    },
  };
}
