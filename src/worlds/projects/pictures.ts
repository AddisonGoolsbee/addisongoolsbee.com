import * as THREE from "three";
import { palette } from "../../palette";
import { languageColor } from "./colors";
import { cover, pictureUrl, type Repo } from "./data";

export type Size = "tile" | "tile2x";

const CARD_W = 512;
const CARD_H = 320;
const BAND = 0.2;
const LOADS = 4;
const HURRIED_LOADS = 16;
const LARGE_KEEP = 8;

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
  const rand = seeded(repo.name);
  g.fillStyle = palette.moonlit;
  g.fillRect(0, 0, CARD_W, CARD_H);
  const cx = 50;
  const cy = 52;
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + rand() * 0.5;
    const r = 18 + rand() * 5;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const;
  });
  const tint = new THREE.Color(languageColor(repo.language));
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const shade = tint.clone().multiplyScalar(0.72 + 0.28 * ((Math.sin((i / 6) * Math.PI * 2 + 2.4) + 1) / 2));
    g.fillStyle = `#${shade.getHexString()}`;
    g.strokeStyle = g.fillStyle;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(...p);
    g.lineTo(...q);
    g.closePath();
    g.fill();
    g.stroke();
  });
  g.beginPath();
  pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](...p));
  g.closePath();
  g.lineWidth = 4;
  g.lineJoin = "round";
  g.strokeStyle = palette.ink;
  g.stroke();
  g.fillStyle = palette.muted;
  g.font = "800 17px Nunito, sans-serif";
  g.fillText((repo.language || "Code").toUpperCase(), 86, 58);
  let size = 50;
  g.font = `600 ${size}px Fredoka, Nunito, sans-serif`;
  while (size > 30 && g.measureText(repo.name).width > CARD_W - 64) g.font = `600 ${(size -= 2)}px Fredoka, Nunito, sans-serif`;
  const names = wrapLines(g, repo.name, CARD_W - 64, 2);
  g.fillStyle = palette.turquoise;
  names.forEach((t, i) => g.fillText(t, 32, 82 + size + i * size * 1.05));
  const top = 82 + size + (names.length - 1) * size * 1.05 + 36;
  g.fillStyle = palette.ink;
  g.font = "600 21px Nunito, sans-serif";
  const room = CARD_H * (1 - BAND) - top;
  if (repo.description && room > 20) wrapLines(g, repo.description, CARD_W - 64, Math.floor(room / 26)).forEach((t, i) => g.fillText(t, 32, top + i * 26));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const drop = (texture: THREE.Texture) => {
  texture.dispose();
  if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap) texture.image.close();
};

interface Resident {
  tile: THREE.Texture;
  large: THREE.Texture | null;
}

export function createPictures(
  repos: Repo[],
  hooks: { show(index: number, texture: THREE.Texture | null): void; upload(texture: THREE.Texture): void },
) {
  const loader = new THREE.ImageBitmapLoader();
  loader.setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none" });
  const resident = new Map<number, Resident>();
  const loading = new Set<string>();
  const failed = new Set<number>();
  const ready: { index: number; size: Size | "card"; texture: THREE.Texture }[] = [];
  const cards: number[] = [];
  let fontsReady = false;
  let alive = true;
  let hurry = false;
  void Promise.all(["600 50px Fredoka", "600 21px Nunito", "800 17px Nunito"].map((f) => document.fonts.load(f))).then(() => (fontsReady = true));

  const shown = (r: Resident) => r.large ?? r.tile;

  const free = (index: number) => {
    const r = resident.get(index);
    if (!r) return;
    drop(r.tile);
    if (r.large) drop(r.large);
    resident.delete(index);
    hooks.show(index, null);
  };

  const bitmapTexture = (bitmap: ImageBitmap) => {
    const texture = new THREE.Texture(bitmap);
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  };

  const pumpOne = () => {
    const next = ready.shift();
    if (next) {
      hooks.upload(next.texture);
      const r = resident.get(next.index);
      if (next.size === "tile2x" && r) {
        if (r.large) drop(r.large);
        r.large = next.texture;
      } else {
        if (r) drop(r.tile);
        if (r?.large) drop(r.large);
        resident.set(next.index, { tile: next.texture, large: null });
      }
      hooks.show(next.index, shown(resident.get(next.index)!));
      return true;
    }
    if (fontsReady && cards.length) {
      const index = cards.shift()!;
      if (resident.has(index)) return false;
      const texture = drawCard(repos[index]);
      hooks.upload(texture);
      resident.set(index, { tile: texture, large: null });
      hooks.show(index, texture);
      return true;
    }
    return false;
  };

  return {
    resident,
    settled: (index: number) => resident.has(index) || failed.has(index),
    get busy() {
      return loading.size + ready.length + cards.length;
    },
    want(index: number, size: Size) {
      if (!alive) return;
      const repo = repos[index];
      const pic = cover(repo);
      const have = resident.get(index);
      if (!pic) {
        if (!have && !cards.includes(index)) cards.push(index);
        return;
      }
      if (have && (size === "tile" || have.large)) return;
      const need: Size = have ? "tile2x" : "tile";
      const key = `${index}:${need}`;
      if (loading.has(key) || ready.some((r) => r.index === index && r.size === need) || loading.size >= (hurry ? HURRIED_LOADS : LOADS)) return;
      loading.add(key);
      loader.load(
        pictureUrl(pic, need),
        (bitmap) => {
          loading.delete(key);
          if (!alive) {
            bitmap.close();
            return;
          }
          ready.push({ index, size: need, texture: bitmapTexture(bitmap) });
        },
        undefined,
        () => {
          loading.delete(key);
          failed.add(index);
        },
      );
    },
    hurry(on: boolean) {
      hurry = on;
    },
    pump() {
      if (!hurry) return pumpOne();
      let any = false;
      while (pumpOne()) any = true;
      return any;
    },
    trim(keep: number, distance: (index: number) => number) {
      const far = [...resident.keys()].sort((a, b) => distance(b) - distance(a));
      far.slice(0, Math.max(0, resident.size - keep)).forEach(free);
      const large = far.filter((i) => resident.get(i)?.large);
      for (const i of large.slice(0, Math.max(0, large.length - LARGE_KEEP))) {
        const r = resident.get(i)!;
        drop(r.large!);
        r.large = null;
        hooks.show(i, r.tile);
      }
    },
    dispose() {
      alive = false;
      for (const r of resident.values()) {
        drop(r.tile);
        if (r.large) drop(r.large);
      }
      for (const r of ready) drop(r.texture);
      resident.clear();
    },
  };
}

export type Pictures = ReturnType<typeof createPictures>;
