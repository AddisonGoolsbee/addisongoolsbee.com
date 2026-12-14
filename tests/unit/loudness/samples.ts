import { sample, sfx } from "../../../src/engine/sound";
import { call, honk, quack, skeinHonk } from "../../../src/secrets/honk";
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
  { id: "honk", category: "event", seconds: 5, fire: () => honk() },
  { id: "kumquat quack", category: "feedback", fire: quack },
  { id: "skein lead honk", category: "impact", seconds: 5, fire: skeinHonk },
  { id: "skein call", category: "impact", fire: () => call(1.1) },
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
