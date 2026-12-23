import { createSignal } from "solid-js";
import { isTrophy, trophyOf, type TrophyId } from "./registry";
import { createTrophyStore, TROPHY_STORE } from "./store";
import { RESET_EVENT } from "../secrets/resetEvent";

export { TROPHIES, trophyOf, type Trophy, type TrophyId } from "./registry";

export const trophies = createTrophyStore(window.localStorage, isTrophy);

const [count, setCount] = createSignal(trophies.count());
export const trophyCount = count;
trophies.on(() => setCount(trophies.count()));

window.addEventListener("storage", (e) => {
  if (e.key === TROPHY_STORE || e.key === null) trophies.changed();
});
window.addEventListener(RESET_EVENT, () => trophies.changed());

let queue: Promise<void> = Promise.resolve();

export function awardTrophy(id: TrophyId) {
  if (!trophies.award(id)) return false;
  const trophy = trophyOf(id)!;
  queue = queue.then(() => import("./moment").then((m) => m.celebrate(trophy)));
  return true;
}

declare global {
  interface Window {
    __trophies?: { award(id: TrophyId): boolean; won(): string[]; reset(): void };
  }
}

if (import.meta.env.DEV)
  window.__trophies = {
    award: awardTrophy,
    won: () => trophies.won().map((w) => w.id),
    reset: () => trophies.reset(),
  };
