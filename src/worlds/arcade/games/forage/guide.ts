import { mulberry, pick, shuffle, type Rng } from "./rng";
import { differingKeys, distance, sameTraits, TIER, TRAIT_KEYS, TRAITS, type TraitKey, type Traits } from "./traits";

export interface Species {
  id: string;
  name: string;
  deadly: boolean;
  traits: Traits;
  parent: string | null;
  differs: TraitKey | null;
  tier: number;
}

export interface Guide {
  edible: Species[];
  twins: Species[];
  species: Species[];
}

export const EDIBLE_COUNT = 3;

const HEADS = ["Wren", "Ember", "Moth", "Copper", "Hearth", "Thimble", "Velvet", "Dapple", "Saffron", "Quill", "Bramble", "Tinder", "Pewter", "Sorrel", "Owl", "Kettle", "Plum", "Lark"];
const TAILS = ["hood", "crown", "wick", "cloak", "helm", "shade", "comb", "lamp", "drum", "tuft", "brim", "knot"];
const OMENS = ["Weeping", "Hollow", "Bitter", "Grave", "Gloom", "Widow", "Sorrow", "Raven", "Ashen", "Mourning", "Crooked", "Blight"];

const TWIN_SLOTS: TraitKey[][] = [
  ["color", "shape", "spots", "substrate"],
  ["stem", "underside", "ring", "spots", "substrate"],
  ["bruise", "ring", "underside"],
];

function randomTraits(rng: Rng): Traits {
  const out = {} as Record<TraitKey, string>;
  for (const key of TRAIT_KEYS) out[key] = pick(rng, TRAITS[key]);
  return out as Traits;
}

function edibleTraits(rng: Rng, taken: Traits[]): Traits {
  for (;;) {
    const traits = randomTraits(rng);
    const apart = taken.every((other) => other.color !== traits.color && other.substrate !== traits.substrate && distance(other, traits) >= 4);
    if (apart) return traits;
  }
}

function twinOf(rng: Rng, parent: Traits, key: TraitKey): Traits {
  const value = pick(rng, TRAITS[key].filter((v) => v !== parent[key]));
  return { ...parent, [key]: value };
}

export function generateGuide(seed: number): Guide {
  const rng = mulberry(seed ^ 0x5eed);
  const heads = shuffle(rng, HEADS);
  const tails = shuffle(rng, TAILS);
  const edible: Species[] = [];
  const twins: Species[] = [];
  for (let i = 0; i < EDIBLE_COUNT; i++) {
    const traits = edibleTraits(
      rng,
      edible.map((s) => s.traits),
    );
    const name = heads[i] + tails[i];
    const parent: Species = { id: `e${i}`, name, deadly: false, traits, parent: null, differs: null, tier: 0 };
    edible.push(parent);
    const omens = shuffle(rng, OMENS);
    const used = new Set<TraitKey>();
    TWIN_SLOTS.forEach((slot, j) => {
      const key = pick(
        rng,
        slot.filter((k) => !used.has(k)),
      );
      used.add(key);
      twins.push({
        id: `e${i}t${j}`,
        name: `${omens[j]} ${name}`,
        deadly: true,
        traits: twinOf(rng, traits, key),
        parent: parent.id,
        differs: key,
        tier: TIER[key],
      });
    });
  }
  return { edible, twins, species: [...edible, ...twins] };
}

export function classify(guide: Guide, traits: Traits): { species: Species | null; deadly: boolean } {
  const species = guide.species.find((s) => sameTraits(s.traits, traits)) ?? null;
  return { species, deadly: species ? species.deadly : true };
}

export function strangerTraits(rng: Rng, guide: Guide): Traits {
  for (;;) {
    const traits = randomTraits(rng);
    if (guide.edible.every((s) => distance(s.traits, traits) >= 3)) return traits;
  }
}

export function closestEdible(guide: Guide, traits: Traits) {
  const species = guide.edible.reduce((best, s) => (distance(s.traits, traits) < distance(best.traits, traits) ? s : best));
  return { species, off: differingKeys(species.traits, traits) };
}

const VISIBLE: TraitKey[] = ["color", "shape", "spots", "substrate"];

export const byLook = (guide: Guide, traits: Traits) =>
  [...guide.edible].sort((a, b) => VISIBLE.filter((k) => b.traits[k] === traits[k]).length - VISIBLE.filter((k) => a.traits[k] === traits[k]).length);

export const twinsOf = (guide: Guide, edible: Species) => guide.twins.filter((t) => t.parent === edible.id);

export function baseGrams(traits: Traits) {
  const stem = { slender: 0, stout: 22, bulb: 12 }[traits.stem];
  const shape = { dome: 6, bell: 0, flat: 8, funnel: 8, cone: -4 }[traits.shape];
  return 20 + stem + shape;
}
