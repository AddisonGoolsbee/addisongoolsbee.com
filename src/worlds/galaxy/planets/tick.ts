import { globe, on, dir } from "../kit/place";
import type { Planet } from "../kit/types";
import { TICK } from "../layout";

export const tick: Planet = {
  id: "tick",
  name: "Tick",
  region: "inkwell",
  center: TICK.center,
  size: TICK.radius,
  build(b) {
    globe(b, { center: TICK.center, radius: TICK.radius, tint: "crystal", floor: "lagoon", seed: 14.4 });
    b.arrival(on(TICK.center, TICK.radius, dir(0, 1, 0)));
  },
};
