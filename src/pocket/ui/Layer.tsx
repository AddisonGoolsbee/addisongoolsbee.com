import { createEffect, createResource, lazy, onCleanup, Show } from "solid-js";
import { pocket } from "..";
import { loadChain, opened, reveals, setReveals, setUniverse, snapshot, universe } from "../live";
import Effects from "./Effects";
import css from "./layer.css?inline";
import Panel from "./Panel";
import Reveal from "./Reveal";
import { closeAudio } from "./sound";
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
    const next = reveals()[0];
    if (!m || next === undefined) return;
    if (next === m.PAYOFF) setUniverse(true);
    if (next === m.PAYOFF || !pocket.item(next)) setReveals((q) => q.slice(1));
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
            <Show when={!universe() && pocket.item(reveals()[0] ?? "") && reveals()[0] !== m().PAYOFF && reveals()[0]} keyed>
              {(id) => <Reveal id={id} />}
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
