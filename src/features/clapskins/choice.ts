import { createSignal } from "solid-js";
import { snapshot } from "../../pocket/live";
import { stepId } from "../../secrets/spots/highfives";

export const SKINS_AT = 25_600;
export const SKIN_STORE = "clap-skin";

export const SKINS = [
  { id: "confetti", name: "Confetti" },
  { id: "sparks", name: "Sparks" },
  { id: "petals", name: "Petals" },
  { id: "stars", name: "Stars" },
  { id: "bubbles", name: "Bubbles" },
  { id: "glass", name: "Glass" },
  { id: "notes", name: "Notes" },
  { id: "hearts", name: "Hearts" },
  { id: "fireworks", name: "Fireworks" },
  { id: "snow", name: "Snowfall" },
  { id: "leaves", name: "Autumn leaves" },
  { id: "coins", name: "Coins" },
  { id: "gems", name: "Gems" },
  { id: "bolts", name: "Lightning" },
  { id: "fireflies", name: "Fireflies" },
  { id: "galaxy", name: "Galaxy" },
  { id: "rain", name: "Rain" },
  { id: "pixels", name: "Pixels" },
  { id: "feathers", name: "Feathers" },
  { id: "clovers", name: "Lucky clovers" },
  { id: "moons", name: "Moons" },
  { id: "planets", name: "Planets" },
  { id: "balloons", name: "Balloons" },
  { id: "embers", name: "Embers" },
  { id: "ribbons", name: "Ribbons" },
  { id: "sprinkles", name: "Sprinkles" },
  { id: "hoops", name: "Hoops" },
  { id: "clouds", name: "Clouds" },
  { id: "plus", name: "Plus ones" },
  { id: "chevrons", name: "Arrows" },
  { id: "applause", name: "Applause" },
  { id: "mittens", name: "Mittens" },
  { id: "jugs", name: "Jugs" },
  { id: "splash", name: "Splash" },
  { id: "stardust", name: "Stardust" },
  { id: "comets", name: "Comets" },
  { id: "honeycomb", name: "Honeycomb" },
  { id: "wood", name: "Wood chips" },
  { id: "triangles", name: "Triangles" },
  { id: "snap", name: "Snap" },
  { id: "stadium", name: "Stadium" },
  { id: "bells", name: "Bells" },
  { id: "dandelion", name: "Dandelion" },
  { id: "disco", name: "Disco" },
  { id: "kaleidoscope", name: "Kaleidoscope" },
  { id: "backwards", name: "Backwards" },
  { id: "ripples", name: "Ripples" },
  { id: "sparklers", name: "Sparklers" },
  { id: "butterflies", name: "Butterflies" },
  { id: "ink", name: "Ink" },
] as const;

export type SkinId = (typeof SKINS)[number]["id"];

const read = (): SkinId => {
  const raw = localStorage.getItem(SKIN_STORE);
  return SKINS.find((s) => s.id === raw)?.id ?? SKINS[0].id;
};

const [skin, setSkinSignal] = createSignal<SkinId>(read());
const [fresh, setFresh] = createSignal(false);

export function pickSkin(id: SkinId) {
  if (id === SKINS[0].id) localStorage.removeItem(SKIN_STORE);
  else localStorage.setItem(SKIN_STORE, id);
  setSkinSignal(id);
}

export const skinAfter = (id: SkinId, by = 1): SkinId => {
  const i = SKINS.findIndex((s) => s.id === id);
  return SKINS[(i + by + SKINS.length) % SKINS.length].id;
};

export const skinName = (id: SkinId) => SKINS.find((s) => s.id === id)!.name;

window.addEventListener("storage", (e) => {
  if (e.key === SKIN_STORE || e.key === null) setSkinSignal(read());
});

export const skinsUnlocked = () => snapshot().found.includes(stepId(SKINS_AT));
export const clapSkin = (): SkinId => (skinsUnlocked() ? skin() : SKINS[0].id);
export const pickedSkin = skin;
export const skinsFresh = fresh;
export const revealSkins = () => setFresh(true);
