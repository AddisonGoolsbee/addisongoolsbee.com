import { PARTY_EXTRAS, type BackdropId, type FilterId, type Look, type MarkId, type NameStyleId, type ParticleMode, type PartyExtra } from "../../secrets/look";
import { addonsFor } from "./addons";
import { pentatonic } from "./band";
import type { PartyFeature } from "./slots";

export interface LookParams {
  confetti: ParticleMode;
  mirror: boolean;
  banner: { text: string; styles: NameStyleId[] };
  guests: string[];
  tempo: number;
  floor: boolean;
  extras: PartyExtra[];
}

const NAME_ORDER: readonly NameStyleId[] = ["rainbow", "echo", "upside", "segments"];

const never = (x: never): never => {
  throw new Error(`unhandled ${String(x)}`);
};

export function backdropFeature(b: BackdropId): PartyFeature | null {
  switch (b) {
    case "space":
      return null;
    case "eclipse":
      return { id: "look:eclipse", order: 50, light: { level: 0.45, wash: "plum-deep", colors: ["portal"] } };
    case "daylight":
      return { id: "look:daylight", order: 50, light: { level: 1.7, wash: "paper", colors: ["gold"] } };
    case "planetarium":
      return { id: "look:planetarium", order: 50, light: { level: 0.7, wash: "abyss", colors: ["starlight", "crystal"] }, material: { glow: 0.25 } };
    default:
      return never(b);
  }
}

export function particleFeature(p: ParticleMode): PartyFeature | null {
  switch (p.kind) {
    case "circle":
    case "emoji":
    case "image":
      return null;
    case "moons":
      return { id: "look:moons", order: 40, shapes: [{ kind: "geode", weight: 4 }], material: { tints: ["moonlit", "moonlit-hi", "paper-dim"] } };
    case "commits":
      return { id: "look:commits", order: 40, shapes: [{ kind: "cube", weight: 4 }], material: { tints: ["seafoam", "lagoon", "lagoon-deep", "turquoise"] } };
    case "highlight":
      return { id: "look:highlight", order: 40, material: { glow: 0.6 }, light: { colors: ["gold", "cream"] } };
    default:
      return never(p);
  }
}

export function markFeature(m: MarkId): PartyFeature {
  switch (m) {
    case "lines":
      return { id: "look:lines", order: 45, material: { wire: true } };
    case "choir":
      return {
        id: "look:choir",
        order: 45,
        music: [{ id: "choir", gain: 0.8, play: (b) => (b.step % 8 === 4 ? [{ freq: pentatonic(b.bar % 5, 1), at: 0, dur: 0.9, gain: 0.05, type: "sine", attack: 0.08 }] : null) }],
      };
    case "gnome":
      return {
        id: "look:gnome",
        order: 45,
        music: [{ id: "gnome", gain: 0.6, play: (b) => (b.step % 16 === 10 && b.bar % 2 ? [{ freq: pentatonic(4, 0), to: pentatonic(7, 0), at: 0, dur: 0.25, gain: 0.04, type: "triangle" }] : null) }],
      };
    case "trail":
      return { id: "look:trail", order: 45, light: { pulse: 0.5 } };
    default:
      return never(m);
  }
}

export function mirrored(filters: readonly FilterId[]) {
  let flip = false;
  for (const f of filters) {
    switch (f) {
      case "mirror":
        flip = !flip;
        break;
      case "blur":
      case "facets":
      case "sketch":
      case "squircle":
      case "invert":
      case "prism":
      case "big":
      case "small":
      case "quad":
        break;
      default:
        never(f);
    }
  }
  return flip;
}

export function readLook(look: Look, found: ReadonlySet<string>): { features: PartyFeature[]; params: LookParams } {
  const features: PartyFeature[] = [];
  const backdrop = backdropFeature(look.backdrop);
  if (backdrop) features.push(backdrop);
  if (look.scene.slow) features.push({ id: "look:slow", order: 50, physics: { drag: 0.15 } });
  const particles = particleFeature(look.particles);
  if (particles) features.push(particles);
  for (const m of look.marks) features.push(markFeature(m));
  if (look.scene.gravity) features.push({ id: "look:gravity", order: 50, physics: { gravity: 2.6, bounce: 0.2 } });
  if (look.nameStyles.includes("upside")) features.push({ id: "look:upside", order: 50, camera: { roll: (t) => 0.6 * Math.sin(t.t * 0.5) } });
  features.push(...addonsFor(found));
  return {
    features,
    params: {
      confetti: look.particles,
      mirror: mirrored(look.filters),
      banner: { text: look.persona.name, styles: NAME_ORDER.filter((s) => look.nameStyles.includes(s)) },
      guests: [...new Set(look.guests)],
      tempo: look.scene.slow ? 0.5 : 1,
      floor: look.scene.gravity,
      extras: PARTY_EXTRAS.filter((e) => found.has(e)),
    },
  };
}
