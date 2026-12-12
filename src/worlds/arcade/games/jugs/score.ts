import { JUG, UNITS_PER_CM } from "./geometry";
import type { Features } from "./structure";

export interface ScoreLine {
  label: string;
  points: number;
}

export interface Scored {
  lines: ScoreLine[];
  total: number;
}

export interface Sample {
  id: number;
  x: number;
  y: number;
  angle: number;
}

export const POINTS = {
  perCm: 10,
  perJug: 50,
  perCantileverCm: 15,
  corner: 250,
  inverted: 150,
  bridge: 200,
  heavyOverLight: 200,
  gilded: 500,
  unmoved: 1.25,
  perFallen: 125,
};

const ONE_JUG_CM = (JUG.bottom - JUG.capTop) / UNITS_PER_CM;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function scorePiece(f: Features, before: number, after: number, placed: number): Scored {
  const lines: ScoreLine[] = [];
  const add = (label: string, points: number) => points > 0 && lines.push({ label, points: Math.round(points) });
  add(`Height ${(f.heightCm / 100).toFixed(2)} m`, f.heightCm * POINTS.perCm);
  add(`${f.standing * 5} gallons standing`, f.standing * POINTS.perJug);
  const overhang = f.overhangs.reduce((a, o) => a + o.cm, 0);
  add(`Cantilever ${overhang} cm`, overhang * POINTS.perCantileverCm);
  add(`${plural(f.corners, "jug")} on a corner`, f.corners * POINTS.corner);
  add(`${plural(f.inverted, "jug")} upside down`, f.inverted * POINTS.inverted);
  add(plural(f.bridges, "bridge"), f.bridges * POINTS.bridge);
  add("Full over empty", f.heavyOverLight * POINTS.heavyOverLight);
  add("Gilded summit", f.gildedTop ? POINTS.gilded : 0);
  const sum = lines.reduce((a, l) => a + l.points, 0);
  const couldTopple = f.standing >= 2 || f.heightCm > ONE_JUG_CM;
  const unmoved = couldTopple && before > 0 && after >= before;
  if (unmoved) add(`Unmoved by the gust ×${POINTS.unmoved}`, sum * (POINTS.unmoved - 1));
  const fallen = placed - f.standing;
  if (fallen > 0) lines.push({ label: `${plural(fallen, "jug")} off the plinth`, points: -fallen * POINTS.perFallen });
  return { lines, total: lines.reduce((a, l) => a + l.points, 0) };
}

export function isSettled(frames: Sample[][], posTol = 1.2, angleTol = 0.015): boolean {
  if (frames.length < 2) return false;
  const ids = frames[0].map((s) => s.id).join();
  if (frames.some((f) => f.map((s) => s.id).join() !== ids)) return false;
  return frames[0].every((_, i) => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minA = Infinity;
    let maxA = -Infinity;
    for (const f of frames) {
      const s = f[i];
      minX = Math.min(minX, s.x);
      maxX = Math.max(maxX, s.x);
      minY = Math.min(minY, s.y);
      maxY = Math.max(maxY, s.y);
      minA = Math.min(minA, s.angle);
      maxA = Math.max(maxA, s.angle);
    }
    return maxX - minX <= posTol && maxY - minY <= posTol && maxA - minA <= angleTol;
  });
}
