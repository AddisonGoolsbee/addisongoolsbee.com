import { sfx, warm } from "../../engine/sound";

const IDS = ["clack", "ping", "thud", "tick", "crack", "whoosh"] as const;

export function createSound() {
  for (const id of IDS) warm(`collapse.${id}`);
  return {
    clack: () => sfx("collapse.clack"),
    ping: () => sfx("collapse.ping"),
    thud: (strength: number) => sfx("collapse.thud", { gain: Math.min(1, strength) }),
    tick: () => sfx("collapse.tick"),
    crack: () => sfx("collapse.crack"),
    whoosh: () => sfx("collapse.whoosh"),
    close() {},
  };
}

export type Sound = ReturnType<typeof createSound>;
