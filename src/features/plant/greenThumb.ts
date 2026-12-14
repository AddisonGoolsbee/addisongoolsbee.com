import { palette } from "../../palette";
import { pocket } from "../../pocket";
import { jukeboxUnlocked } from "../../secrets/spots/highfives";
import { queueSecretMessage } from "../../utils/message";

export const GREEN_THUMB = "green-thumb";

pocket.register({
  unlocks: [{ id: GREEN_THUMB, name: "Green Thumb", blurb: "Played the plant its own song, leaf by leaf, and it taught the jukebox two of its own.", model: { shape: "orb", color: palette.go, accent: palette.gold } }],
});

export function onPlantSongPlayed() {
  if (pocket.found(GREEN_THUMB)) return;
  pocket.unlock(GREEN_THUMB);
  queueSecretMessage(jukeboxUnlocked() ? "2 new songs on the jukebox" : "2 songs waiting for a jukebox", 3200);
}
