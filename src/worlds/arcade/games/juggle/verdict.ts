import type { Miss } from "./engine";

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const seconds = (s: number) => `${s.toFixed(2)} s`;
const handName = (miss: Miss) => (miss.hand ? "Right" : "Left");

export function missText(miss: Miss) {
  if (miss.early !== null) return `${handName(miss)} hand grabbed ${seconds(miss.early)} early`;
  if (miss.late !== null) return `${handName(miss)} hand pressed ${seconds(miss.late)} late`;
  return `${handName(miss)} hand never reached for it`;
}

export interface Bar {
  windowFrom: number;
  windowTo: number;
  landing: number;
  press: number | null;
}

export function timingBar(miss: Miss): Bar {
  const offset = miss.early !== null ? -miss.early : miss.late;
  const span = Math.max(0.6, Math.abs(offset ?? 0) * 1.15, miss.window.early * 1.6, miss.window.late * 1.6);
  const at = (t: number) => 0.5 + t / (2 * span);
  return {
    windowFrom: at(-miss.window.early),
    windowTo: at(miss.window.late),
    landing: 0.5,
    press: offset === null ? null : at(offset),
  };
}
