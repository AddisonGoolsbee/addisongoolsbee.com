import * as THREE from "three";
import { languageColor } from "./colors";
import { cover, pictureUrl, yearsActive, type Repo } from "./data";

export type Size = "thumb" | "large";

export interface Resident {
  texture: THREE.Texture;
  aspect: number;
  size: Size | "card";
}

const CARD_W = 512;
const CARD_H = 320;

function wrapLines(g: CanvasRenderingContext2D, text: string, width: number, max: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width <= width) line = next;
    else {
      lines.push(line);
      line = word;
      if (lines.length === max) break;
    }
  }
  if (lines.length < max && line) lines.push(line);
  if (lines.length === max && lines.join(" ").length < text.length) lines[max - 1] = `${lines[max - 1].replace(/\s*\S*$/, "")}…`;
  return lines;
}

function seeded(name: string) {
  let h = 2166136261;
  for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export function drawCard(repo: Repo) {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const g = canvas.getContext("2d")!;
  const tint = languageColor(repo.language);
  const rand = seeded(repo.name);
  g.fillStyle = "#121838";
  g.fillRect(0, 0, CARD_W, CARD_H);
  const shades = ["#18204a", "#1c2656", "#222d63", "#121838"];
  const cols = 6;
  const rows = 4;
  const pts: [number, number][][] = [];
  for (let r = 0; r <= rows; r++) {
    pts.push([]);
    for (let c = 0; c <= cols; c++) {
      const edge = r === 0 || r === rows || c === 0 || c === cols;
      pts[r].push([(c / cols) * CARD_W + (edge ? 0 : (rand() - 0.5) * 50), (r / rows) * CARD_H + (edge ? 0 : (rand() - 0.5) * 40)]);
    }
  }
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const [a, b, d, e] = [pts[r][c], pts[r][c + 1], pts[r + 1][c], pts[r + 1][c + 1]];
      for (const tri of [
        [a, b, e],
        [a, e, d],
      ]) {
        g.fillStyle = shades[Math.floor(rand() * shades.length)];
        g.beginPath();
        g.moveTo(...tri[0]);
        g.lineTo(...tri[1]);
        g.lineTo(...tri[2]);
        g.closePath();
        g.fill();
      }
    }
  g.fillStyle = tint;
  g.beginPath();
  const cx = CARD_W - 70;
  const cy = 70;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rand();
    const rr = 34 + rand() * 12;
    g[i ? "lineTo" : "moveTo"](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = "#05070f";
  g.stroke();
  g.fillStyle = "#e8edff";
  g.font = "600 52px Fredoka, Nunito, sans-serif";
  const title = wrapLines(g, repo.name, CARD_W - 150, 2);
  title.forEach((t, i) => g.fillText(t, 36, 92 + i * 54));
  const top = 92 + title.length * 54;
  g.font = "600 21px Nunito, sans-serif";
  g.fillStyle = "rgba(232,237,255,.72)";
  wrapLines(g, repo.description || `${repo.commits.length} ${repo.commits.length === 1 ? "commit" : "commits"}`, CARD_W - 72, 3).forEach((t, i) => g.fillText(t, 36, top + 6 + i * 28));
  g.font = "700 19px Nunito, sans-serif";
  g.fillStyle = tint;
  g.fillText([repo.language, yearsActive(repo)].filter(Boolean).join("  ·  "), 36, CARD_H - 30);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createPictures(repos: Repo[], onReady: (index: number, resident: Resident | null) => void) {
  const loader = new THREE.TextureLoader();
  const resident = new Map<number, Resident>();
  const loading = new Set<string>();
  let fontsReady = false;
  let alive = true;
  void Promise.all(["600 52px Fredoka", "600 21px Nunito", "700 19px Nunito"].map((f) => document.fonts.load(f))).then(() => {
    fontsReady = true;
  });

  const free = (index: number) => {
    const r = resident.get(index);
    if (!r) return;
    r.texture.dispose();
    resident.delete(index);
    onReady(index, null);
  };

  return {
    resident,
    get busy() {
      return loading.size;
    },
    want(index: number, size: Size) {
      if (!alive) return;
      const repo = repos[index];
      const pic = cover(repo);
      const have = resident.get(index);
      if (!pic) {
        if (have || !fontsReady) return;
        const r: Resident = { texture: drawCard(repo), aspect: CARD_W / CARD_H, size: "card" };
        resident.set(index, r);
        onReady(index, r);
        return;
      }
      if (have && (have.size === size || have.size === "large")) return;
      const key = `${index}:${size}`;
      if (loading.has(key) || loading.size >= 4) return;
      loading.add(key);
      loader.load(
        pictureUrl(pic, size),
        (texture) => {
          loading.delete(key);
          if (!alive) {
            texture.dispose();
            return;
          }
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = 4;
          resident.get(index)?.texture.dispose();
          const r: Resident = { texture, aspect: pic.w / pic.h, size };
          resident.set(index, r);
          onReady(index, r);
        },
        undefined,
        () => loading.delete(key),
      );
    },
    trim(keep: number, distance: (index: number) => number) {
      if (resident.size <= keep) return;
      [...resident.keys()]
        .sort((a, b) => distance(b) - distance(a))
        .slice(0, resident.size - keep)
        .forEach(free);
    },
    dispose() {
      alive = false;
      for (const r of resident.values()) r.texture.dispose();
      resident.clear();
    },
  };
}

export type Pictures = ReturnType<typeof createPictures>;
