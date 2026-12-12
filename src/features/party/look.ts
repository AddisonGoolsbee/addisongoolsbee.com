import type { Accessor } from "solid-js";

export type FilterId = "blur" | "mirror" | "facets" | "sketch" | "squircle";
export type NameStyleId = "rainbow" | "echo" | "upside" | "segments";
export type ParticleMode =
  | { kind: "circle" }
  | { kind: "emoji"; emoji: string }
  | { kind: "image"; src: string }
  | { kind: "moons" }
  | { kind: "highlight" }
  | { kind: "commits" };
export type BackdropId = "space" | "eclipse" | "daylight" | "planetarium";
export type MarkId = "lines" | "choir";

export interface Look {
  persona: { name: string; blurb: string; portrait: string; title?: string; resume?: string; sound?: string };
  filters: FilterId[];
  nameStyles: NameStyleId[];
  particles: ParticleMode;
  backdrop: BackdropId;
  marks: MarkId[];
  scene: { party: boolean; slow: boolean; gravity: boolean; app: boolean; recursion: number };
  guests: string[];
}

export const PARTY_EXTRAS = ["disco-name", "two-moons", "loose-logo", "satellite"] as const;
export type PartyExtra = (typeof PARTY_EXTRAS)[number];

export interface PartyInput {
  look: Accessor<Look>;
  found: Accessor<ReadonlySet<string>>;
}
