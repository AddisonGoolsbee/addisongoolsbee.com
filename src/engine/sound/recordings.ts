import type { CueOptions } from "./index";
import type { Rand } from "./scale";
import type { Rule } from "./scheduler";

export interface Recording {
  url: string;
  gain: number;
  rule: Rule;
  rate(o: CueOptions, r: Rand): number;
  slice?: { span: number; fade: number };
}

const ONE: Rule = { gap: 0.03, max: 2, priority: 1 };
const near = (r: Rand, spread: number) => 1 - spread + r() * 2 * spread;

export const RECORDINGS: Record<string, Recording> = {
  "plant.bloop": {
    url: "/sounds/sfx/leaf-flop.mp3",
    gain: 0.18,
    rule: { gap: 0.07, max: 3, priority: 1 },
    rate: (o, r) => 0.88 + ((o.value ?? 0) % 4) * 0.04 + r() * 0.03,
  },
  "speedclap.crowd": {
    url: "/sounds/sfx/applause.mp3",
    gain: 0.13,
    rule: { gap: 0.03, max: 3, priority: 1, renew: true },
    rate: (_o, r) => near(r, 0.04),
    slice: { span: 1, fade: 0.3 },
  },
  "speedclap.woo": { url: "/sounds/sfx/whoo.mp3", gain: 0.08, rule: ONE, rate: (_o, r) => near(r, 0.08) },
  "concert.clap": { url: "/sounds/clap.mp3", gain: 0.21, rule: ONE, rate: (_o, r) => near(r, 0.04) },
  "concert.pat": { url: "/sounds/sfx/pat.mp3", gain: 0.15, rule: ONE, rate: (_o, r) => near(r, 0.05) },
  "concert.his-clap": { url: "/sounds/sfx/hand-clap.mp3", gain: 0.85, rule: ONE, rate: (_o, r) => near(r, 0.03) },
};
