import { Vector3 } from "three";
import { ROUTES, absolute, frameOf, relative, type EdgeId, type Relative, type V3 } from "../../engine/portals";
import { facing, mix, on, toward } from "./kit/place";
import { BERRY, MOON, RING, WICK } from "./layout";
import { CARD, PERIGEE } from "./sky";

export const RIDE_SPEED = 36;

export interface Exit {
  id: string;
  edge: EdgeId;
  route: string;
  dir: Vector3;
  tint: string;
  end: Relative;
  time: number;
}

const Y = new Vector3(0, 1, 0);
const DOCK_FROM: V3 = [36, 16, 44];
const DOCK_TO: V3 = [0, 1.6, 12];
const dock = DOCK_TO.map((x, i) => x - DOCK_FROM[i]) as V3;
const drift = Math.hypot(...dock) / 3;

const exits: Omit<Exit, "time">[] = [
  {
    id: "moon",
    edge: "moon-pad",
    route: ROUTES.moon,
    dir: mix([toward(WICK.center, MOON.center), 1.4], [Y, 1]),
    tint: "moon",
    end: { offset: [0, 9, 0], yaw: 0, pitch: -0.6, velocity: [0, -2.5, 0] },
  },
  {
    id: "perigee",
    edge: "station-dock",
    route: ROUTES.station,
    dir: facing(WICK.center, PERIGEE.position, 0),
    tint: "berry",
    end: relative(frameOf("station-dock", "station"), { position: DOCK_FROM, look: dock, velocity: dock.map((x) => x / drift) as V3 }),
  },
  {
    id: "berry",
    edge: "berry-land",
    route: ROUTES.arcade,
    dir: facing(WICK.center, BERRY.center, 0.3),
    tint: "plum",
    end: { offset: [0, 12, 0], yaw: 0, pitch: -0.5, velocity: [0, -3, 0] },
  },
  {
    id: "ring",
    edge: "ring",
    route: ROUTES.projects,
    dir: facing(WICK.center, RING.center, 0.3),
    tint: "lagoon",
    end: { offset: [0, 1, 0], yaw: 0, pitch: -1.1, velocity: [0, -8, 0] },
  },
  {
    id: "card",
    edge: "card",
    route: ROUTES.home,
    dir: facing(WICK.center, CARD.position, 0),
    tint: "cream",
    end: { offset: [0, 0, 6], yaw: 0, pitch: 0, velocity: [0, 0, -10] },
  },
];

export const endOf = (x: Pick<Exit, "edge" | "end">) => absolute(frameOf(x.edge, "galaxy"), x.end);

export const EXITS: Exit[] = exits.map((x) => {
  const from = on(WICK.center, WICK.radius, x.dir).at;
  const to = new Vector3(...endOf(x).position);
  return { ...x, time: Math.min(6, Math.max(3, from.distanceTo(to) / RIDE_SPEED)) };
});

export const ARRIVALS: Partial<Record<EdgeId, string>> = {
  "moon-pad": "wick",
  "station-undock": "wick:perigee",
  "berry-launch": "wick:berry",
};
