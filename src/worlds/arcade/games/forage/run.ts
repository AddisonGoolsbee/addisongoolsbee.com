import { generateForest, type Forest, type Spawn } from "./forest";
import { INSPECT_TIME_SCALE, RUN_SECONDS } from "./ramp";

export type EndReason = "deadly" | "night" | "home";

export const NIGHT_KEEPS = 0.5;

export interface RunEnd {
  reason: EndReason;
  spawn: Spawn | null;
}

export class Run {
  readonly forest: Forest;
  t = 0;
  grams = 0;
  readonly basket: Spawn[] = [];
  readonly gone = new Set<number>();
  end: RunEnd | null = null;

  constructor(readonly seed: number) {
    this.forest = generateForest(seed);
  }

  get guide() {
    return this.forest.guide;
  }

  advance(seconds: number, inspecting: boolean) {
    if (this.end) return;
    this.t = Math.min(1, this.t + (seconds * (inspecting ? INSPECT_TIME_SCALE : 1)) / RUN_SECONDS);
    if (this.t >= 1) this.end = { reason: "night", spawn: null };
  }

  available(spawn: Spawn) {
    return spawn.emerge <= this.t && !this.gone.has(spawn.id);
  }

  pick(spawn: Spawn) {
    if (this.end || !this.available(spawn)) return null;
    this.gone.add(spawn.id);
    if (spawn.deadly) {
      this.end = { reason: "deadly", spawn };
      return this.end;
    }
    this.basket.push(spawn);
    this.grams += spawn.grams;
    return null;
  }

  get banked() {
    if (!this.end) return 0;
    if (this.end.reason === "deadly") return 0;
    if (this.end.reason === "night") return Math.floor(this.grams * NIGHT_KEEPS);
    return this.grams;
  }

  goHome() {
    if (!this.end) this.end = { reason: "home", spawn: null };
  }
}
