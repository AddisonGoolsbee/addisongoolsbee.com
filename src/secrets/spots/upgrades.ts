import { createSignal } from "solid-js";
import { pocket } from "../../pocket";
import { snapshot } from "../../pocket/live";
import { mittensOn } from "../../features/neighbor/live";

// TODO: hide the clap rings in the world, see ~/packages/addisongoolsbee-notes/clap-upgrades-todo.md
export const CLAP_RINGS = ["clap-ring-brass", "clap-ring-silver", "clap-ring-gold"] as const;
export const AUTO_CLAPPER = "auto-clapper";
const AUTO_STORE = "high-fives-auto";
const MUTE_STORE = "high-fives-mute";

const ring = (id: string, name: string, color: string) => ({ id, name, blurb: "Every high five counts ten times over.", model: { shape: "ring", color, accent: "#fff5dc" } as const });
pocket.register({
  items: [
    ring(CLAP_RINGS[0], "Brass Clap Ring", "#c9953a"),
    ring(CLAP_RINGS[1], "Silver Clap Ring", "#d8dde6"),
    ring(CLAP_RINGS[2], "Gold Clap Ring", "#ffcf3f"),
    { id: AUTO_CLAPPER, name: "Auto Clapper", blurb: "Claps seven times a second, but never quite reaches the next thing.", model: { shape: "disc", color: "#ffcf3f", accent: "#115e59" } },
  ],
});

export const multiplier = () => 10 ** (CLAP_RINGS.filter((id) => snapshot().items.includes(id)).length + (mittensOn() ? 1 : 0));
export const hasAutoClapper = () => snapshot().items.includes(AUTO_CLAPPER);

const [autoSwitch, setAutoSwitchSignal] = createSignal(localStorage.getItem(AUTO_STORE) === "on");
const [muteSwitch, setMuteSignal] = createSignal(localStorage.getItem(MUTE_STORE) === "on");

const keep = (key: string, on: boolean) => (on ? localStorage.setItem(key, "on") : localStorage.removeItem(key));

export function setAutoClapping(on: boolean) {
  keep(AUTO_STORE, on);
  setAutoSwitchSignal(on);
}

export function setMuted(on: boolean) {
  keep(MUTE_STORE, on);
  setMuteSignal(on);
}

window.addEventListener("storage", (e) => {
  if (e.key === AUTO_STORE || e.key === null) setAutoSwitchSignal(localStorage.getItem(AUTO_STORE) === "on");
  if (e.key === MUTE_STORE || e.key === null) setMuteSignal(localStorage.getItem(MUTE_STORE) === "on");
});

export const autoClapping = () => hasAutoClapper() && autoSwitch();
export const muted = () => hasAutoClapper() && muteSwitch();
export const hushed = () => muted() || mittensOn();
