import { createSignal } from "solid-js";
import { snapshot } from "../../pocket/live";
import { stepId } from "../../secrets/spots/highfives";

export const SKINS_AT = 25_600;
export const SOUND_STORE = "clap-skin-sound";
export const EFFECT_STORE = "clap-skin-effect";

export const SOUNDS = [
  { id: "clap", name: "Clap" },
  { id: "stadium", name: "Stadium clap" },
  { id: "snap", name: "Finger snap" },
  { id: "block", name: "Wood block" },
  { id: "bubble", name: "Bubble pop" },
  { id: "bell", name: "Tiny bell" },
  { id: "crowd", name: "Crowd" },
] as const;

export const EFFECTS = [
  { id: "confetti", name: "Confetti" },
  { id: "sparks", name: "Sparks" },
  { id: "petals", name: "Petals" },
  { id: "stars", name: "Stars" },
  { id: "bubbles", name: "Bubbles" },
  { id: "shards", name: "Glass" },
  { id: "notes", name: "Notes" },
] as const;

export type SoundId = (typeof SOUNDS)[number]["id"];
export type EffectId = (typeof EFFECTS)[number]["id"];
export type SkinEffect = Exclude<EffectId, "confetti">;

const read = <T extends string>(key: string, options: readonly { id: T }[]): T => {
  const raw = localStorage.getItem(key);
  return options.find((o) => o.id === raw)?.id ?? options[0].id;
};

const [sound, setSoundSignal] = createSignal<SoundId>(read(SOUND_STORE, SOUNDS));
const [effect, setEffectSignal] = createSignal<EffectId>(read(EFFECT_STORE, EFFECTS));
const [fresh, setFresh] = createSignal(false);

const keep = (key: string, id: string, first: string) => (id === first ? localStorage.removeItem(key) : localStorage.setItem(key, id));

export function pickSound(id: SoundId) {
  keep(SOUND_STORE, id, SOUNDS[0].id);
  setSoundSignal(id);
}

export function pickEffect(id: EffectId) {
  keep(EFFECT_STORE, id, EFFECTS[0].id);
  setEffectSignal(id);
}

window.addEventListener("storage", (e) => {
  if (e.key === SOUND_STORE || e.key === null) setSoundSignal(read(SOUND_STORE, SOUNDS));
  if (e.key === EFFECT_STORE || e.key === null) setEffectSignal(read(EFFECT_STORE, EFFECTS));
});

export const skinsUnlocked = () => snapshot().found.includes(stepId(SKINS_AT));
export const clapSound = (): SoundId => (skinsUnlocked() ? sound() : SOUNDS[0].id);
export const clapEffect = (): EffectId => (skinsUnlocked() ? effect() : EFFECTS[0].id);
export const pickedSound = sound;
export const pickedEffect = effect;
export const skinsFresh = fresh;
export const revealSkins = () => setFresh(true);
