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


export const RECORDINGS: Record<string, Recording> = {
  "plant.bloop": {
    url: "/sounds/sfx/leaf-flop.mp3",
    gain: 0.18,
    rule: { gap: 0.07, max: 3, priority: 1 },
    rate: (o, r) => 0.88 + ((o.value ?? 0) % 4) * 0.04 + r() * 0.03,
  },
};
