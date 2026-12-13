import { createMemo, createRoot } from "solid-js";
import { pocket } from "../pocket";
import { snapshot } from "../pocket/live";
import { HIDEOUTS, type HideoutId } from "../features/party/hideouts";
import type { ItemDef } from "../pocket/types";
import type { PartyExtra } from "./look";

const disco = { shape: "gem", color: "#ff4d6d", accent: "#ffcf3f" } as const;

export const EXTRAS: Record<PartyExtra, ItemDef> = {
  "disco-name": { id: "disco-name", name: "Disco Name", blurb: "Three styles at once. The name wants a ceiling.", model: disco },
  "two-moons": { id: "two-moons", name: "Two Moons", blurb: "One moon, two windows, one throw.", model: { shape: "orb", color: "#d8dcf0", accent: "#9aa3c7" } },
  "loose-logo": { id: "loose-logo", name: "Loose Logo", blurb: "Held long enough, it came off.", model: { shape: "box", color: "#ffcf3f", accent: "#1b1836" } },
  satellite: { id: "satellite", name: "Satellite", blurb: "Three laps round the moon and something followed you home.", model: { shape: "orb", color: "#b9c2ff", accent: "#fff5dc" } },
};

const HIDEOUT_NAMES: Record<HideoutId, [string, string]> = {
  "odd-ball": ["Odd One Out", "One of these is not like the others."],
  juggle: ["Juggler", "Four in the air without a drop."],
  combo: ["Bookends", "Odd, anything, odd."],
  eye: ["Eye of the Storm", "You clicked the calm middle of the vortex."],
  catch: ["Caught One", "It broke out toward you and you hit it back."],
  encore: ["Encore", "The party went round three times and you stayed."],
  mirror: ["Mirror Ball", "You knocked one into the disco ball and it rang."],
  header: ["Header", "Three off his head and none on the floor."],
};

export const hideoutUnlock = (id: HideoutId) => `party:${id}`;

pocket.register({
  unlocks: [
    ...Object.values(EXTRAS),
    { id: "jukebox", name: "Jukebox", blurb: "Two songs. One of them is for looking at.", model: { shape: "box", color: "#ff4d6d", accent: "#ffcf3f" } },
    { id: "party-blob", name: "The Blob", blurb: "It only comes out at parties.", model: { shape: "orb", color: "#ff9ad5", accent: "#7b5cff" } },
    { id: "the-last-secret", name: "The Last Secret", blurb: "Everything, then one more thing.", model: { shape: "gem", color: "#ffcf3f", accent: "#ff4d6d" } },
    { id: "all-at-once", name: "All of It", blurb: "Every filter and every name style at once. Something new came out.", model: disco },
    ...HIDEOUTS.map((id) => ({ id: hideoutUnlock(id), name: HIDEOUT_NAMES[id][0], blurb: HIDEOUT_NAMES[id][1], model: disco })),
  ],
});

export const found = createRoot(() => createMemo<ReadonlySet<string>>(() => new Set(snapshot().found)));
