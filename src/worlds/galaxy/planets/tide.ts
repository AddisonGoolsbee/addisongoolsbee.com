import { globe, on, dir } from "../kit/place";
import type { Planet } from "../kit/types";
import { TIDE } from "../layout";

export const tide: Planet = {
  id: "tide",
  name: "Tide",
  region: "locket",
  center: TIDE.center,
  size: TIDE.radius,
  build(b) {
    globe(b, { center: TIDE.center, radius: TIDE.radius, tint: "plum", floor: "berry", seed: 16.6 });
    b.arrival(on(TIDE.center, TIDE.radius, dir(0, 1, 0)));
  },
};
