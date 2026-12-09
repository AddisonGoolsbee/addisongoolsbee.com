export interface PixelData {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface FacetSet {
  count: number;
  aspect: number;
  home: Float32Array;
  shape: Float32Array;
  color: Float32Array;
  order: Float32Array;
}

export interface FacetOptions {
  target: number;
  seed?: number;
  rootSize?: number;
  minSize?: number;
}

export function hash01(a: number, b: number, c: number): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

class MaxHeap {
  private keys: number[] = [];
  private vals: number[] = [];
  get size() {
    return this.keys.length;
  }
  push(key: number, val: number) {
    const k = this.keys;
    const v = this.vals;
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] >= key) break;
      k[i] = k[p];
      v[i] = v[p];
      i = p;
    }
    k[i] = key;
    v[i] = val;
  }
  pop(): number {
    const k = this.keys;
    const v = this.vals;
    const top = v[0];
    const lastK = k.pop()!;
    const lastV = v.pop()!;
    const n = k.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && k[r] > k[l] ? r : l;
        if (k[c] <= lastK) break;
        k[i] = k[c];
        v[i] = v[c];
        i = c;
      }
      k[i] = lastK;
      v[i] = lastV;
    }
    return top;
  }
  drain(): number[] {
    const out = this.vals;
    this.keys = [];
    this.vals = [];
    return out;
  }
}

const SATURATION = 1.2;
const CONTRAST = 1.06;
const GROW = 1.02;

export function buildFacets(px: PixelData, opts: FacetOptions): FacetSet {
  const { data, width: W, height: H } = px;
  const root = opts.rootSize ?? 32;
  const minSize = opts.minSize ?? 4;
  const seed = opts.seed ?? 1;
  const sw = W + 1;
  const satL = new Float64Array(sw * (H + 1));
  const satL2 = new Float64Array(sw * (H + 1));
  const satA = new Float64Array(sw * (H + 1));
  const satA2 = new Float64Array(sw * (H + 1));
  for (let y = 0; y < H; y++) {
    let rl = 0;
    let rl2 = 0;
    let ra = 0;
    let ra2 = 0;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const a = data[i + 3] / 255;
      const l = ((0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255) * a;
      rl += l;
      rl2 += l * l;
      ra += a;
      ra2 += a * a;
      const o = (y + 1) * sw + x + 1;
      satL[o] = satL[o - sw] + rl;
      satL2[o] = satL2[o - sw] + rl2;
      satA[o] = satA[o - sw] + ra;
      satA2[o] = satA2[o - sw] + ra2;
    }
  }
  const sum = (s: Float64Array, x0: number, y0: number, x1: number, y1: number) =>
    s[y1 * sw + x1] - s[y0 * sw + x1] - s[y1 * sw + x0] + s[y0 * sw + x0];

  const gw = Math.ceil(W / root) * root;
  const gh = Math.ceil(H / root) * root;
  const cellX: number[] = [];
  const cellY: number[] = [];
  const cellS: number[] = [];
  const cellStd: number[] = [];
  const heap = new MaxHeap();
  const leaves: number[] = [];
  let estimate = 0;

  const addCell = (x: number, y: number, s: number) => {
    const x1 = Math.min(x + s, W);
    const y1 = Math.min(y + s, H);
    if (x1 <= x || y1 <= y) return;
    const area = (x1 - x) * (y1 - y);
    const ma = sum(satA, x, y, x1, y1) / area;
    if (ma < 0.04) return;
    const ml = sum(satL, x, y, x1, y1) / area;
    const vl = Math.max(0, sum(satL2, x, y, x1, y1) / area - ml * ml);
    const va = Math.max(0, sum(satA2, x, y, x1, y1) / area - ma * ma);
    const std = Math.sqrt(vl) + Math.sqrt(va);
    const id = cellX.length;
    cellX.push(x);
    cellY.push(y);
    cellS.push(s);
    cellStd.push(std);
    estimate += 2;
    if (s <= minSize) leaves.push(id);
    else heap.push(s * (std + 0.015), id);
  };

  for (let y = 0; y < gh; y += root) for (let x = 0; x < gw; x += root) addCell(x, y, root);
  while (estimate + 6 <= opts.target && heap.size > 0) {
    const id = heap.pop();
    estimate -= 2;
    const h = cellS[id] / 2;
    const x = cellX[id];
    const y = cellY[id];
    addCell(x, y, h);
    addCell(x + h, y, h);
    addCell(x, y + h, h);
    addCell(x + h, y + h, h);
  }
  leaves.push(...heap.drain());

  const vw = gw / minSize + 1;
  const vertMin = new Float32Array(vw * (gh / minSize + 1)).fill(Infinity);
  const vKey = (x: number, y: number) => (y / minSize) * vw + x / minSize;
  for (const id of leaves) {
    const x = cellX[id];
    const y = cellY[id];
    const s = cellS[id];
    for (const k of [vKey(x, y), vKey(x + s, y), vKey(x, y + s), vKey(x + s, y + s)]) {
      if (s < vertMin[k]) vertMin[k] = s;
    }
  }
  const vx = new Float32Array(vertMin.length);
  const vy = new Float32Array(vertMin.length);
  const placed = new Uint8Array(vertMin.length);
  const place = (x: number, y: number) => {
    const k = vKey(x, y);
    if (placed[k]) return k;
    const amp = 0.3 * vertMin[k];
    vx[k] = x + (x <= 0 || x >= gw ? 0 : (hash01(x, y, seed) * 2 - 1) * amp);
    vy[k] = y + (y <= 0 || y >= gh ? 0 : (hash01(x, y, seed + 7) * 2 - 1) * amp);
    placed[k] = 1;
    return k;
  };
  const pin = (ka: number, kb: number, x: number, y: number, f: number, len: number) => {
    const k = vKey(x, y);
    if (placed[k] || vertMin[k] === Infinity) return;
    const t = f + ((hash01(x, y, seed + 3) * 2 - 1) * 0.3 * vertMin[k]) / len;
    vx[k] = vx[ka] + (vx[kb] - vx[ka]) * t;
    vy[k] = vy[ka] + (vy[kb] - vy[ka]) * t;
    placed[k] = 1;
  };
  leaves.sort((p, q) => cellS[q] - cellS[p]);
  for (const id of leaves) {
    const x = cellX[id];
    const y = cellY[id];
    const s = cellS[id];
    const ka = place(x, y);
    const kb = place(x + s, y);
    const kc = place(x + s, y + s);
    const kd = place(x, y + s);
    for (let d = minSize; d < s; d += minSize) {
      const f = d / s;
      pin(ka, kb, x + d, y, f, s);
      pin(kd, kc, x + d, y + s, f, s);
      pin(ka, kd, x, y + d, f, s);
      pin(kb, kc, x + s, y + d, f, s);
    }
  }

  const home: number[] = [];
  const shape: number[] = [];
  const color: number[] = [];
  const order: number[] = [];
  const acc = new Float64Array(10);

  const emit = (poly: number[], tone: number) => {
    const a0 = acc[0] + acc[5];
    const n0 = acc[4] + acc[9];
    if (n0 === 0 || a0 / n0 < 0.5) return;
    const n = poly.length / 2;
    let cx = 0;
    let cy = 0;
    for (let k = 0; k < n; k++) {
      cx += poly[2 * k];
      cy += poly[2 * k + 1];
    }
    cx /= n;
    cy /= n;
    for (let k = 0; k < 4; k++) {
      const j = Math.min(k, n - 1);
      shape.push(((poly[2 * j] - cx) * GROW) / W, ((poly[2 * j + 1] - cy) * GROW) / W);
    }
    home.push(cx / W, cy / W);
    order.push(Math.min(1, Math.max(0, cy / H)));
    let r = (acc[1] + acc[6]) / a0;
    let g = (acc[2] + acc[7]) / a0;
    let b = (acc[3] + acc[8]) / a0;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const jitter = 0.95 + 0.1 * tone;
    const grade = (c: number) => Math.min(1, Math.max(0, ((lum + (c - lum) * SATURATION - 0.5) * CONTRAST + 0.5) * jitter));
    r = grade(r);
    g = grade(g);
    b = grade(b);
    color.push(r, g, b);
  };

  for (const id of leaves) {
    const x = cellX[id];
    const y = cellY[id];
    const s = cellS[id];
    const ka = vKey(x, y);
    const kb = vKey(x + s, y);
    const kc = vKey(x + s, y + s);
    const kd = vKey(x, y + s);
    const ax = vx[ka], ay = vy[ka];
    const bx = vx[kb], by = vy[kb];
    const cx = vx[kc], cy = vy[kc];
    const dx = vx[kd], dy = vy[kd];
    const pick = hash01(x, y, seed + 13);
    const quad = s >= 4 && cellStd[id] < 0.05 && pick < 0.35;
    const diagAC = hash01(x, y, seed + 29) < 0.5;
    acc.fill(0);
    const x1 = Math.min(x + s, W);
    const y1 = Math.min(y + s, H);
    for (let py = y; py < y1; py++) {
      for (let pxx = x; pxx < x1; pxx++) {
        const fx = pxx + 0.5 - x;
        const fy = py + 0.5 - y;
        const half = quad ? 0 : diagAC ? (fx >= fy ? 0 : 5) : fx + fy <= s ? 0 : 5;
        const i = (py * W + pxx) * 4;
        const a = data[i + 3] / 255;
        acc[half] += a;
        acc[half + 1] += (data[i] / 255) * a;
        acc[half + 2] += (data[i + 1] / 255) * a;
        acc[half + 3] += (data[i + 2] / 255) * a;
        acc[half + 4] += 1;
      }
    }
    const tone = hash01(x, y, seed + 41);
    if (quad) {
      emit([ax, ay, bx, by, cx, cy, dx, dy], tone);
      continue;
    }
    const first = acc.slice(0, 5);
    const second = acc.slice(5, 10);
    acc.set(first, 0);
    acc.fill(0, 5);
    emit(diagAC ? [ax, ay, bx, by, cx, cy] : [ax, ay, bx, by, dx, dy], tone);
    acc.set(second, 0);
    acc.fill(0, 5);
    emit(diagAC ? [ax, ay, cx, cy, dx, dy] : [bx, by, cx, cy, dx, dy], hash01(x, y, seed + 43));
  }

  return {
    count: home.length / 2,
    aspect: H / W,
    home: Float32Array.from(home),
    shape: Float32Array.from(shape),
    color: Float32Array.from(color),
    order: Float32Array.from(order),
  };
}

const ascii = (b: Uint8Array, o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
const u32le = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const u32be = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

function skipSubBlocks(b: Uint8Array, o: number): number {
  while (o < b.length) {
    const n = b[o++];
    if (n === 0) break;
    o += n;
  }
  return o;
}

function gifFrameCount(b: Uint8Array): number {
  let o = 13;
  if (b[10] & 0x80) o += 3 * (1 << ((b[10] & 7) + 1));
  let frames = 0;
  while (o < b.length) {
    const t = b[o];
    if (t === 0x2c) {
      frames++;
      if (frames > 1) return frames;
      const f = b[o + 9];
      o += 10;
      if (f & 0x80) o += 3 * (1 << ((f & 7) + 1));
      o = skipSubBlocks(b, o + 1);
    } else if (t === 0x21) {
      o = skipSubBlocks(b, o + 2);
    } else {
      break;
    }
  }
  return frames;
}

function webpAnimated(b: Uint8Array): boolean {
  let o = 12;
  while (o + 8 <= b.length) {
    const tag = ascii(b, o, 4);
    const size = u32le(b, o + 4);
    if (tag === "VP8X") return (b[o + 8] & 0x02) !== 0;
    if (tag === "ANIM" || tag === "ANMF") return true;
    if (tag === "VP8 " || tag === "VP8L") return false;
    o += 8 + size + (size & 1);
  }
  return false;
}

function pngAnimated(b: Uint8Array): boolean {
  let o = 8;
  while (o + 8 <= b.length) {
    const len = u32be(b, o);
    const tag = ascii(b, o + 4, 4);
    if (tag === "acTL") return true;
    if (tag === "IDAT") return false;
    o += 12 + len;
  }
  return false;
}

function isoAnimated(b: Uint8Array): boolean {
  const size = Math.min(u32be(b, 0), b.length);
  for (let o = 8; o + 4 <= size; o += 4) {
    if (o === 12) continue;
    const brand = ascii(b, o, 4);
    if (brand === "avis" || brand === "msf1") return true;
  }
  return false;
}

export function isAnimatedImage(b: Uint8Array): boolean {
  if (b.length >= 13 && ascii(b, 0, 3) === "GIF") return gifFrameCount(b) > 1;
  if (b.length >= 16 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return webpAnimated(b);
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 3) === "PNG") return pngAnimated(b);
  if (b.length >= 12 && ascii(b, 4, 4) === "ftyp") return isoAnimated(b);
  return false;
}
