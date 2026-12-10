import { createStore } from "solid-js/store";
import type { Spawn } from "./forest";
import type { Guide } from "./guide";
import type { PressResult } from "./inspect";
import type { RunEnd } from "./run";

export type Phase = "title" | "guide" | "play" | "inspect" | "over";

export interface Toast {
  id: number;
  text: string;
}

export interface Gain {
  id: number;
  grams: number;
  name: string;
}

export interface UiState {
  phase: Phase;
  seed: number;
  guide: Guide | null;
  thumbs: Record<string, string>;
  grams: number;
  count: number;
  t: number;
  near: boolean;
  moved: boolean;
  guideOpen: boolean;
  confirmHome: boolean;
  paused: boolean;
  spawn: Spawn | null;
  underside: boolean;
  seenUnder: boolean;
  press: PressResult | null;
  closing: boolean;
  end: RunEnd | null;
  banked: number;
  culprit: string | null;
  best: number;
  newBest: boolean;
  muted: boolean;
  toast: Toast | null;
  gain: Gain | null;
  touch: boolean;
  reduced: boolean;
  narrow: boolean;
}

export interface Actions {
  begin(): void;
  enter(): void;
  toggleGuide(): void;
  askHome(): void;
  cancelHome(): void;
  goHome(): void;
  pause(): void;
  resume(): void;
  turnOver(): void;
  press(): void;
  pick(): void;
  leave(): void;
  again(same: boolean): void;
  exit(): void;
  toggleMute(): void;
  stage(el: HTMLElement): void;
}

export const createUi = (touch: boolean, reduced: boolean) =>
  createStore<UiState>({
    phase: "title",
    seed: 0,
    guide: null,
    thumbs: {},
    grams: 0,
    count: 0,
    t: 0,
    near: false,
    moved: false,
    guideOpen: false,
    confirmHome: false,
    paused: false,
    spawn: null,
    underside: false,
    seenUnder: false,
    press: null,
    closing: false,
    end: null,
    banked: 0,
    culprit: null,
    best: 0,
    newBest: false,
    muted: false,
    toast: null,
    gain: null,
    touch,
    reduced,
    narrow: false,
  });
