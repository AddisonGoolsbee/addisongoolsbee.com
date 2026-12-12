import { Vector3 } from "three";
import { ROUTES, absolute, frameOf, relative, type EdgeId, type Relative, type V3 } from "../../engine/portals";
import { facing, mix, on, toward } from "./kit/place";
import { BERRY, MOON, RING, WICK } from "./layout";
import { CARD, PERIGEE, fromStation, inGalaxy } from "./sky";

export const RIDE_SPEED = 36;

export interface Exit {
  id: string;
  edge: EdgeId;
  route: string;
  dir: Vector3;
  tint: string;
  end: Relative;
  via: Vector3[];
  time: number;
}

export interface Hop {
  to: Vector3;
  v: Vector3;
  time: number;
}

export const VIA_TIME = 1.4;

const Y = new Vector3(0, 1, 0);
const GATE: V3 = [0, 1.62, 11];
const GATE_VELOCITY: V3 = [0, 0, -2.5];
const AROUND: V3[] = [
  [-90, -10, -20],
  [0, 1.62, 90],
];

const exits: Omit<Exit, "time">[] = [
  {
    id: "moon",
    edge: "moon-pad",
    route: ROUTES.moon,
    dir: mix([toward(WICK.center, MOON.center), 1.4], [Y, 1]),
    tint: "moon",
    end: { offset: [0, 9, 0], yaw: 0, pitch: -0.6, velocity: [0, -2.5, 0] },
    via: [],
  },
  {
    id: "perigee",
    edge: "station-dock",
    route: ROUTES.station,
    dir: facing(WICK.center, PERIGEE.position, 0),
    tint: "berry",
    end: relative(frameOf("station-dock", "station"), { position: GATE, look: [0, 0, -1], velocity: GATE_VELOCITY }),
    via: AROUND.map(fromStation),
  },
  {
    id: "berry",
    edge: "berry-land",
    route: ROUTES.arcade,
    dir: facing(WICK.center, BERRY.center, 0.3),
    tint: "plum",
    end: { offset: [0, 12, 0], yaw: 0, pitch: -0.5, velocity: [0, -3, 0] },
    via: [],
  },
  {
    id: "ring",
    edge: "ring",
    route: ROUTES.projects,
    dir: facing(WICK.center, RING.center, 0.3),
    tint: "lagoon",
    end: { offset: [0, 1, 0], yaw: 0, pitch: -1.1, velocity: [0, -8, 0] },
    via: [],
  },
  {
    id: "card",
    edge: "card",
    route: ROUTES.home,
    dir: facing(WICK.center, CARD.position, 0),
    tint: "cream",
    end: { offset: [0, 0, 6], yaw: 0, pitch: 0, velocity: [0, 0, -10] },
    via: [],
  },
];

export const endOf = (x: Pick<Exit, "edge" | "end">) => absolute(frameOf(x.edge, "galaxy"), inGalaxy(x.edge, x.end));

export const EXITS: Exit[] = exits.map((x) => {
  const from = on(WICK.center, WICK.radius, x.dir).at;
  const to = x.via.length ? x.via[0] : new Vector3(...endOf(x).position);
  return { ...x, time: Math.min(6, Math.max(3, from.distanceTo(to) / RIDE_SPEED)) };
});

export function hops(x: Exit, ride: number): Hop[] {
  const end = endOf(x);
  const up = new Vector3(...frameOf(x.edge, "galaxy").up);
  const points = [...x.via, new Vector3(...end.position)].map((p) => p.clone().addScaledVector(up, ride));
  const times = points.map((_, i) => (i === 0 ? x.time : VIA_TIME));
  return points.map((to, i) => ({ to, v: i === points.length - 1 ? new Vector3(...end.velocity) : points[i + 1].clone().sub(to).divideScalar(times[i + 1]), time: times[i] }));
}

export const ARRIVALS: Partial<Record<EdgeId, string>> = {
  "moon-pad": "wick",
  "station-undock": "wick:perigee",
  "berry-launch": "wick:berry",
};
