import { globe, on, dir } from "../kit/place";
import type { Planet } from "../kit/types";
import { HUSH } from "../layout";

export const hush: Planet = {
  id: "hush",
  name: "The Hush",
  region: "locket",
  center: HUSH.center,
  size: HUSH.radius,
  build(b) {
    globe(b, { center: HUSH.center, radius: HUSH.radius, tint: "night", floor: "dusk", seed: 17.7 });
    b.arrival(on(HUSH.center, HUSH.radius, dir(0, 1, 0)));
  },
};
