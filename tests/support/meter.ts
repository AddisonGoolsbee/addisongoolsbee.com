const RATE = 44100;

function biquad(x: Float32Array, b: number[], a: number[]) {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
}

export function kWeight(x: Float32Array, fs = RATE) {
  let K = Math.tan((Math.PI * 1681.974450955533) / fs);
  let Q = 0.7071752369554196;
  const Vh = 10 ** (3.999843853973347 / 20);
  const Vb = Vh ** 0.4996667741545416;
  let a0 = 1 + K / Q + K * K;
  const shelf = biquad(x, [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0], [1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]);
  K = Math.tan((Math.PI * 38.13547087602444) / fs);
  Q = 0.5003270373238773;
  a0 = 1 + K / Q + K * K;
  return biquad(Float32Array.from(shelf), [1, -2, 1], [1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]);
}

export interface Level {
  lufs: number;
  steady: number;
  rms50: number;
  peak: number;
  seconds: number;
}

export function level(input: Float32Array | Float32Array[], fs = RATE): Level {
  const chans = Array.isArray(input) ? input : [input];
  const n = Math.min(...chans.map((c) => c.length));
  const ks = chans.map((c) => kWeight(c, fs));
  const win = Math.round(0.4 * fs);
  const hop = Math.round(0.01 * fs);
  const sq = new Float64Array(n + 1);
  const raw = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    let e = 0;
    let r = 0;
    for (let c = 0; c < chans.length; c++) {
      e += ks[c][i] * ks[c][i];
      r += chans[c][i] * chans[c][i];
    }
    sq[i + 1] = sq[i] + e / chans.length;
    raw[i + 1] = raw[i] + r / chans.length;
  }
  let best = 0;
  const inside: number[] = [];
  for (let s = -win + hop; s < n; s += hop) {
    const e = sq[Math.min(n, s + win)] - sq[Math.max(0, s)];
    best = Math.max(best, e / win);
    if (s >= 0 && s + win <= n) inside.push(e / win);
  }
  const middle = inside.sort((a, b) => a - b)[inside.length >> 1] ?? 0;
  let peak = 0;
  let last = 0;
  for (const x of chans)
    for (let i = 0; i < n; i++) {
      const a = Math.abs(x[i]);
      if (a > peak) peak = a;
      if (a > 1e-4 && i > last) last = i;
    }
  const short = Math.round(0.05 * fs);
  let loudest = 0;
  for (let s = 0; s + short <= n; s += Math.round(0.005 * fs)) loudest = Math.max(loudest, (raw[s + short] - raw[s]) / short);
  const db = (e: number, offset = 0) => (e > 0 ? offset + 10 * Math.log10(e) : -Infinity);
  return { lufs: db(best, -0.691), steady: db(middle, -0.691), rms50: db(loudest), peak: peak > 0 ? 20 * Math.log10(peak) : -Infinity, seconds: last / fs };
}

export function integrated(x: Float32Array, fs = RATE) {
  const k = kWeight(x, fs);
  const win = Math.round(0.4 * fs);
  const hop = Math.round(0.1 * fs);
  const blocks: number[] = [];
  for (let s = 0; s + win <= k.length; s += hop) {
    let e = 0;
    for (let i = s; i < s + win; i++) e += k[i] * k[i];
    blocks.push(e / win);
  }
  const lufs = (e: number) => -0.691 + 10 * Math.log10(e);
  const mean = (a: number[]) => a.reduce((s, e) => s + e, 0) / a.length;
  const loud = blocks.filter((e) => e > 0 && lufs(e) > -70);
  const gate = lufs(mean(loud)) - 10;
  return lufs(mean(loud.filter((e) => lufs(e) > gate)));
}
