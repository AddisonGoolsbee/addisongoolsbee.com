export const TAU = Math.PI * 2;
export const R = 100;
export const ASPECT = 1.6;
export const START = { yaw: Math.PI, pitch: 0 };
export const GAP_LON = 0.35;
export const CAP = 0.32;
export const BORDER = 0.07;
const GAP = 0.3;
const SHRINK = 0.3;
const GAP_LAT_WANTED = 0.85;
const SEAM = START.yaw + Math.PI;

export interface Row {
  lat: number;
  h: number;
  w: number;
  count: number;
  phase: number;
}

export interface Slot {
  lon: number;
  lat: number;
  row: number;
}

export interface Layout {
  rows: Row[];
  slots: Slot[];
  gap: Slot;
}

export interface Item {
  weight: number;
  time: number;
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

const heightAt = (h0: number, lat: number) => h0 * (1 - SHRINK * (1 - Math.cos(lat)));

function ladder(h0: number, m: number) {
  const rows = [{ lat: 0, h: h0 }];
  for (let i = 1; i <= m; i++) {
    const prev = rows[i - 1];
    let lat = prev.lat + prev.h;
    for (let k = 0; k < 24; k++) {
      const h = heightAt(h0, lat);
      lat = prev.lat + ((prev.h + h) / 2) * (1 + 2 * BORDER + GAP);
    }
    rows.push({ lat, h: heightAt(h0, lat) });
  }
  return rows;
}

function fitted(m: number) {
  let lo = 0.01;
  let hi = 3;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const top = ladder(mid, m)[m];
    if (top.lat + top.h / 2 > Math.PI / 2 - CAP) hi = mid;
    else lo = mid;
  }
  return ladder(lo, m).map((r) => {
    const w = r.h * ASPECT;
    return { ...r, w, room: Math.floor((TAU * Math.cos(r.lat + r.h / 2 + r.h * BORDER)) / (w + r.h * (2 * BORDER + GAP))) };
  });
}

function rowsFor(slots: number) {
  for (let m = 0; m < 40; m++) {
    const half = fitted(m);
    if (m > 0 && half[m].room < 3) continue;
    const all = [...half.slice(1).reverse().map((r) => ({ ...r, lat: -r.lat })), ...half];
    const room = all.reduce((n, r) => n + r.room, 0);
    if (room < slots) continue;
    const counts = all.map((r) => r.room);
    for (let left = room - slots; left > 0; left--) {
      let pick = 0;
      counts.forEach((c, i) => {
        if (c > counts[pick] || (c === counts[pick] && Math.abs(all[i].lat) > Math.abs(all[pick].lat) + 1e-9)) pick = i;
      });
      counts[pick]--;
    }
    return all.map((r, i): Row => ({ lat: r.lat, h: r.h, w: r.w, count: counts[i], phase: 0 })).filter((r) => r.count > 0);
  }
  throw new Error(`no layout for ${slots} slots`);
}

const closeness = (rows: Row[]) =>
  rows
    .map((_, i) => i)
    .sort((a, b) => Math.abs(rows[a].lat) - Math.abs(rows[b].lat) || rows[b].lat - rows[a].lat);

export function layout(items: Item[]): Layout {
  const n = items.length;
  const rows = rowsFor(n + 1);
  const gapRow = rows.reduce((best, r, i) => (Math.abs(r.lat - GAP_LAT_WANTED) < Math.abs(rows[best].lat - GAP_LAT_WANTED) ? i : best), 0);
  const byTime = items.map((_, i) => i).sort((a, b) => items[a].time - items[b].time || a - b);
  const target = new Array<number>(n);
  byTime.forEach((item, rank) => (target[item] = wrap(SEAM + (TAU * (rank + 0.5)) / n)));
  const byWeight = items.map((_, i) => i).sort((a, b) => items[b].weight - items[a].weight || items[b].time - items[a].time);

  const members: number[][] = rows.map(() => []);
  const seats = rows.map((r, i) => r.count - (i === gapRow ? 1 : 0));
  const queue = [...byWeight];
  const order = closeness(rows);
  for (let k = 0; k < order.length; ) {
    const pair = order.slice(k, k + 1 + (rows[order[k]].lat !== 0 && order[k + 1] !== undefined && Math.abs(rows[order[k + 1]].lat + rows[order[k]].lat) < 1e-9 ? 1 : 0));
    const total = pair.reduce((s, r) => s + seats[r], 0);
    const group = queue.splice(0, total);
    let turn = 0;
    for (const item of group) {
      while (members[pair[turn % pair.length]].length >= seats[pair[turn % pair.length]]) turn++;
      members[pair[turn % pair.length]].push(item);
      turn++;
    }
    k += pair.length;
  }

  const slots = new Array<Slot>(n);
  let gap: Slot = { lon: GAP_LON, lat: rows[gapRow].lat, row: gapRow };
  rows.forEach((row, r) => {
    const step = TAU / row.count;
    const list = members[r].sort((a, b) => items[a].time - items[b].time || a - b);
    const after = (lon: number) => wrap(lon - SEAM);
    const placed = (phase: number) =>
      Array.from({ length: row.count }, (_, k) => wrap(phase + k * step))
        .filter((lon) => r !== gapRow || Math.abs(shortestAngle(lon, phase)) > 1e-9)
        .sort((x, y) => after(x) - after(y));
    const cost = (lons: number[]) => list.reduce((sum, item, j) => sum + shortestAngle(lons[j], target[item]) ** 2, 0);
    let phase = GAP_LON;
    if (r !== gapRow) {
      let best = Infinity;
      for (let k = 0; k < 96; k++) {
        const p = SEAM + ((k + 0.5) / 96) * step;
        const c = cost(placed(p));
        if (c < best) [best, phase] = [c, p];
      }
    }
    row.phase = wrap(phase);
    const lons = placed(row.phase);
    list.forEach((item, j) => (slots[item] = { lon: lons[j], lat: row.lat, row: r }));
    if (r === gapRow) gap = { lon: row.phase, lat: row.lat, row: r };
  });
  return { rows, slots, gap };
}
