import { createEffect, createRoot, on } from "solid-js";
import { snapshot } from "../../pocket/live";
import { handClapAt, stepId } from "../../secrets/spots/highfives";
import { BEAT_THE_RECORD } from "../../trophies/gates";

const RUNG = stepId(1600);

export const speedClapperUnlocked = () => snapshot().found.includes(RUNG);

export const beatTheRecord = () => window.dispatchEvent(new Event(BEAT_THE_RECORD));

export const onClap = (fn: (at: number) => void) =>
  createRoot((dispose) => {
    createEffect(on(handClapAt, fn, { defer: true }));
    return dispose;
  });
