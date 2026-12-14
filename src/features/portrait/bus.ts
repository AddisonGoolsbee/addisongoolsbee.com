import { createSignal } from "solid-js";
import type { Wreck } from "./simulation";

export interface PortraitSwap {
  finish(): Promise<void>;
}

export interface PortraitHandle {
  beginSwap(src: string): PortraitSwap;
  blast(): void;
  nudge(): void;
}

const PREPARE_AT = 3;
const REVEAL_AT = 10;

let handle: PortraitHandle | null = null;
let presses = 0;
const [prepared, setPrepared] = createSignal(false);
const [burst, setBurst] = createSignal(false);
let wreck: Wreck | null = null;

export const portraitPrepared = prepared;
export const portraitBurst = burst;
export const keepWreck = (w: Wreck) => (wreck = w);
export const takeWreck = () => {
  const w = wreck;
  wreck = null;
  return w;
};

export function connectPortrait(h: PortraitHandle) {
  handle = h;
  return () => {
    if (handle === h) handle = null;
  };
}

export const beginPortraitSwap = (src: string) => handle?.beginSwap(src) ?? null;

export const nudgePortrait = () => handle?.nudge();

export function resetPortrait() {
  presses = 0;
  wreck = null;
  setBurst(false);
  setPrepared(false);
}

export function highFivePortrait() {
  presses++;
  if (presses === PREPARE_AT) setPrepared(true);
  if (presses !== REVEAL_AT) {
    handle?.blast();
    return false;
  }
  setBurst(true);
  return true;
}
