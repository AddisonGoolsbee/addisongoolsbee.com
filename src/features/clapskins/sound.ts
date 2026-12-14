import { sample, sfx } from "../../engine/sound";
import type { SoundId } from "./choice";

export const CLAP_URL = "/sounds/clap.mp3";
const CLAP_GAIN = 0.16;

export const clapCue = (id: SoundId) => (id === "clap" ? CLAP_URL : `clap.${id}`);

export function playClap(id: SoundId, gain = 1) {
  if (id === "clap") sample(CLAP_URL, { gain: CLAP_GAIN * gain, rate: 0.95 + Math.random() * 0.1 });
  else sfx(clapCue(id), { gain });
}
