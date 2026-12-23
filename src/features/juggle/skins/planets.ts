import { unlocked, type DestinationId } from "../../space/destinationState";
import { homePlanet, juggleOnlyPlanet } from "./kit/planets";
import type { Skin } from "./types";

export const owned = (): DestinationId[] => ["moon", ...(["ring", "berry"] as const).filter((id) => unlocked(id))];

const skin: Skin = {
  id: "planets",
  name: "Planets",
  ball(index, seed) {
    const mine = owned();
    return index < mine.length ? homePlanet(mine[index], seed) : juggleOnlyPlanet(index - mine.length, seed);
  },
};

export default skin;
