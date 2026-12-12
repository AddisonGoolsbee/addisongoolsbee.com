import { Box3, Vector3 } from "three";
import { planet, uniform, type GravityField } from "../../../engine/physics3d";
import { GRAVITY, RADIUS, SLING, SPAWN, surfaceRadius } from "../terrain";
import { cross, headingTowards, normalize, scale, sub, surfacePoint, tangent } from "../vec";

export type PlanetName = "sprig" | "locket" | "hoop" | "cube" | "inkwell";
export type Where = PlanetName | "moon" | "space";

export const PULL = 9;
export const MOON_RANGE = 56;

const up = normalize(SLING);
const ahead = normalize(tangent(sub(SLING, scale(SPAWN, RADIUS)), up));
const side = cross(up, ahead);
const local = (a: number, u: number, s: number) =>
  new Vector3(...scale(SLING, surfaceRadius(SLING))).addScaledVector(new Vector3(...ahead), a).addScaledVector(new Vector3(...up), u).addScaledVector(new Vector3(...side), s);

export const MOON_UP = new Vector3(...up);
export const SLING_AT = new Vector3(...scale(SLING, surfaceRadius(SLING)));
const homeDir = surfacePoint(normalize(SLING), headingTowards(normalize(SLING), SPAWN), 3.5 / RADIUS);
const HOME_AT = new Vector3(...scale(homeDir, surfaceRadius(homeDir)));

export const SPRIG = { center: local(26, 18, 0), radius: 3.2, pull: 15, hold: 7, range: 11 };
const GAP = new Vector3(0, 1, 0);
export const LOCKET = { center: SPRIG.center.clone().addScaledVector(GAP, 15.6), radius: 5, inner: 4.3, core: 1.3, hole: 0.42, range: 14 };
export const STREAM = { half: 1.6, from: SPRIG.radius + 1.5, to: 15.6 - LOCKET.radius - 1.5, pull: 21, falloff: 0.3 };
export const HOOP = { center: local(64, 22, -6), radius: 3, range: 6.5, inside: 5.5, outside: 9, rail: 0.7, thick: 0.3, clear: 3.8 };
export const CUBE = { center: local(48, 46, -28), half: 3.2, depth: 3.5, falloff: 1.4 };
export const INKWELL = { center: local(22, 36, -30), radius: 4.5, range: 11 };

export const CENTERS: Record<PlanetName, Vector3> = {
  sprig: SPRIG.center,
  locket: LOCKET.center,
  hoop: HOOP.center,
  cube: CUBE.center,
  inkwell: INKWELL.center,
};

export const ORDER: PlanetName[] = ["sprig", "locket", "hoop", "cube", "inkwell"];

const toward = (from: Vector3, to: Vector3) => to.clone().sub(from).normalize();

export const HOLE_AXIS = toward(LOCKET.center, HOOP.center).addScaledVector(MOON_UP, 0.35).normalize();

export const RING_TOP = HOOP.center.y + HOOP.thick / 2;

function ringPoint(angle: number) {
  const r = (HOOP.inside + HOOP.outside - 0.4) / 2;
  return new Vector3(HOOP.center.x + Math.cos(angle) * r, RING_TOP, HOOP.center.z + Math.sin(angle) * r);
}

const ringAngle = (p: Vector3) => Math.atan2(p.z - HOOP.center.z, p.x - HOOP.center.x);

const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];

export interface Face {
  normal: Vector3;
}

function faceToward(dir: Vector3, skip: Vector3[] = []) {
  let best = AXES[0].clone();
  let score = -Infinity;
  for (const a of AXES)
    for (const s of [1, -1]) {
      const n = a.clone().multiplyScalar(s);
      if (skip.some((k) => k.dot(n) > 0.5)) continue;
      const d = n.dot(dir);
      if (d > score) {
        score = d;
        best = n;
      }
    }
  return best;
}

export const CUBE_ARRIVE = faceToward(toward(CUBE.center, HOOP.center).addScaledVector(MOON_UP, 0.4));
export const CUBE_ONWARD = faceToward(toward(CUBE.center, INKWELL.center), [CUBE_ARRIVE]);
export const CUBE_HOME = faceToward(MOON_UP.clone().negate(), [CUBE_ARRIVE, CUBE_ONWARD]);
export const CUBE_ROOT = CUBE_ARRIVE.clone().negate();

const onCube = (n: Vector3, a = 0, b = 0) => {
  const [u, v] = AXES.filter((x) => Math.abs(x.dot(n)) < 0.5);
  return CUBE.center.clone().addScaledVector(n, CUBE.half).addScaledVector(u, a).addScaledVector(v, b);
};

const onSphere = (center: Vector3, radius: number, dir: Vector3) => center.clone().addScaledVector(dir.clone().normalize(), radius);

export interface Spot {
  at: Vector3;
  up: Vector3;
  planet: Where;
}

const SIZES: Partial<Record<Where, number>> = { sprig: SPRIG.radius, locket: LOCKET.radius, inkwell: INKWELL.radius };

export function arrivalPitch(planet: Where) {
  const r = SIZES[planet];
  return r ? -(Math.acos(r / (r + 1.62)) * 0.75 + 0.15) : -0.3;
}

const sphereSpot = (planet: PlanetName, center: Vector3, radius: number, dir: Vector3): Spot => ({
  at: onSphere(center, radius, dir),
  up: dir.clone().normalize(),
  planet,
});

const mixDir = (...parts: [Vector3, number][]) => parts.reduce((s, [v, k]) => s.addScaledVector(v, k), new Vector3()).normalize();

const fromMoon = (c: Vector3) => toward(c, SLING_AT);

export const LANDINGS: Record<Where, Spot> = {
  moon: { at: HOME_AT.clone(), up: HOME_AT.clone().normalize(), planet: "moon" },
  space: { at: HOME_AT.clone(), up: HOME_AT.clone().normalize(), planet: "moon" },
  sprig: sphereSpot("sprig", SPRIG.center, SPRIG.radius, mixDir([fromMoon(SPRIG.center), 1], [MOON_UP, 1.2])),
  locket: sphereSpot("locket", LOCKET.center, LOCKET.radius, mixDir([toward(LOCKET.center, SPRIG.center), 1], [MOON_UP, 0.8])),
  hoop: { at: ringPoint(ringAngle(LOCKET.center)), up: new Vector3(0, 1, 0), planet: "hoop" },
  cube: { at: onCube(CUBE_ARRIVE, 0.8, -0.6), up: CUBE_ARRIVE.clone(), planet: "cube" },
  inkwell: sphereSpot("inkwell", INKWELL.center, INKWELL.radius, mixDir([toward(INKWELL.center, CUBE.center), 1], [MOON_UP, 0.9])),
};

export interface Route {
  id: string;
  from: Where;
  to: Where;
  kind: "on" | "home";
  pad: Spot;
  time: number;
}

const flightTime = (a: Vector3, b: Vector3) => Math.min(3.2, Math.max(1.9, a.distanceTo(b) / 11));

function route(id: string, kind: "on" | "home", pad: Spot, to: Where): Route {
  return { id, from: pad.planet, to, kind, pad, time: flightTime(pad.at, LANDINGS[to].at) };
}

export const ROUTES: Route[] = [
  route("sling", "on", { at: SLING_AT.clone(), up: MOON_UP.clone(), planet: "moon" }, "sprig"),
  route("sprig-home", "home", sphereSpot("sprig", SPRIG.center, SPRIG.radius, mixDir([fromMoon(SPRIG.center), 1], [toward(SPRIG.center, LOCKET.center), -0.6])), "moon"),
  route("locket-on", "on", { at: LOCKET.center.clone().addScaledVector(HOLE_AXIS, LOCKET.core), up: HOLE_AXIS.clone(), planet: "locket" }, "hoop"),
  route("locket-home", "home", sphereSpot("locket", LOCKET.center, LOCKET.radius, mixDir([fromMoon(LOCKET.center), 1], [HOLE_AXIS, -0.4])), "moon"),
  route("hoop-on", "on", { at: HOOP.center.clone().add(new Vector3(0, HOOP.radius, 0)), up: new Vector3(0, 1, 0), planet: "hoop" }, "cube"),
  route("hoop-home", "home", { at: HOOP.center.clone().add(new Vector3(0, -HOOP.radius, 0)), up: new Vector3(0, -1, 0), planet: "hoop" }, "moon"),
  route("cube-on", "on", { at: onCube(CUBE_ONWARD), up: CUBE_ONWARD.clone(), planet: "cube" }, "inkwell"),
  route("cube-home", "home", { at: onCube(CUBE_HOME), up: CUBE_HOME.clone(), planet: "cube" }, "moon"),
  route("inkwell-home", "home", sphereSpot("inkwell", INKWELL.center, INKWELL.radius, mixDir([fromMoon(INKWELL.center), 1], [toward(INKWELL.center, CUBE.center), -0.8])), "moon"),
];

export interface Find {
  item: string;
  label: string;
  spot: Spot;
}

export const FINDS: Find[] = [
  { item: "sky-pear", label: "Tiny pear", spot: sphereSpot("sprig", SPRIG.center, SPRIG.radius, mixDir([fromMoon(SPRIG.center).cross(toward(SPRIG.center, LOCKET.center)), 1], [fromMoon(SPRIG.center), -0.4])) },
  { item: "sky-echo", label: "Bottled echo", spot: { at: LOCKET.center.clone().addScaledVector(mixDir([HOLE_AXIS, -1], [MOON_UP, 0.3]), LOCKET.core), up: mixDir([HOLE_AXIS, -1], [MOON_UP, 0.3]), planet: "locket" } },
  { item: "sky-grit", label: "Ring grit", spot: { at: ringPoint(ringAngle(LOCKET.center) + Math.PI / 2), up: new Vector3(0, 1, 0), planet: "hoop" } },
  { item: "sky-root", label: "Square root", spot: { at: onCube(CUBE_ROOT, -1.1, 0.9), up: CUBE_ROOT.clone(), planet: "cube" } },
  { item: "sky-night", label: "Scrap of night", spot: sphereSpot("inkwell", INKWELL.center, INKWELL.radius, toward(INKWELL.center, CUBE.center).cross(MOON_UP)) },
];

export const SPRIG_GAP = sphereSpot("sprig", SPRIG.center, SPRIG.radius, GAP);

export const TREE = sphereSpot("sprig", SPRIG.center, SPRIG.radius, mixDir([fromMoon(SPRIG.center).cross(toward(SPRIG.center, LOCKET.center)), -1], [MOON_UP, 0.4]));
export const GROVE = sphereSpot("sprig", SPRIG.center, SPRIG.radius, mixDir([fromMoon(SPRIG.center), 0.3], [MOON_UP, -1]));

export interface JugSpot {
  spot: Spot;
  fill: number;
  capped: boolean;
}

export const JUGS: JugSpot[] = [
  { spot: sphereSpot("sprig", SPRIG.center, SPRIG.radius, mixDir([TREE.up, 1], [fromMoon(SPRIG.center), 0.7])), fill: 0.6, capped: false },
  { spot: { at: ringPoint(ringAngle(LOCKET.center) - Math.PI / 2), up: new Vector3(0, 1, 0), planet: "hoop" }, fill: 1, capped: true },
  { spot: { at: onCube(CUBE_ARRIVE, -1.5, 1.4), up: CUBE_ARRIVE.clone(), planet: "cube" }, fill: 0.5, capped: true },
];

export interface Fields {
  list: GravityField[];
  owner: Where[];
}

function ringBoxes() {
  const { center: c, clear, outside } = HOOP;
  const far = outside + 0.5;
  const y0 = RING_TOP - 0.3;
  const y1 = RING_TOP + 3;
  const box = (x0: number, x1: number, z0: number, z1: number) => new Box3(new Vector3(c.x + x0, y0, c.z + z0), new Vector3(c.x + x1, y1, c.z + z1));
  return [box(clear, far, -far, far), box(-far, -clear, -far, far), box(-clear, clear, clear, far), box(-clear, clear, -far, -clear)];
}

function cubeBoxes() {
  const { center: c, half: h, depth } = CUBE;
  const out: { region: Box3; g: Vector3 }[] = [];
  for (const a of AXES)
    for (const s of [1, -1]) {
      const n = a.clone().multiplyScalar(s);
      const lo = c.clone().subScalar(h);
      const hi = c.clone().addScalar(h);
      const k = a.x ? "x" : a.y ? "y" : "z";
      const near = c[k] + s * h;
      const far = c[k] + s * (h + depth);
      lo[k] = Math.min(near, far);
      hi[k] = Math.max(near, far);
      out.push({ region: new Box3(lo, hi), g: n.multiplyScalar(-PULL) });
    }
  return out;
}

export function skyFields(): Fields {
  const list: GravityField[] = [];
  const owner: Where[] = [];
  const add = (f: GravityField, w: Where) => {
    list.push(f);
    owner.push(w);
  };
  add(planet(new Vector3(), RADIUS, GRAVITY, MOON_RANGE, "moon"), "moon");
  add(planet(SPRIG.center, SPRIG.hold, SPRIG.pull, SPRIG.range, "sprig"), "sprig");
  const c = SPRIG.center;
  const { half, from, to, pull, falloff } = STREAM;
  add(uniform(GAP.clone().multiplyScalar(pull), new Box3(new Vector3(c.x - half, c.y + from, c.z - half), new Vector3(c.x + half, c.y + to, c.z + half)), falloff), "space");
  add(planet(LOCKET.center, LOCKET.radius, PULL, LOCKET.range, "locket"), "locket");
  add(planet(HOOP.center, HOOP.radius, PULL, HOOP.range, "hoop"), "hoop");
  for (const region of ringBoxes()) add(uniform(new Vector3(0, -PULL, 0), region, 0.6), "hoop");
  for (const { region, g } of cubeBoxes()) add(uniform(g, region, CUBE.falloff), "cube");
  add(planet(INKWELL.center, INKWELL.radius, PULL, INKWELL.range, "inkwell"), "inkwell");
  return { list, owner };
}
