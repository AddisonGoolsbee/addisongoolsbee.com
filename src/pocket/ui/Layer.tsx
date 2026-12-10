import { createEffect, createResource, lazy, onCleanup, Show } from "solid-js";
import { pocket } from "..";
import { loadChain, opened, reveals, say, setPulse, setReveals, setUniverse, snapshot, universe } from "../live";
import Effects from "./Effects";
import css from "./layer.css?inline";
import Panel from "./Panel";
import { closeAudio, sounds } from "./sound";
import { setStageHost, thumb } from "./stage";

const Universe = lazy(() => import("../universe/Universe"));

export default function Layer() {
  const [chain] = createResource(loadChain);

  createEffect(() => {
    const held = snapshot().held;
    if (held && chain()) thumb(held);
  });

  createEffect(() => {
    const m = chain();
    const ids = reveals();
    if (!m || !ids.length) return;
    setReveals([]);
    if (ids.includes(m.PAYOFF)) setUniverse(true);
    const names = ids.filter((id) => id !== m.PAYOFF).map((id) => pocket.item(id)?.name).filter(Boolean);
    if (!names.length) return;
    sounds.reveal();
    setPulse((p) => p + 1);
    say(names.join(", "), 2200);
  });

  onCleanup(closeAudio);

  return (
    <div class="pk-layer" ref={setStageHost}>
      <style>{css}</style>
      <Show when={chain()}>
        {(m) => (
          <>
            <Effects />
            <Show when={opened()}>
              <Panel payoff={m().PAYOFF} />
            </Show>
            <Show when={universe()}>
              <Universe />
            </Show>
          </>
        )}
      </Show>
    </div>
  );
}
