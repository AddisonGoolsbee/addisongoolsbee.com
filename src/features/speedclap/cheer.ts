import { sfx, warm } from "../../engine/sound";

export const CHEER_BEAT_MS = 450;

export function cheerBeat() {
  sfx("speedclap.crowd");
  if (Math.random() < 0.3) sfx("speedclap.woo");
}

export function warmCheer() {
  warm("speedclap.crowd");
  warm("speedclap.woo");
}
