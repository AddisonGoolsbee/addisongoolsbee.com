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
  "plant.pot": { url: "/sounds/sfx/pot-tap.mp3", gain: 0.3, rule: { gap: 0.12, max: 2, priority: 1 }, rate: (_o, r) => near(r, 0.04) },
  "plant.rustle": { url: "/sounds/sfx/leaf-rustle.mp3", gain: 0.064, rule: { gap: 0.2, max: 1, priority: 1 }, rate: (_o, r) => near(r, 0.06) },
  "speedclap.crowd": {
    url: "/sounds/sfx/applause.mp3",
    gain: 0.16,
    rule: { gap: 0.03, max: 3, priority: 1, renew: true },
    rate: (_o, r) => near(r, 0.04),
    slice: { span: 1, fade: 0.3 },
  },
  "speedclap.woo": { url: "/sounds/sfx/whoo.mp3", gain: 0.08, rule: ONE, rate: (_o, r) => near(r, 0.08) },
  "concert.clap": { url: "/sounds/clap.mp3", gain: 0.21, rule: ONE, rate: (_o, r) => near(r, 0.04) },
  "concert.pat": { url: "/sounds/sfx/pat.mp3", gain: 0.15, rule: ONE, rate: (_o, r) => near(r, 0.05) },
  "backstage.breaker": { url: "/sounds/sfx/breaker.mp3", gain: 0.33, rule: ONE, rate: (o, r) => (o.kind === "off" ? 0.9 : 1) * near(r, 0.02) },
  "backstage.bump": { url: "/sounds/sfx/wood-tap.mp3", gain: 1, rule: { gap: 0.03, max: 3 }, rate: (_o, r) => near(r, 0.1) },
  "backstage.bump-heavy": { url: "/sounds/sfx/wood-thump.mp3", gain: 0.85, rule: { gap: 0.03, max: 3 }, rate: (_o, r) => near(r, 0.08) },
  "backstage.knock": { url: "/sounds/sfx/wood-knock.mp3", gain: 0.57, rule: ONE, rate: (_o, r) => near(r, 0.03) },
  "backstage.latch": { url: "/sounds/sfx/latch.mp3", gain: 0.43, rule: ONE, rate: (_o, r) => near(r, 0.03) },
  "backstage.creak": { url: "/sounds/sfx/creak.mp3", gain: 0.21, rule: ONE, rate: (_o, r) => near(r, 0.04) },
  "backstage.thud": { url: "/sounds/sfx/door-thud.mp3", gain: 0.23, rule: ONE, rate: (_o, r) => near(r, 0.03) },
  "collapse.clack": { url: "/sounds/sfx/cord-click.mp3", gain: 0.71, rule: ONE, rate: (_o, r) => near(r, 0.03) },
  "collapse.ping": { url: "/sounds/sfx/pin-tink.mp3", gain: 0.24, rule: { gap: 0.03, max: 2 }, rate: (_o, r) => near(r, 0.06) },
  "collapse.thud": { url: "/sounds/sfx/card-thud.mp3", gain: 0.77, rule: { gap: 0.045, max: 4 }, rate: (_o, r) => near(r, 0.12) },
  "collapse.tick": { url: "/sounds/sfx/card-place.mp3", gain: 0.28, rule: { gap: 0.028, max: 4 }, rate: (_o, r) => near(r, 0.08) },
  "collapse.crack": { url: "/sounds/sfx/cardboard-rip.mp3", gain: 0.33, rule: { gap: 0.3, priority: 1 }, rate: (_o, r) => near(r, 0.04) },
  "collapse.whoosh": { url: "/sounds/sfx/whoosh.mp3", gain: 0.34, rule: { gap: 0.5, priority: 1 }, rate: (_o, r) => near(r, 0.03) },
  "concert.his-clap": { url: "/sounds/sfx/hand-clap.mp3", gain: 0.85, rule: ONE, rate: (_o, r) => near(r, 0.03) },
};
