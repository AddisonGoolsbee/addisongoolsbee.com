export interface Timeline {
  start: number;
  end: number;
  toU(time: number): number;
  toTime(u: number): number;
  warp(u: number): number;
  unwarp(p: number): number;
  years: { year: number; u: number }[];
}

const BINS = 720;

export function createTimeline(times: number[], start: number, end: number, mix = 0.55): Timeline {
  const span = end - start;
  const hist = new Float64Array(BINS);
  for (const t of times) hist[Math.min(BINS - 1, Math.max(0, Math.floor(((t - start) / span) * BINS)))]++;
  const smooth = new Float64Array(BINS);
  for (let i = 0; i < BINS; i++) {
    let sum = 0;
    for (let k = -3; k <= 3; k++) sum += hist[Math.min(BINS - 1, Math.max(0, i + k))] * (4 - Math.abs(k));
    smooth[i] = sum;
  }
  const total = smooth.reduce((a, b) => a + b, 0);
  const table = new Float64Array(BINS + 1);
  let acc = 0;
  for (let i = 0; i < BINS; i++) {
    acc += smooth[i] / total;
    table[i + 1] = (1 - mix) * ((i + 1) / BINS) + mix * acc;
  }
  table[BINS] = 1;

  const warp = (u: number) => {
    const x = Math.min(1, Math.max(0, u)) * BINS;
    const i = Math.min(BINS - 1, Math.floor(x));
    return table[i] + (table[i + 1] - table[i]) * (x - i);
  };
  const unwarp = (p: number) => {
    const y = Math.min(1, Math.max(0, p));
    let lo = 0;
    let hi = BINS;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (table[mid] <= y) lo = mid;
      else hi = mid;
    }
    return (lo + (y - table[lo]) / (table[hi] - table[lo])) / BINS;
  };

  const years: { year: number; u: number }[] = [];
  const first = new Date(start * 1000).getUTCFullYear();
  const last = new Date(end * 1000).getUTCFullYear();
  for (let y = first; y <= last; y++) {
    const u = (Date.UTC(y, 0, 1) / 1000 - start) / span;
    if (u >= 0 && u < 1) years.push({ year: y, u });
  }

  return {
    start,
    end,
    toU: (t) => (t - start) / span,
    toTime: (u) => start + u * span,
    warp,
    unwarp,
    years,
  };
}
