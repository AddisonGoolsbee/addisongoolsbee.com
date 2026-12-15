import { createEffect, createResource, lazy, Show } from "solid-js";
import { pocket } from "..";
import { queueFinds } from "../../utils/message";
import { loadChain, opened, reveals, setPulse, setReveals, setUniverse, snapshot, universe } from "../live";
import Effects from "./Effects";
import css from "./layer.css?inline";
import Panel from "./Panel";
import { sounds } from "./sound";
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
    const finds = ids.filter((id) => id !== m.PAYOFF).flatMap((id) => {
      const name = pocket.item(id)?.name;
      return name ? [{ id, name }] : [];
    });
    if (!finds.length) return;
    sounds.reveal();
    setPulse((p) => p + 1);
    queueFinds(finds, 2200);
  });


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
