export const TAU = Math.PI * 2;
export const R = 100;
export const ASPECT = 1.6;
export const START = { yaw: Math.PI, pitch: 0 };
export const GAP_LON = 0.35;
export const GAP_LAT = 0.85;
export const LAT_LIMIT = 0.62;
const GAP_RATIO = 0.16;

export interface Slot {
  lon: number;
  lat: number;
}

export interface Grid {
  w: number;
  h: number;
  slots: Slot[];
}

export const wrap = (a: number) => ((a % TAU) + TAU) % TAU;

export const shortestAngle = (from: number, to: number) => {
  const d = wrap(to - from);
  return d > Math.PI ? d - TAU : d;
};

export function direction(lon: number, lat: number, out: number[] = [0, 0, 0]) {
  const c = Math.cos(lat);
  out[0] = c * Math.sin(lon);
  out[1] = Math.sin(lat);
  out[2] = -c * Math.cos(lon);
  return out;
}

export function separation(lon1: number, lat1: number, lon2: number, lat2: number) {
  const s = Math.sin(lat1) * Math.sin(lat2) + Math.cos(lat1) * Math.cos(lat2) * Math.cos(lon1 - lon2);
  return Math.acos(Math.min(1, Math.max(-1, s)));
}

function rows(h: number, w: number) {
  const step = h * (1 + GAP_RATIO);
  const reach = Math.floor((LAT_LIMIT - h / 2) / step);
  const slots: Slot[] = [];
  for (let row = -reach; row <= reach; row++) {
    const lat = row * step;
    const edge = Math.abs(lat) + h / 2;
    const count = Math.floor((TAU * Math.cos(edge)) / (w * (1 + GAP_RATIO)));
    if (count < 3) continue;
    const shift = (Math.abs(row) % 2) * 0.5;
    for (let i = 0; i < count; i++) slots.push({ lon: wrap(START.yaw + ((i + shift) / count) * TAU), lat });
  }
  return slots;
}

const blocksGap = (s: Slot, w: number, h: number) =>
  Math.abs(s.lat - GAP_LAT) < h * 0.75 && Math.abs(shortestAngle(s.lon, GAP_LON)) * Math.cos(GAP_LAT) < w * 0.75;

function usable(h: number) {
  const w = h * ASPECT;
  return rows(h, w).filter((s) => !blocksGap(s, w, h));
}

export function grid(count: number): Grid {
  let lo = 0.04;
  let hi = 0.62;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (usable(mid).length >= count) lo = mid;
    else hi = mid;
  }
  const h = lo;
  const slots = usable(h).sort(
    (a, b) => separation(a.lon, a.lat, START.yaw, START.pitch) - separation(b.lon, b.lat, START.yaw, START.pitch) || a.lat - b.lat,
  );
  return { w: h * ASPECT, h, slots: slots.slice(0, count) };
}
