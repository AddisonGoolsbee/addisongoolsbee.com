import { globe, on, dir } from "../kit/place";
import type { Planet } from "../kit/types";
import { RUSK } from "../layout";

export const rusk: Planet = {
  id: "rusk",
  name: "Rusk",
  region: "hoop",
  center: RUSK.center,
  size: RUSK.radius,
  build(b) {
    globe(b, { center: RUSK.center, radius: RUSK.radius, tint: "gold-deep", floor: "cream", seed: 11.1 });
    b.arrival(on(RUSK.center, RUSK.radius, dir(0, 1, 0)));
  },
};
