import { createRng, hashSeed } from "../../../../vendor/chipstack/lib/rng";
import { evaluate, LINE_COUNT, REEL_WEIGHTS, ROWS, SYMBOLS, type Grid, type SymbolId } from "../../../../vendor/chipstack/slots/config";
import type { Glyph } from "../../casino/glyphs";

export const FACE: Record<SymbolId, Glyph> = {
  WILD: "portal",
  SEVEN: "planet",
  DIAMOND: "crystal",
  BAR: "rocket",
  BELL: "moon",
  STAR: "comet",
  CLOVER: "satellite",
  CHERRY: "saucer",
};

export const STRIPS: SymbolId[][] = REEL_WEIGHTS.map((weights, r) =>
  createRng(hashSeed(`reelstop-${r}`)).shuffle(SYMBOLS.flatMap((s, i) => Array<SymbolId>(Math.max(1, Math.round(weights[i] / 3))).fill(s))),
);

export const at = (strip: SymbolId[], i: number) => strip[((i % strip.length) + strip.length) % strip.length];

export const view = (stops: number[]): Grid => stops.map((pos, r) => Array.from({ length: ROWS }, (_, row) => at(STRIPS[r], pos + row)));

export function score(stops: number[], bet: number) {
  const wins = evaluate(view(stops));
  return { wins, gross: Math.floor((wins.reduce((s, w) => s + w.amount, 0) * bet) / LINE_COUNT) };
}
