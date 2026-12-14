import { createSignal } from "solid-js";

export interface PortraitHandle {
  nudge(): void;
}

const PREPARE_AT = 3;
const REVEAL_AT = 10;

let handle: PortraitHandle | null = null;
let presses = 0;
const [prepared, setPrepared] = createSignal(false);
const [burst, setBurst] = createSignal(false);

export type PortraitMode = "particles" | "plain";
export const [portraitMode, setPortraitMode] = createSignal<PortraitMode>("plain");
export const portraitHidesImage = () => portraitMode() === "particles";
export const [portraitMoving, setPortraitMoving] = createSignal(false);
export const [portraitSwapping, setPortraitSwapping] = createSignal(false);

export const portraitPrepared = prepared;
export const portraitBurst = burst;

export function connectPortrait(h: PortraitHandle) {
  handle = h;
  return () => {
    if (handle === h) handle = null;
  };
}

export const nudgePortrait = () => handle?.nudge();

export function resetPortrait() {
  presses = 0;
  setBurst(false);
  setPrepared(false);
}

export function highFivePortrait() {
  presses++;
  if (presses === PREPARE_AT) setPrepared(true);
  if (presses !== REVEAL_AT) return false;
  setBurst(true);
  return true;
}
