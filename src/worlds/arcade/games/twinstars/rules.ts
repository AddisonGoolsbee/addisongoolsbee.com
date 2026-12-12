import type { Rng } from "../../../../vendor/chipstack/lib/rng";
import { GLYPHS, type Glyph } from "../../casino/glyphs";

export const COLS = 6;
export const ROWS = 3;
export const MOVES = 14;
export const PAYS: Record<number, number> = { 9: 3, 8: 2, 7: 1 };

export const layout = (rng: Rng): Glyph[] => rng.shuffle([...GLYPHS, ...GLYPHS]);

export const payout = (pairs: number, bet: number) => bet * (PAYS[pairs] ?? 0);
