import { sfx } from "../../engine/sound";
import { createSignal } from "solid-js";

export interface PortraitSwap {
  finish(): Promise<void>;
}

export interface PortraitHandle {
  beginSwap(src: string): PortraitSwap;
  fling(x: number, y: number): void;
  nudge(): void;
}

const PREPARE_AT = 3;
const REVEAL_AT = 10;
const RESTORE_AT = 20;

let handle: PortraitHandle | null = null;
let presses = 0;
const [prepared, setPrepared] = createSignal(false);
const [burst, setBurst] = createSignal(false);
const [explosion, setExplosion] = createSignal<{ x: number; y: number; size: number } | null>(null);

export const portraitPrepared = prepared;
export const portraitBurst = burst;
export const highFiveExplosion = explosion;
export const explodePortrait = (x: number, y: number, size: number) => setExplosion({ x, y, size });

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
  setBurst(false);
  setPrepared(false);
}

export function highFivePortrait(x: number, y: number) {
  presses++;
  if (presses === RESTORE_AT) {
    if (handle) sfx("view.reset");
    return resetPortrait();
  }
  if (presses === PREPARE_AT) setPrepared(true);
  if (presses !== REVEAL_AT) {
    handle?.fling(x, y);
    return false;
  }
  setBurst(true);
  return true;
}
