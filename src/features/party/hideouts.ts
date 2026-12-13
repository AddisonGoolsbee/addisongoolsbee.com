import type { PaletteName } from "../../palette";
import type { ShapeKind, StageId } from "./slots";

export const HIDEOUTS = ["odd-ball", "juggle", "combo", "eye", "catch", "encore", "mirror", "header"] as const;
export type HideoutId = (typeof HIDEOUTS)[number];

export interface HideoutEvent {
  id: HideoutId;
  at: number;
  stage: StageId;
  level: number;
  detail?: string;
}

export interface BallMatch {
  shape?: ShapeKind;
  tint?: PaletteName;
  odd?: boolean;
}

export interface Combo {
  id: string;
  steps: readonly BallMatch[];
  within?: number;
}

export interface ClickedBall {
  shape: ShapeKind;
  tint: PaletteName;
  odd: boolean;
  at: number;
}

const handlers = new Map<HideoutId, Set<(e: HideoutEvent) => void>>();
const combos = new Map<string, Combo>();

export function onHideout(id: HideoutId, fn: (e: HideoutEvent) => void) {
  let set = handlers.get(id);
  if (!set) handlers.set(id, (set = new Set()));
  set.add(fn);
  return () => set!.delete(fn);
}

export function fireHideout(e: HideoutEvent) {
  for (const fn of handlers.get(e.id) ?? []) fn(e);
}

export function addCombo(combo: Combo) {
  combos.set(combo.id, combo);
  return () => {
    if (combos.get(combo.id) === combo) combos.delete(combo.id);
  };
}

const matches = (m: BallMatch, b: ClickedBall) =>
  (m.shape === undefined || m.shape === b.shape) && (m.tint === undefined || m.tint === b.tint) && (m.odd === undefined || m.odd === b.odd);

export function createRally(need = 3) {
  let heads = 0;
  let live = false;
  return {
    kick() {
      live = true;
    },
    touch(head: boolean) {
      if (!live) return false;
      if (!head) {
        live = false;
        heads = 0;
        return false;
      }
      if (++heads < need) return false;
      live = false;
      heads = 0;
      return true;
    },
  };
}

export function matchCombos(history: readonly ClickedBall[]): string[] {
  const hit: string[] = [];
  for (const c of combos.values()) {
    const n = c.steps.length;
    if (!n || history.length < n) continue;
    const tail = history.slice(-n);
    if (tail[n - 1].at - tail[0].at > (c.within ?? 8)) continue;
    if (c.steps.every((m, i) => matches(m, tail[i]))) hit.push(c.id);
  }
  return hit.sort();
}
