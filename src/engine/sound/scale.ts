const PENTA = [0, 2, 4, 7, 9];
const C4 = 261.6256;

export const hz = (step: number) => {
  const octave = Math.floor(step / 5);
  const degree = step - octave * 5;
  return C4 * 2 ** (octave + PENTA[degree] / 12);
};

export const cents = (f: number, c: number) => f * 2 ** (c / 1200);

export function rng(seed = Date.now() % 2147483647 || 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export type Rand = () => number;

export const pick = <T>(r: Rand, xs: readonly T[]) => xs[Math.floor(r() * xs.length) % xs.length];

export const jitter = (r: Rand, amount: number) => (r() * 2 - 1) * amount;
