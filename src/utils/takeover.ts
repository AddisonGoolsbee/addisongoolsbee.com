import { createEffect, createSignal, onCleanup, untrack } from "solid-js";

export type Takeover = "backstage" | "collapse" | "travel";

const [takeover, setTakeover] = createSignal<Takeover | null>(null);

export { takeover };

export const freeFor = (who: Takeover) => {
  const now = takeover();
  return now === null || now === who || now === "collapse";
};

export function holdTakeover(who: Takeover, active: () => boolean) {
  const release = () => untrack(takeover) === who && setTakeover(null);
  createEffect(() => (active() ? setTakeover(who) : release()));
  onCleanup(release);
}
