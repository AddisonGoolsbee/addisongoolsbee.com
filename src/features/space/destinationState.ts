import { createSignal } from "solid-js";
import type { EdgeId } from "../../engine/portals";
import { keys, type Key } from "../../secrets/keys";
import { trophyCount } from "../../trophies";
import { ARCADE_OPEN } from "../../utils/arcadeOpen";

export type DestinationId = "moon" | "ring" | "berry";

export interface Destination {
  id: DestinationId;
  href: string;
  title: string;
  glow: string;
  core: string;
  lock?: boolean;
  knocks?: number;
}

export const DESTINATIONS: Destination[] = [
  { id: "moon", href: "/moon", title: "Moon", glow: "#fff1c9", core: "#c9bb94", lock: true, knocks: 4 },
  { id: "ring", href: "/projects", title: "Projects", glow: "#a8f0dd", core: "#1d9a8f" },
  { id: "berry", href: "/arcade", title: "Arcade", glow: "#c4a3ff", core: "#5e33a8", lock: true },
];

export interface Target {
  href: string;
  title: string;
  edge: EdgeId;
}

export const targetOf = (d: Destination): Target =>
  d.id === "ring" && trophyCount() > 0 ? { href: "/trophies", title: "Trophy room", edge: "home-hall" } : { href: d.href, title: d.title, edge: `home-${d.id}` };

export const DESTINATION_KEY: Record<DestinationId, Key> = { moon: "moon", ring: "projects", berry: "arcade" };
export const unlocked = (id: DestinationId) => keys().has(DESTINATION_KEY[id]) || (id === "berry" && ARCADE_OPEN) || (id === "ring" && trophyCount() > 0);

export interface Body {
  el: HTMLElement;
  reach: number;
}

const [bodies, setBodies] = createSignal<Partial<Record<DestinationId, Body>>>({});
export const [tapped, setTapped] = createSignal<DestinationId | null>(null);
export const [departure, setDeparture] = createSignal<DestinationId | null>(null);
export const [knocked, setKnocked] = createSignal<DestinationId | null>(null);
export const [knocks, setKnocks] = createSignal<Partial<Record<DestinationId, number>>>({});

export { bodies };

export function addBody(id: DestinationId, body: Body) {
  setBodies((all) => ({ ...all, [id]: body }));
  return () =>
    setBodies((all) => {
      const { [id]: _, ...rest } = all;
      return rest;
    });
}

export const TAP_WINDOW = 400;
let waiting = 0;
let lastTap = -Infinity;
let streak = 0;

export function holdTap() {
  clearTimeout(waiting);
  waiting = 0;
}

export function tap(id: DestinationId, at: number) {
  holdTap();
  streak = at - lastTap < TAP_WINDOW ? streak + 1 : 1;
  lastTap = at;
  setTapped(id);
  if (DESTINATIONS.find((d) => d.id === id)!.knocks) return void setKnocked(id);
  if (streak > 1) return;
  waiting = window.setTimeout(() => {
    waiting = 0;
    setDeparture(id);
  }, TAP_WINDOW);
}

export function forgetTaps() {
  holdTap();
  lastTap = -Infinity;
  streak = 0;
  setTapped(null);
  setDeparture(null);
  setKnocked(null);
  setKnocks({});
}
