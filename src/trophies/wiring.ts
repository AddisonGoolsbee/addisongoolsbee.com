import { createEffect, createRoot } from "solid-js";
import { pocket } from "../pocket";
import { myHighFives } from "../secrets/spots/highfives";
import { awardTrophy } from ".";
import { BEAT_THE_RECORD, LAST_SECRET, reachedTenMillion } from "./gates";

export const onBeatTheRecord = () => awardTrophy("faster-than-addison");

window.addEventListener(BEAT_THE_RECORD, onBeatTheRecord);

createRoot(() =>
  createEffect(() => {
    if (reachedTenMillion(myHighFives())) awardTrophy("ten-million");
  }),
);

if (pocket.found(LAST_SECRET)) awardTrophy("last-secret");
pocket.on("discover", ({ id }) => {
  if (id === LAST_SECRET) awardTrophy("last-secret");
});
