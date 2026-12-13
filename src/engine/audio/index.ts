import { audioHeld, followMute, freshWorld, holdWorld, muted, setMuted, siteAudio, unlockAudio, type SiteAudio } from "./context";

export { audioHeld, followMute, muted, setMuted, type SiteAudio };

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
  return {
    get ctx() {
      return sharedAudio();
    },
    hold,
    dispose() {
      for (const r of [...held.keys()]) hold(r, false);
      release();
    },
  };
}
