import { globe, on, dir } from "../kit/place";
import type { Planet } from "../kit/types";
import { GUST } from "../layout";

export const gust: Planet = {
  id: "gust",
  name: "Gust",
  region: "hoop",
  center: GUST.center,
  size: GUST.radius,
  build(b) {
    globe(b, { center: GUST.center, radius: GUST.radius, tint: "moon", floor: "paper-dim", seed: 12.2 });
    b.arrival(on(GUST.center, GUST.radius, dir(0, 1, 0)));
  },
};
