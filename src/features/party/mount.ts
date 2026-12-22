import { createEffect, createRoot, createSignal } from "solid-js";
import { startConfetti } from "./confetti";
import { readLook } from "./fromLook";
import { LEAVE_SECONDS } from "./timeline";
import type { Look, PartyInput } from "../../secrets/look";
import type { PartyGpu, PartyHandle, PartyProbe } from "./scene";

export interface PartyStage {
  back: HTMLCanvasElement;
  front: HTMLCanvasElement;
  gpu?: PartyGpu;
  dispose(): void;
}

export function createPartyStage(): PartyStage {
  const back = document.createElement("canvas");
  back.dataset.testid = "party-back";
  back.setAttribute("aria-hidden", "true");
  back.className = "absolute inset-0 w-full h-full pointer-events-none z-[200]";
  const front = document.createElement("canvas");
  front.dataset.testid = "party-front";
  front.setAttribute("aria-hidden", "true");
  front.className = "fixed inset-0 w-full h-full pointer-events-none z-[560]";
  const stage: PartyStage = { back, front, dispose: () => stage.gpu?.dispose() };
  return stage;
}

export interface PartyMount {
  leave(done: () => void): void;
  dispose(): void;
}

type DevProbe = PartyProbe & {
  demo(id: string, on?: boolean): Promise<void>;
  look(patch: Partial<Look> | null): void;
  found(ids: string[]): void;
  sprinkles(): number;
};

declare global {
  interface Window {
    __party?: DevProbe;
  }
}

export default function mountParty(host: HTMLElement, o: PartyInput, stage: PartyStage): PartyMount {
  const { back, front } = stage;
  const sprinkles = document.createElement("canvas");
  sprinkles.dataset.testid = "party-confetti";
  sprinkles.setAttribute("aria-hidden", "true");
  sprinkles.className = "fixed inset-0 w-full h-full pointer-events-none z-[499] transition-opacity duration-500";
  host.append(back, sprinkles, front);

  const [patch, setPatch] = createSignal<Partial<Look> | null>(null);
  const [extraFound, setExtraFound] = createSignal<ReadonlySet<string> | null>(null);
  const look = () => {
    const p = patch();
    return p ? { ...o.look(), ...p } : o.look();
  };
  const found = () => extraFound() ?? o.found();

  const confetti = startConfetti(sprinkles, () => look().particles);
  let handle: PartyHandle | undefined;
  let gone = false;
  const demos = new Map<string, () => void>();
  let disposeRoot = () => {};
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  void import("./scene").then(async ({ createPartyGpu, startParty }) => {
    if (gone) return;
    const party = startParty({ gpu: (stage.gpu ??= createPartyGpu(back, front)), plane: () => document.querySelector<HTMLElement>("[data-party-plane]"), reduced });
    handle = party;
    createRoot((dispose) => {
      disposeRoot = dispose;
      createEffect(() => party.setLook(readLook(look(), found())));
    });
    if (!import.meta.env.DEV) return;
    const [{ DEMOS }, { addPartyFeature }] = await Promise.all([import("./demos"), import("./slots")]);
    if (gone) return;
    const demo = async (id: string, on = true) => {
      demos.get(id)?.();
      demos.delete(id);
      if (on) demos.set(id, addPartyFeature(DEMOS[id]));
    };
    for (const id of new URLSearchParams(location.search).get("party-demo")?.split(",").filter((id) => id in DEMOS) ?? []) await demo(id);
    window.__party = Object.assign(party.probe, {
      demo,
      look: (p: Partial<Look> | null) => setPatch(p),
      found: (ids: string[]) => setExtraFound(new Set(ids)),
      sprinkles: () => confetti.count(),
    });
  });

  let leaving = 0;
  const dispose = () => {
    gone = true;
    clearTimeout(leaving);
    confetti.dispose();
    disposeRoot();
    for (const off of demos.values()) off();
    handle?.dispose();
    back.remove();
    sprinkles.remove();
    front.remove();
    if (import.meta.env.DEV) delete window.__party;
  };

  return {
    leave(done) {
      if (gone || leaving) return;
      confetti.stop();
      if (!handle) return done();
      handle.leave();
      sprinkles.style.opacity = "0";
      leaving = window.setTimeout(done, LEAVE_SECONDS * 1000);
    },
    dispose,
  };
}
