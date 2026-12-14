import { palette } from "../../../palette";
import { formatRecord } from "../scores";

export const FONT = "Fredoka, Nunito, ui-rounded, sans-serif";

export function neon(c: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, blur: number, core = "rgba(255,255,255,0.85)") {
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

export interface Score {
  title: string;
  accent: string;
  unit: string | undefined;
  best: number | null;
  date: string | null;
}

export const BOARD_SIZE = [512, 384] as const;

export function paintBoard(c: CanvasRenderingContext2D, scores: Score[], k = 1) {
  const [W, H] = BOARD_SIZE;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.fillStyle = "#070a18";
  c.fillRect(0, 0, W, H);
  c.strokeStyle = "rgba(255,207,63,0.6)";
  c.lineWidth = 4;
  c.strokeRect(10, 10, W - 20, H - 20);
  c.textBaseline = "middle";
  c.textAlign = "center";
  c.font = `700 46px ${FONT}`;
  neon(c, "HIGH SCORES", W / 2, 58, palette.gold, 10);
  const top = 112;
  if (!scores.length) {
    c.font = `600 26px ${FONT}`;
    c.fillStyle = palette.starlight;
    c.fillText("no cabinets yet", W / 2, top + 30);
  }
  const columns = scores.length > 12 ? 2 : 1;
  const rows = Math.max(Math.ceil(scores.length / columns), 1);
  const step = Math.min(56, (H - top - 30) / rows);
  const pad = 30;
  const width = (W - pad * 2 - (columns - 1) * 24) / columns;
  scores.forEach((s, i) => {
    const x0 = pad + Math.floor(i / rows) * (width + 24);
    const x1 = x0 + width;
    const y = top + step * ((i % rows) + 0.5);
    const size = Math.min(32, step * 0.6);
    c.font = `700 ${size}px ${FONT}`;
    c.textAlign = "left";
    c.fillStyle = s.accent;
    c.fillText(s.title.toUpperCase(), x0 + 6, y, width * 0.62);
    c.textAlign = "right";
    if (s.best === null) {
      c.font = `600 ${size * 0.72}px ${FONT}`;
      c.fillStyle = "rgba(232,237,255,0.4)";
      c.fillText("NOT PLAYED", x1 - 6, y);
    } else {
      c.fillStyle = palette.starlight;
      c.fillText(formatRecord(s.best, s.unit), x1 - 6, y, width * 0.34);
      if (s.date && columns === 1) {
        c.font = `600 ${size * 0.5}px ${FONT}`;
        c.textAlign = "center";
        c.fillStyle = "rgba(232,237,255,0.45)";
        c.fillText(s.date, W * 0.46, y);
      }
    }
    c.fillStyle = "rgba(232,237,255,0.08)";
    c.fillRect(x0 + 6, y + step * 0.42, width - 12, 2);
  });
  c.setTransform(1, 0, 0, 1, 0, 0);
}
