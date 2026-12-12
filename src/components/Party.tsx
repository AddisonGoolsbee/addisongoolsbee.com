import { onCleanup, onMount } from "solid-js";
import mountParty from "../features/party/mount";
import { addCombo, HIDEOUTS, onHideout } from "../features/party/hideouts";
import { pocket } from "../pocket";
import { found, hideoutUnlock } from "../secrets/extras";
import { look } from "../secrets/look";

const Party = () => {
  let host!: HTMLDivElement;
  onMount(() => {
    const offs = [
      addCombo({ id: "bookends", steps: [{ odd: true }, { odd: false }, { odd: true }] }),
      ...HIDEOUTS.map((id) => onHideout(id, (e) => (id !== "combo" || e.detail === "bookends") && pocket.unlock(hideoutUnlock(id)))),
      mountParty(host, { look, found }),
    ];
    onCleanup(() => offs.forEach((off) => off()));
  });
  return <div ref={host} id="party-container" data-testid="party-container" class="absolute inset-0 overflow-hidden pointer-events-none" />;
};

export default Party;
