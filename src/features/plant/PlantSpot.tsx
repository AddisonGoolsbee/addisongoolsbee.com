import { createEffect, createSignal, lazy, on, Show } from "solid-js";
import { myHighFives, readHighFives } from "../../secrets/spots/highfives";
import { showSecretMessage } from "../../utils/handlers";
import { PLANT_AT } from "./model";
import { plantUnlocked } from "./unlocked";

const ClappyPlant = lazy(() => import("./ClappyPlant"));

export default function PlantSpot(props: { page?: HTMLElement }) {
  readHighFives();
  const [fresh, setFresh] = createSignal(false);
  createEffect(
    on(myHighFives, (n, prev) => {
      if (prev === undefined || prev >= PLANT_AT || n < PLANT_AT) return;
      setFresh(true);
      queueMicrotask(() => showSecretMessage("You got the Clappy Plant", 4000));
    }),
  );
  return (
    <Show when={plantUnlocked()}>
      <ClappyPlant fresh={fresh()} page={props.page} />
    </Show>
  );
}
