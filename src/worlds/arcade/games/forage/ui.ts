import { createStore } from "solid-js/store";
import type { Guide } from "./guide";
import type { RunEnd } from "./run";

export type Phase = "guide" | "play" | "over";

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
  guideOpen: boolean;
  confirmHome: boolean;
  paused: boolean;
  end: RunEnd | null;
  banked: number;
  culprit: string | null;
  best: number;
  newBest: boolean;
  muted: boolean;
  gain: Gain | null;
  toast: string | null;
  touch: boolean;
  reduced: boolean;
  narrow: boolean;
}

export interface Actions {
  enter(): void;
  toggleGuide(): void;
  askHome(): void;
  cancelHome(): void;
  goHome(): void;
  pause(): void;
  resume(): void;
  again(same: boolean): void;
  exit(): void;
  toggleMute(): void;
}

export const createUi = (touch: boolean, reduced: boolean) =>
  createStore<UiState>({
    phase: "guide",
    seed: 0,
    guide: null,
    thumbs: {},
    grams: 0,
    count: 0,
    t: 0,
    guideOpen: false,
    confirmHome: false,
    paused: false,
    end: null,
    banked: 0,
    culprit: null,
    best: 0,
    newBest: false,
    muted: false,
    gain: null,
    toast: null,
    touch,
    reduced,
    narrow: false,
  });
