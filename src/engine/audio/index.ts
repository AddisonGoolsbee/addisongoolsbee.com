import { audioHeld, followMute, freshWorld, holdWorld, muted, setMuted, siteAudio, unlockAudio, type SiteAudio } from "./context";

import { place, type Ear, type XYZ } from "./space";

export { audioHeld, followMute, muted, setMuted, type SiteAudio };
export { hear, type Ear, type XYZ } from "./space";

let users = 0;

export function acquireAudio(o: { activation?: boolean } = {}) {
  users++;
  if (o.activation && navigator.userActivation?.isActive) unlockAudio();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (--users === 0) freshWorld();
  };
}

export const sharedAudio = (): SiteAudio | null => siteAudio();

let ear: (() => Ear) | null = null;
export const placeSound = (into: AudioNode, at?: XYZ, near?: number, far?: number) => place(into.context, into, ear?.() ?? null, at, near, far);

export const holdAudio = holdWorld;

export function createWorldAudio(o: { activation?: boolean } = {}) {
  const release = acquireAudio(o);
  const held = new Map<string, () => void>();
  const hold = (reason: string, on: boolean) => {
    if (on && !held.has(reason)) held.set(reason, holdAudio());
    if (!on) {
      held.get(reason)?.();
      held.delete(reason);
    }
  };
  let mine: (() => Ear) | null = null;
  return {
    get ctx() {
      return sharedAudio();
    },
    listen(source: () => Ear) {
      ear = mine = source;
    },
    place: placeSound,
    hold,
    dispose() {
      for (const r of [...held.keys()]) hold(r, false);
      if (ear === mine) ear = null;
      release();
    },
  };
}
