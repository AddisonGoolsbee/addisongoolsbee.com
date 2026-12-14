import { createEffect, createRoot, createSignal, on } from "solid-js";
import { pocket } from "../../pocket";
import { hasKey } from "../../secrets/keys";
import { stepId } from "../../secrets/spots/highfives";

export const PARTY_RUNG = stepId(400);

const [rung, setRung] = createSignal(pocket.found(PARTY_RUNG));
pocket.on("change", () => setRung(pocket.found(PARTY_RUNG)));

export const partyUnlocked = rung;
export const partyTab = () => hasKey("party") || partyUnlocked();

const [arrived, setArrived] = createSignal(false);
export const partyTabArrived = arrived;
export const partyTabSettled = () => setArrived(false);

createRoot(() =>
  createEffect(
    on(
      partyUnlocked,
      (now, was) => {
        if (!now || was || hasKey("party")) return;
        setArrived(true);
      },
      { defer: true },
    ),
  ),
);
