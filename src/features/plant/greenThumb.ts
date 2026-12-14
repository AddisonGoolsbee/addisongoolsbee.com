import { palette } from "../../palette";
import { pocket } from "../../pocket";

export const GREEN_THUMB = "green-thumb";

pocket.register({
  unlocks: [{ id: GREEN_THUMB, name: "Green Thumb", blurb: "Played the plant its own song, leaf by leaf.", model: { shape: "orb", color: palette.go, accent: palette.gold } }],
});

// TODO: placeholder reward until Addison picks the real one for playing The Plant on the leaves.
export function onPlantSongPlayed() {
  pocket.unlock(GREEN_THUMB);
}
