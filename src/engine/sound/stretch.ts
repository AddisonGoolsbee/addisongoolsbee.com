const N = 1024;
const HOP = N / 2;
const SEEK = 256;

const onset = (x: Float32Array) => {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const i = x.findIndex((v) => Math.abs(v) > peak * 0.05);
  return x.subarray(Math.max(0, i - 128));
};

export function stretch(raw: Float32Array, factor: number): Float32Array<ArrayBuffer> {
  const x = onset(raw);
  const len = Math.round(x.length * factor);
  const out = new Float32Array(len + N);
  const norm = new Float32Array(len + N);
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const at = (i: number) => (i >= 0 && i < x.length ? x[i] : 0);
  let prev = 0;
  for (let o = 0; o < len; o += HOP) {
    const nominal = Math.round(o / factor);
    let from = nominal;
    if (o > 0) {
      const want = prev + HOP;
      let best = -Infinity;
      for (let p = Math.max(0, nominal - SEEK); p <= nominal + SEEK; p++) {
        let c = 0;
        for (let i = 0; i < HOP; i += 2) c += at(p + i) * at(want + i);
        if (c > best) {
          best = c;
          from = p;
        }
      }
    }
    for (let i = 0; i < N; i++) {
      out[o + i] += at(from + i) * win[i];
      norm[o + i] += win[i];
    }
    prev = from;
  }
  for (let i = 0; i < len; i++) out[i] = norm[i] > 1e-3 ? out[i] / norm[i] : 0;
  return out.slice(0, len);
}
