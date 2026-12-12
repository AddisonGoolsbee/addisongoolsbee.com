import { createEffect, lazy, on, onCleanup, onMount, Show } from "solid-js";
import { recursionLevel } from "../../utils/state";
import { hideMoves, look, showMoves, type Move } from "../look";
import { unseal } from "../places";
import { phoneFlip } from "./flip";
import { selectGreeting } from "./greeting";
import { pageZoom } from "./zoom";
import Props from "./Props";

const Gnome = lazy(() => import("./Gnome"));
const Trail = lazy(() => import("./Trail"));

export const MAX_RECURSION = 10;

const deep = async (): Promise<Move[]> => {
  const { name, blurb } = JSON.parse(await unseal("deep")) as { name: string; blurb: string };
  return [{ channel: "persona", id: "deep", data: { name, blurb } }];
};

export default function HomeSpots(props: { image?: HTMLImageElement }) {
  onMount(() => onCleanup(selectGreeting()));
  onMount(() => onCleanup(phoneFlip()));
  onMount(() => onCleanup(pageZoom()));
  createEffect(
    on(recursionLevel, (level) => {
      if (level >= MAX_RECURSION) void deep().then(showMoves);
      else if (look().persona.id === "deep") hideMoves([{ channel: "persona", id: "deep", data: {} }]);
    }),
  );
  return (
    <>
      <Props image={props.image} />
      <Show when={look().marks.includes("gnome")}>
        <Gnome />
      </Show>
      <Show when={look().marks.includes("trail")}>
        <Trail />
      </Show>
    </>
  );
}
