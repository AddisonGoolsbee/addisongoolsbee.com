import { createEffect, lazy, on, onCleanup, onMount, Show } from "solid-js";
import { MAX_RECURSION, partyModeActive, recursionLevel } from "../../utils/state";
import { currentLooks, hideMoves, look, showMoves, type Move } from "../look";
import { unseal } from "../places";
import { phoneFlip } from "./flip";
import { selectGreeting } from "./greeting";
import { pageZoom } from "./zoom";
import { altMode } from "./alt";
import QrPeek from "./QrPeek";
import Soup from "./Soup";
import Bell from "./Bell";
import { honk } from "../honk";
import { startTune, stopTune } from "../tune";
import { twoMoons } from "./twoMoons";
import { rareReload } from "./reload";
import { shortcuts } from "./shortcuts";
import { screenshots } from "./screenshot";
import { blurbStart } from "../../utils/state";
import { GREETING } from "../../components/Blurb";
import { snapshot } from "../../pocket/live";

const Gnome = lazy(() => import("./Gnome"));
const Blob = lazy(() => import("./Blob"));
const Trail = lazy(() => import("./Trail"));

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
  onMount(() => onCleanup(twoMoons()));
  onMount(() => onCleanup(shortcuts(() => (blurbStart() ?? "").length - ((blurbStart() ?? "").startsWith(GREETING) ? GREETING.length : 0))));
  onMount(() => onCleanup(screenshots()));
  onMount(() => {
    const press = (e: PointerEvent) => {
      if (look().persona.turn && (e.target as Element | null)?.closest?.("img[data-turned]")) honk();
    };
    window.addEventListener("pointerdown", press);
    onCleanup(() => window.removeEventListener("pointerdown", press));
  });
  createEffect(() => {
    const p = look().persona;
    const own = currentLooks().persona.findLast((e) => e.data.sound !== undefined);
    if (!p.sound || own?.data.portrait !== p.portrait) return;
    startTune("persona");
    onCleanup(() => stopTune("persona"));
  });
  createEffect(() => currentLooks().persona.some((e) => e.id === "mad") && void import("./cast").then((m) => m.watchMad()));
  createEffect(
    on(recursionLevel, (level) => {
      if (level >= MAX_RECURSION) void deep().then(showMoves);
      else if (look().persona.id === "deep") hideMoves([{ channel: "persona", id: "deep", data: {} }]);
    }),
  );
  return (
    <>
      <QrPeek image={props.image} />
      <Soup image={props.image} />
      <Bell />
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
