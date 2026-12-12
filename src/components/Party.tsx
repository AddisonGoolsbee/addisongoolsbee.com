import { onCleanup, onMount } from "solid-js";
import mountParty from "../features/party/mount";
import { nothingFound, stateLook } from "../features/party/stateLook";

const Party = () => {
  let host!: HTMLDivElement;
  onMount(() => onCleanup(mountParty(host, { look: stateLook, found: nothingFound })));
  return <div ref={host} id="party-container" data-testid="party-container" class="absolute inset-0 overflow-hidden pointer-events-none" />;
};

export default Party;
