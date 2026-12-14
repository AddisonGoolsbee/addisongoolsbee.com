import type { PartyFeature } from "./slots";

export const ADDONS: Readonly<Record<string, PartyFeature>> = {
  "easter-egg": { id: "party:addon:eggs", order: 30, shapes: [{ kind: "egg", weight: 0.6 }] },
  token: { id: "party:addon:tokens", order: 30, shapes: [{ kind: "token", weight: 0.5 }] },
  watch: {
    id: "party:addon:tick",
    order: 30,
    music: [{ id: "tick", play: (b) => (b.time.reduced || b.step % 4 ? null : [{ freq: b.step % 8 ? 1320 : 1760, at: 0, dur: 0.035, gain: 0.06, type: "triangle" }]) }],
  },
  feather: { id: "party:addon:feather", order: 30, physics: { gravity: 0.7, drag: 0.12 } },
  "high-five-100": {
    id: "party:addon:clap",
    order: 30,
    music: [{ id: "clap", play: (b) => (b.time.reduced || (b.step !== 4 && b.step !== 12) ? null : [0, 0.011, 0.024].map((at) => ({ freq: 1100, at, dur: 0.03, gain: 0.07, type: "noise" as const }))) }],
  },
  "high-five-5000": { id: "party:addon:gold", order: 30, shapes: [{ kind: "star", weight: 0.6 }], material: { gloss: 0.8, tints: ["gold", "gold-hi", "gold-lo"] }, light: { colors: ["gold"] } },
};

export const addonsFor = (found: ReadonlySet<string>) => Object.entries(ADDONS).flatMap(([find, f]) => (found.has(find) ? [f] : []));
