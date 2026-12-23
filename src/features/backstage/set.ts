import type { Layer } from "./discover";
import { area, type Rect } from "./layers";
import type { LooseId, Spot } from "./looseItems";
import { apply, invert, planeToScreen } from "./plane";
import { mirror } from "./room";
import type { Metrics } from "./spring";

const MARK_COLORS: Partial<Record<Layer["kind"], string>> = {
  flat: "#6fe9ff",
  cutout: "#ffcf3f",
  header: "#ff4d6d",
};

export type FloorMark = { x: number; z: number; label: string; color: string };
export type FloorCable = { from: [number, number]; to: [number, number]; bend: number };

const floorLevel = (m: Metrics, z: number, rise: number) => {
  const inv = invert(planeToScreen(m, Math.PI, z));
  const sy = apply(planeToScreen(m, Math.PI, z), m.width / 2, m.height - rise).y;
  return (screenX: number) => apply(inv, screenX, sy).x;
};

export const planeX = (m: Metrics, z: number, screenX: number, rise = 0) => floorLevel(m, z, rise)(screenX);

export function standing(m: Metrics, z: number, screenX: number, screenW: number, h: number): Rect {
  const x = floorLevel(m, z, h / 2);
  const x0 = x(screenX);
  return { x: x0, y: m.height - h, w: x(screenX + screenW) - x0, h };
}

export const RUNGS = [214, 178, 142, 106, 70];
export const rungSpan = (y: number) => [28 + (20 * (258 - y)) / 248, 72 - (20 * (258 - y)) / 248];

const rung = (r: Rect, y: number, h: number): Rect => {
  const [a, b] = rungSpan(y);
  return { x: r.x + (r.w * a) / 100, y: r.y + (r.h * y) / 260, w: (r.w * (b - a)) / 100, h: (r.h * h) / 260 };
};

export type Span = { x0: number; x1: number; y0: number; y1: number };

export function placeLabel(c: number, half: number, y0: number, y1: number, width: number, avoid: Span[]) {
  const edge = width * 0.08;
  let at = Math.min(Math.max(c, half + edge), width - half - edge);
  for (const o of avoid) {
    if (o.y1 < y0 - 4 || o.y0 > y1 + 4 || o.x1 < at - half - 10 || o.x0 > at + half + 10) continue;
    const left = o.x0 - 12 - half;
    at = left - half >= edge ? left : o.x1 + 12 + half;
  }
  return at - c;
}

export function plan(m: Metrics, layers: Layer[]) {
  const { width: W, height: H, depth: D } = m;
  const u = Math.min(W, H) / 100;
  const wide = W > H;
  const k = wide ? u : Math.min(W / 56, H / 90);
  const z = wide ? 110 : 10;
  const visible = layers.filter((l) => l.kind !== "none");
  const stars = layers.find((l) => l.kind === "stars");
  const card = layers.filter((l) => l.kind === "flat").sort((a, b) => area(b.rect) - area(a.rect))[0];
  const at = (screenX: number) => planeX(m, z, screenX);
  const stand = (screenX: number, screenW: number, h: number, depth = z) => standing(m, depth, screenX, screenW, h);

  const roadCase = wide ? stand(W * 0.045, k * 30, k * 34) : stand(W * 0.012, k * 19, k * 42);
  const table = wide ? stand(W * 0.045 + k * 33, k * 36, k * 11) : stand(W * 0.012 + k * 19.4, k * 13.5, k * 9);
  const doorW = wide ? k * 27 : k * 15;
  const doorX = wide ? W * 0.965 - doorW : W - k * 7.8 - doorW;
  const door = wide ? { rect: stand(doorX, doorW, k * 68, 80), z: 80 } : { rect: stand(doorX, doorW, k * 40, -10), z: -10 };
  const ghostX = at(wide ? W * 0.67 : W - k * 4.2);
  const ladder = wide && card ? stand(W * 0.5, (k * 36 * 100) / 260, k * 36) : null;
  const workH = wide ? u * 46 : u * 40;
  const work = { rect: { x: W * (wide ? 0.012 : -0.02), y: H - workH, w: workH * 0.46, h: workH }, z: Math.min(-(stars?.z ?? 0) + 60, z - 40) };

  const top = table.y;
  const lid = roadCase.y;
  const tx = (f: number) => table.x + table.w * f;
  const cx = (f: number) => roadCase.x + roadCase.w * f;
  const spots: Partial<Record<LooseId, Spot>> = wide
    ? {
        jug: { x: tx(0.15), y: top },
        tally: { x: tx(0.5), y: top },
        "ball-red": { x: tx(0.75), y: top },
        "ball-gold": { x: tx(0.84), y: top },
        "ball-teal": { x: tx(0.93), y: top },
        basket: { x: tx(0.5), y: H },
        soap: ladder ? { x: ladder.x + ladder.w / 2, y: ladder.y + (ladder.h * RUNGS[1]) / 260 } : { x: tx(0.25), y: H },
        ghost: { x: ghostX, y: H },
        "sandbag-a": { x: ghostX - k * 7.6, y: H },
        "sandbag-b": { x: at(doorX) - k * 4.5, y: H },
      }
    : {
        jug: { x: tx(0.33), y: top },
        soap: { x: tx(0.83), y: top },
        tally: { x: cx(0.38), y: lid },
        "ball-red": { x: cx(0.87), y: lid },
        basket: { x: tx(0.32), y: H },
        "ball-gold": { x: tx(0.72), y: H },
        "ball-teal": { x: at(doorX) + k * 2.4, y: H },
        ghost: { x: ghostX, y: H },
        "sandbag-a": { x: ghostX - k * 7.6, y: H },
      };

  const solids: Rect[] = [
    roadCase,
    { x: table.x, y: top, w: table.w, h: k * 3 },
    { x: table.x + table.w * 0.053, y: top, w: table.w * 0.024, h: H - top },
    { x: table.x + table.w * 0.923, y: top, w: table.w * 0.024, h: H - top },
    ...(ladder ? [...RUNGS.map((y) => rung(ladder, y, 6)), { x: ladder.x + ladder.w * 0.33, y: ladder.y + (ladder.h * 3) / 260, w: ladder.w * 0.34, h: (ladder.h * 13) / 260 }] : []),
  ];
  const sides = [at(0), at(W)];

  const center = (r: { x: number; w: number }) => r.x + r.w / 2;
  const marks: FloorMark[] = visible
    .filter((l) => MARK_COLORS[l.kind])
    .map((l) => ({ x: center(mirror(l.rect, W)), z: -l.z + 30, label: l.label.split(",")[0], color: MARK_COLORS[l.kind]! }));
  const cases: [number, number] = [center(roadCase), z - 20];
  const cables: FloorCable[] = [
    { from: cases, to: [center(work.rect), work.z], bend: 60 },
    { from: cases, to: [center(door.rect), door.z - 10], bend: 120 },
  ];
  if (card?.wire) cables.push({ from: [W - card.wire.x, -card.z + 4], to: [center(table), z - 10], bend: -70 });
  const pools = [{ x: center(door.rect), z: door.z, r: u * 22, color: "#ffcf3f" }];

  return {
    u,
    k,
    z,
    wide,
    roadCase,
    table,
    door,
    ladder,
    work,
    spots,
    solids,
    sides,
    floor: { center: -D / 2, radius: Math.max(W * 0.78, D * 0.6 + 520), marks, cables, pools },
  };
}

export type Plan = ReturnType<typeof plan>;
