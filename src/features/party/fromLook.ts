import { PARTY_EXTRAS, type BackdropId, type FilterId, type Look, type NameStyleId, type ParticleMode, type PartyExtra } from "./look";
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
