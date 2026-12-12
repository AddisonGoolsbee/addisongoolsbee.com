import { globe, on, dir } from "../kit/place";
import type { Planet } from "../kit/types";
import { LODESTONE } from "../layout";

export const lodestone: Planet = {
  id: "lodestone",
  name: "Lodestone",
  region: "inkwell",
  center: LODESTONE.center,
  size: LODESTONE.radius,
  build(b) {
    globe(b, { center: LODESTONE.center, radius: LODESTONE.radius, tint: "dusk", floor: "muted", seed: 13.3 });
    b.arrival(on(LODESTONE.center, LODESTONE.radius, dir(0, 1, 0)));
  },
};
