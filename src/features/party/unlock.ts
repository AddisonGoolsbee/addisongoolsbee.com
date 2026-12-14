import { createEffect, createRoot, createSignal, on } from "solid-js";
import { hasKey } from "../../secrets/keys";
import { RESET_EVENT } from "../../secrets/resetEvent";
import { myHighFives, readHighFives } from "../../secrets/spots/highfives";
import { showSecretMessage } from "../../utils/handlers";

export const PARTY_HIGH_FIVES = 400;
export const partyUnlocked = () => myHighFives() >= PARTY_HIGH_FIVES;
export const partyTab = () => hasKey("party") || partyUnlocked();

const [arrived, setArrived] = createSignal(false);
export const partyTabArrived = arrived;
export const partyTabSettled = () => setArrived(false);

readHighFives();
window.addEventListener(RESET_EVENT, () => readHighFives());

createRoot(() =>
  createEffect(
    on(
      partyUnlocked,
      (now, was) => {
        if (!now || was || hasKey("party")) return;
        showSecretMessage("Party mode unlocked");
        setArrived(true);
      },
      { defer: true },
    ),
  ),
);
