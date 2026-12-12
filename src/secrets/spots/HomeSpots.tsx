import { createEffect, lazy, on, onCleanup, onMount, Show } from "solid-js";
import { partyModeActive, recursionLevel } from "../../utils/state";
import { currentLooks, hideMoves, look, showMoves, type Move } from "../look";
import { unseal } from "../places";
import { phoneFlip } from "./flip";
import { selectGreeting } from "./greeting";
import { pageZoom } from "./zoom";
import { altMode } from "./alt";
import Props from "./Props";
import QrPeek from "./QrPeek";
import Soup from "./Soup";
import { rareReload } from "./reload";
import { snapshot } from "../../pocket/live";

const Gnome = lazy(() => import("./Gnome"));
const Jukebox = lazy(() => import("./Jukebox"));
const Blob = lazy(() => import("./Blob"));
const Trail = lazy(() => import("./Trail"));

export const MAX_RECURSION = 10;

const deep = async (): Promise<Move[]> => {
  const { name, blurb } = JSON.parse(await unseal("deep")) as { name: string; blurb: string };
  return [{ channel: "persona", id: "deep", data: { name, blurb } }];
};

export default function HomeSpots(props: { image?: HTMLImageElement }) {
  rareReload();
  onMount(() => onCleanup(selectGreeting()));
  onMount(() => onCleanup(phoneFlip()));
  onMount(() => onCleanup(pageZoom()));
  onMount(() => onCleanup(altMode()));
  createEffect(() => currentLooks().persona.some((e) => e.id === "mad") && void import("./cast").then((m) => m.watchMad()));
  createEffect(
    on(recursionLevel, (level) => {
      if (level >= MAX_RECURSION) void deep().then(showMoves);
      else if (look().persona.id === "deep") hideMoves([{ channel: "persona", id: "deep", data: {} }]);
    }),
  );
  return (
    <>
      <Props image={props.image} />
      <QrPeek image={props.image} />
      <Soup image={props.image} />
      <Show when={snapshot().found.includes("jukebox")}>
        <Jukebox />
      </Show>
      <Show when={partyModeActive() && snapshot().found.includes("party-blob")}>
        <Blob />
      </Show>
      <Show when={look().marks.includes("gnome")}>
        <Gnome />
      </Show>
      <Show when={look().marks.includes("trail")}>
        <Trail />
      </Show>
    </>
  );
}
