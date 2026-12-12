import { SPECIES, type SpeciesId } from "./species";

export interface Genome {
  sp: SpeciesId;
  mix: SpeciesId | null;
  hue: number;
  tall: number;
  thirst: number;
  sun: number;
  night: number;
  glow: number;
  seed: number;
}

export function rng(state: { rng: number }) {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function wild(sp: SpeciesId, r: () => number): Genome {
  const d = SPECIES[sp];
  return {
    sp,
    mix: null,
    hue: (d.hue + (r() - 0.5) * 0.06 + 1) % 1,
    tall: d.tall * (0.88 + r() * 0.24),
    thirst: d.thirst,
    sun: d.sun,
    night: d.opens === "night" ? 1 : 0,
    glow: d.glow,
    seed: Math.floor(r() * 1e9),
  };
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

function mixHue(a: number, b: number, t: number) {
  let d = b - a;
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return (a + d * t + 1) % 1;
}

export function cross(mother: Genome, donor: Genome | null, r: () => number): Genome {
  const jitter = (k: number) => (r() - 0.5) * k;
  if (!donor) return { ...mother, hue: (mother.hue + jitter(0.03) + 1) % 1, tall: clamp(mother.tall + jitter(0.08), 0.6, 1.8), seed: Math.floor(r() * 1e9) };
  const t = 0.35 + r() * 0.3;
  const sport = r() < 0.06;
  return {
    sp: mother.sp,
    mix: donor.sp === mother.sp ? mother.mix ?? donor.mix : donor.sp,
    hue: sport ? r() : mixHue(mother.hue, donor.hue, t),
    tall: clamp(mother.tall * (1 - t) + donor.tall * t * (sport ? 1.5 : 1) + jitter(0.1), 0.6, 1.8),
    thirst: clamp(mother.thirst * (1 - t) + donor.thirst * t + jitter(0.05)),
    sun: clamp(mother.sun * (1 - t) + donor.sun * t + jitter(0.05)),
    night: clamp(Math.max(mother.night * (1 - t) + donor.night * t, donor.night > 0.5 && r() < 0.5 ? 0.8 : 0)),
    glow: clamp(Math.max(mother.glow, donor.glow * (0.6 + r() * 0.5))),
    seed: Math.floor(r() * 1e9),
  };
}

export function nameOf(g: Genome) {
  const own = SPECIES[g.sp].name;
  if (!g.mix || g.mix === g.sp) return own.join("");
  const [head] = SPECIES[g.mix].name;
  return head + own[1];
}

export const kindOf = (g: Genome) => (g.mix && g.mix !== g.sp ? `${g.sp}+${g.mix}` : g.sp);
