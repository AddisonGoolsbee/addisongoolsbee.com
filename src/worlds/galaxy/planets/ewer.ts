import { globe, on, dir } from "../kit/place";
import type { Planet } from "../kit/types";
import { EWER } from "../layout";

export const ewer: Planet = {
  id: "ewer",
  name: "Ewer",
  region: "locket",
  center: EWER.center,
  size: EWER.radius,
  build(b) {
    globe(b, { center: EWER.center, radius: EWER.radius, tint: "lagoon", floor: "seafoam", seed: 15.5 });
    b.arrival(on(EWER.center, EWER.radius, dir(0, 1, 0)));
  },
};
