import type { Projects, Repo } from "./data";
import type { Timeline } from "./timeline";

export const TAU = Math.PI * 2;
export const SEAM = 0.3;
export const MAX_LAT = 1.02;
export const MIN_WIDTH = 0.075;
const LON_PAD = 0.018;
const LAT_GAP = 0.03;
const LAT_STEP = 0.005;
const CHUNK = 0.2;

export interface Region {
  repo: number;
  lon0: number;
  lon1: number;
  lat: number;
  height: number;
}

export interface Placed {
  lon: number;
  lat: number;
  depth: number;
}

export interface Blob {
  repo: number;
  lon: number;
  lat: number;
  size: number;
  weight: number;
  u0: number;
  u1: number;
}

export interface Layout {
  regions: Region[];
  placed: Placed[][];
  links: Int32Array[];
  blobs: Blob[];
}

export const lonOf = (p: number) => SEAM / 2 + p * (TAU - SEAM);
export const pOfLon = (lon: number) => (wrap(lon) - SEAM / 2) / (TAU - SEAM);
export const wrap = (a: number) => ((a % TAU) + TAU) % TAU;
export const regionHeight = (commits: number) => Math.min(0.3, 0.036 + 0.0115 * Math.sqrt(commits));

export function direction(lon: number, lat: number, out: number[] = [0, 0, 0]) {
  const c = Math.cos(lat);
  out[0] = c * Math.sin(lon);
  out[1] = Math.sin(lat);
  out[2] = -c * Math.cos(lon);
  return out;
}

export function angles(x: number, y: number, z: number) {
  const len = Math.hypot(x, y, z);
  return { lon: wrap(Math.atan2(x, -z)), lat: Math.asin(y / len) };
}

export function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const overlaps = (a: Region, b: Region) =>
  a.lon0 < b.lon1 + LON_PAD && b.lon0 < a.lon1 + LON_PAD && Math.abs(a.lat - b.lat) < (a.height + b.height) / 2 + LAT_GAP;

function naturalSpan(repo: Repo, timeline: Timeline) {
  return [lonOf(timeline.warp(timeline.toU(repo.first))), lonOf(timeline.warp(timeline.toU(repo.last)))];
}

export function packRegions(projects: Projects, timeline: Timeline): Region[] {
  const order = [...projects.repos].sort((a, b) => b.commits.length - a.commits.length || a.first - b.first);
  const placed: Region[] = [];
  order.forEach((repo, rank) => {
    const [a, b] = naturalSpan(repo, timeline);
    const mid = (a + b) / 2;
    const half = Math.max(MIN_WIDTH, b - a) / 2;
    const height = regionHeight(repo.commits.length);
    const region: Region = { repo: repo.index, lon0: mid - half, lon1: mid + half, lat: 0, height };
    const sign = rank % 2 ? -1 : 1;
    for (let k = 0; ; k++) {
      const offset = Math.ceil(k / 2) * LAT_STEP * (k % 2 ? sign : -sign);
      if (Math.abs(offset) + height / 2 > MAX_LAT) throw new Error(`no room for ${repo.name}`);
      region.lat = offset;
      if (!placed.some((p) => overlaps(p, region))) break;
    }
    placed.push(region);
  });
  return placed.sort((a, b) => a.repo - b.repo);
}

export function spread(base: number[], lo: number, hi: number, gap: number) {
  const n = base.length;
  const fwd = base.slice();
  const back = base.slice();
  for (let i = 1; i < n; i++) fwd[i] = Math.max(base[i], fwd[i - 1] + gap);
  for (let i = n - 2; i >= 0; i--) back[i] = Math.min(base[i], back[i + 1] - gap);
  const out = fwd.map((x, i) => (x + back[i]) / 2);
  const a = out[0];
  const b = out[n - 1];
  if (a >= lo && b <= hi) return out;
  const scale = Math.min(1, (hi - lo) / Math.max(b - a, 1e-9));
  const mid = (a + b) / 2;
  const center = Math.min(hi - ((b - a) * scale) / 2, Math.max(lo + ((b - a) * scale) / 2, mid));
  return out.map((x) => center + (x - mid) * scale);
}

function placeCommits(repo: Repo, region: Region, timeline: Timeline): Placed[] {
  const rand = mulberry32(hashString(repo.name));
  const seed = rand() * TAU;
  const n = repo.commits.length;
  const width = region.lon1 - region.lon0;
  const inset = width * 0.05;
  const base = repo.commits.map((c) => lonOf(timeline.warp(timeline.toU(c.time))));
  const lons = spread(base, region.lon0 + inset, region.lon1 - inset, Math.min(0.004, (width * 0.85) / n));
  return lons.map((lon, i) => {
    const wander = 0.3 * Math.sin(i * 0.37 + seed) + 0.7 * (rand() + rand() - 1);
    return { lon, lat: region.lat + wander * region.height * 0.42, depth: 0.955 + rand() * 0.03 };
  });
}

function chunkBlobs(repo: Repo, placed: Placed[], timeline: Timeline): Blob[] {
  const blobs: Blob[] = [];
  let start = 0;
  for (let i = 1; i <= placed.length; i++) {
    if (i < placed.length && placed[i].lon - placed[start].lon < CHUNK) continue;
    const group = placed.slice(start, i);
    const lon = group.reduce((s, p) => s + p.lon, 0) / group.length;
    const lat = group.reduce((s, p) => s + p.lat, 0) / group.length;
    const spread = Math.max(...group.map((p) => Math.hypot((p.lon - lon) * Math.cos(lat), p.lat - lat)));
    blobs.push({
      repo: repo.index,
      lon,
      lat,
      size: 0.05 + spread * 1.6 + 0.006 * Math.sqrt(group.length),
      weight: Math.min(1, 0.25 + Math.sqrt(group.length) / 9),
      u0: timeline.toU(repo.commits[start].time),
      u1: timeline.toU(repo.commits[i - 1].time),
    });
    start = i;
  }
  return blobs;
}

export function nearestEarlier(placed: Placed[]) {
  const links = new Int32Array(placed.length).fill(-1);
  for (let i = 1; i < placed.length; i++) {
    const a = placed[i];
    const c = Math.cos(a.lat);
    let best = Infinity;
    for (let j = 0; j < i; j++) {
      const d = ((placed[j].lon - a.lon) * c) ** 2 + (placed[j].lat - a.lat) ** 2;
      if (d < best) [best, links[i]] = [d, j];
    }
  }
  return links;
}

export function buildLayout(projects: Projects, timeline: Timeline): Layout {
  const regions = packRegions(projects, timeline);
  const placed = projects.repos.map((repo) => placeCommits(repo, regions[repo.index], timeline));
  const links = placed.map(nearestEarlier);
  const blobs = projects.repos.flatMap((repo) => chunkBlobs(repo, placed[repo.index], timeline));
  return { regions, placed, links, blobs };
}

export const HEAT_LAT = MAX_LAT + 0.25;

function blur(src: Float32Array, w: number, h: number, sigma: number, horizontal: boolean) {
  const r = Math.ceil(sigma * 2.5);
  const kernel = Array.from({ length: 2 * r + 1 }, (_, k) => Math.exp(-((k - r) ** 2) / (2 * sigma * sigma)));
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        const xx = horizontal ? Math.min(w - 1, Math.max(0, x + k)) : x;
        const yy = horizontal ? y : Math.min(h - 1, Math.max(0, y + k));
        sum += src[yy * w + xx] * kernel[k + r];
      }
      out[y * w + x] = sum;
    }
  }
  return out;
}

export function heatMap(projects: Projects, layout: Layout, w: number, h: number) {
  const grid = new Float32Array(w * h);
  for (const c of projects.commits) {
    const place = layout.placed[c.repo][c.index];
    const x = Math.min(w - 1, Math.max(0, Math.floor(pOfLon(place.lon) * w)));
    const y = Math.min(h - 1, Math.max(0, Math.floor(((place.lat + HEAT_LAT) / (2 * HEAT_LAT)) * h)));
    grid[y * w + x] += 1 + Math.log2(1 + c.files) * 0.3;
  }
  const smooth = blur(blur(grid, w, h, 2.6, true), w, h, 2.2, false);
  const max = smooth.reduce((a, b) => Math.max(a, b), 0);
  return smooth.map((v) => Math.sqrt(v / max));
}

const lonDistance = (a: number, b: number) => {
  const d = Math.abs(wrap(a) - wrap(b));
  return Math.min(d, TAU - d);
};

export function regionAt(regions: Region[], lon: number, lat: number, margin = 0.02) {
  let best = -1;
  let bestDistance = Infinity;
  for (const r of regions) {
    const mid = (r.lon0 + r.lon1) / 2;
    const dl = lonDistance(lon, mid) - (r.lon1 - r.lon0) / 2;
    const dp = Math.abs(lat - r.lat) - r.height / 2;
    if (dl > margin || dp > margin) continue;
    const distance = Math.max(dl, 0) + Math.max(dp, 0);
    if (distance < bestDistance) [best, bestDistance] = [r.repo, distance];
  }
  return best;
}
