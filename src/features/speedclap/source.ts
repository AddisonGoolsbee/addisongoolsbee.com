import { createEffect, createRoot, on } from "solid-js";
import { highFivePress, myHighFives } from "../../secrets/spots/highfives";

export const SPEED_CLAPPER_AT = 1600;

export const speedClapperUnlocked = () => myHighFives() >= SPEED_CLAPPER_AT;

export const onClap = (fn: (at: number) => void) =>
  createRoot((dispose) => {
    createEffect(on(highFivePress, () => fn(performance.now()), { defer: true }));
    return dispose;
  });
