import { createEffect, createSignal, on, onCleanup, onMount, Show } from "solid-js";
import mountParty, { createPartyStage, type PartyStage } from "../features/party/mount";
import { addCombo, HIDEOUTS, onHideout } from "../features/party/hideouts";
import { pocket } from "../pocket";
import { found, hideoutUnlock } from "../secrets/extras";
import { look } from "../secrets/look";
import { partyModeActive } from "../utils/state";

const Run = (props: { stage: PartyStage; onGone: () => void }) => {
  let host!: HTMLDivElement;
  onMount(() => {
    const party = mountParty(host, { look, found }, props.stage);
    const offs = [
      addCombo({ id: "bookends", steps: [{ odd: true }, { odd: false }, { odd: true }] }),
      ...HIDEOUTS.map((id) => onHideout(id, (e) => (id !== "combo" || e.detail === "bookends") && pocket.unlock(hideoutUnlock(id)))),
      party.dispose,
    ];
    createEffect(on(partyModeActive, (active) => !active && party.leave(props.onGone), { defer: true }));
    onCleanup(() => offs.forEach((off) => off()));
  });
  return <div ref={host} id="party-container" data-testid="party-container" class="absolute inset-0 overflow-hidden pointer-events-none" />;
};

const [showing, setShowing] = createSignal(false);
export const partyShowing = showing;

const Party = () => {
  const stage = createPartyStage();
  onCleanup(stage.dispose);
  const [run, setRun] = createSignal(partyModeActive() ? 1 : 0);
  createEffect(on(partyModeActive, (active) => active && setRun((n) => n + 1), { defer: true }));
  createEffect(() => setShowing(run() > 0));
  onCleanup(() => setShowing(false));
  return (
    <Show when={run()} keyed>
      {(n) => <Run stage={stage} onGone={() => run() === n && setRun(0)} />}
    </Show>
  );
};

export default Party;
