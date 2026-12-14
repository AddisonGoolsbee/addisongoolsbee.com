import { Quaternion, Vector3 } from "three";
import { frameQuaternion } from "../../engine/physics3d";
import { ROUTES, absolute, frameOf, relative, type EdgeId, type Relative, type V3 } from "../../engine/portals";
import { facing, mix, on, toward } from "./kit/place";
import { PAD_EXIT } from "../moon/terrain";
import { BERRY, MOON, RING, WICK } from "./layout";
import { CARD, PERIGEE, fromStation } from "./sky";
import type { Spot } from "./kit/types";
import type { Leg } from "./ride";
import { trophyCount } from "../../trophies";

export const RIDE_SPEED = 36;
export const APPROACH = 14;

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

export const VIA_SPEED = 6;

const Y = new Vector3(0, 1, 0);
const GATE: V3 = [0, 0, 11];
const GATE_VELOCITY: V3 = [0, 0, -2.5];
const AROUND: V3[] = [
  [-90, -10, -20],
  [0, 0, 90],
  [0, 0, 50],
];
const OUT: V3[] = [
  [0, 0, 14],
  [0, 0, 20],
  [0, 16, 30],
  [0, 34, 24],
  [0, 34, -50],
];

const exits: Omit<Exit, "time">[] = [
  {
    id: "moon",
    edge: "moon-pad",
    route: ROUTES.moon,
    dir: mix([toward(WICK.center, MOON.center), 1.4], [Y, 1]),
    tint: "moon",
    end: { offset: [0, PAD_EXIT, 0], yaw: 0, pitch: -1.25, velocity: [0, -24, 0] },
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

export const endOf = (x: Pick<Exit, "edge" | "end">) => absolute(frameOf(x.edge, "galaxy"), x.end);

export const EXITS: Exit[] = exits.map((x) => {
  const from = on(WICK.center, WICK.radius, x.dir).at;
  const to = x.via.length ? x.via[0] : new Vector3(...endOf(x).position);
  return { ...x, time: Math.min(6, Math.max(3, from.distanceTo(to) / RIDE_SPEED)) };
});

export const routed = (x: Exit): Exit => (x.id === "ring" && trophyCount() > 0 ? { ...x, edge: "hall", route: ROUTES.trophies } : x);

export function hops(x: Exit, ride: number): Hop[] {
  const end = endOf(x);
  const up = new Vector3(...frameOf(x.edge, "galaxy").up);
  const points = [...x.via, new Vector3(...end.position)].map((p) => p.clone().addScaledVector(up, ride));
  return chain(on(WICK.center, WICK.radius, x.dir).at, points, points.map((p, i) => (i === 0 ? x.time : viaTime(points[i - 1], p))), new Vector3(...end.velocity));
}

const viaTime = (a: Vector3, b: Vector3) => Math.max(0.8, a.distanceTo(b) / VIA_SPEED);

function chain(from: Vector3, points: Vector3[], times: number[], last: Vector3): Hop[] {
  return points.map((to, i) => ({ to, v: i === points.length - 1 ? last : points[i + 1].clone().sub(i === 0 ? from : points[i - 1]).divideScalar(times[i] + times[i + 1]), time: times[i] }));
}

export const ARRIVAL_VIA: Partial<Record<EdgeId, Vector3[]>> = { "station-undock": OUT.map(fromStation) };

export function arrivalLegs(edge: EdgeId, ride: number, from: Vector3, v0: Vector3, facing: Quaternion, pitch: number, landing: Spot, aim: (approach: Vector3) => Vector3): Leg[] {
  const up = new Vector3(...frameOf(edge, "galaxy").up);
  const via = (ARRIVAL_VIA[edge] ?? []).map((p) => p.clone().addScaledVector(up, ride));
  const last = via.length ? via[via.length - 1] : from;
  const approach = landing.at.clone().addScaledVector(mix([landing.up, 1], [toward(WICK.center, last), 1]), APPROACH);
  const times = [...via.map((p, i) => viaTime(i === 0 ? from : via[i - 1], p)), Math.min(5, Math.max(1.6, last.distanceTo(approach) / RIDE_SPEED))];
  const hopsTo = chain(from, [...via, approach], times, aim(approach));
  let turn = facing;
  let start = from;
  let speed = v0;
  let look = pitch;
  return hopsTo.map((hop, i) => {
    const travel = hop.to.clone().sub(start).projectOnPlane(i === hopsTo.length - 1 ? landing.up : up);
    const next = travel.lengthSq() > 1e-6 ? frameQuaternion(i === hopsTo.length - 1 ? landing.up : up, travel.normalize()) : turn;
    const leg: Leg = { from: start, v0: speed, to: hop.to, v1: hop.v, time: hop.time, turn: [turn, next.clone()], pitch: [look, -0.25] };
    turn = leg.turn[1];
    start = hop.to;
    speed = hop.v;
    look = -0.25;
    return leg;
  });
}

export const ARRIVALS: Partial<Record<EdgeId, string>> = {
  "moon-pad": "wick",
  "station-undock": "wick:perigee",
  "berry-launch": "wick:berry",
  "hall-door": "wick:ring",
};
