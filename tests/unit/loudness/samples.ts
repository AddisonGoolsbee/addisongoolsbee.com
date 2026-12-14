import { sample, sfx } from "../../../src/engine/sound";
import { honk, HONK } from "../../../src/secrets/honk";
import { startTune, stopTune } from "../../../src/secrets/tune";
import type { Entry } from "./kit";

export const samples: Entry[] = [
  {
    id: "highfive (clap + chime)",
    category: "feedback",
    fire: () => {
      sample("/sounds/clap.mp3", { gain: 0.16, rate: 1 });
      sfx("highfive");
    },
  },
  { id: "honk", category: "event", seconds: 5, fire: honk },
  { id: "skein call", category: "impact", fire: () => sample(HONK, { rate: 1.5, gain: 0.35 }) },
  {
    id: "gnome.tune",
    category: "music",
    seconds: 6,
    fire: () => {
      startTune("loudness");
      return () => stopTune("loudness");
    },
  },
];
