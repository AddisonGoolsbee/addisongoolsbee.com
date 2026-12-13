import { Vector3 } from "three";
import { buildMoon } from "../../../src/worlds/moon/engine";
import { CARD_DIR, HATCH, HENGE, RADIUS, surfaceRadius } from "../../../src/worlds/moon/terrain";
import { BEACON } from "../../../src/worlds/lighthouse/routes";
import { grant, KEYS } from "../../../src/secrets/keys";
import type { Build } from "../../../src/engine/realm";
import type { Known, PlaceSpec } from "../kit/driver";
import { headlessRealm, realmProbe, type HeadlessRealm } from "../kit/realm";

const norm = (v: readonly number[]) => new Vector3(v[0], v[1], v[2]).normalize();
const hatchUp = norm(HATCH);
const hatchBase = hatchUp.clone().multiplyScalar(surfaceRadius([hatchUp.x, hatchUp.y, hatchUp.z]));
const hengeUp = norm(HENGE);
const signBase = hengeUp.clone().multiplyScalar(surfaceRadius([hengeUp.x, hengeUp.y, hengeUp.z]));
const card = norm(CARD_DIR);

export const MOON_TOP = 12;

const column = (feet: Vector3, base: Vector3, up: Vector3, radius: number, below: number, above: number) => {
  const rel = feet.clone().sub(base);
  const along = rel.dot(up);
  return along > -below && along < above && rel.addScaledVector(up, -along).length() < radius;
};

export function insideMoon(feet: Vector3) {
  const r = feet.length();
  if (r > 150) return r < 420 && feet.clone().normalize().angleTo(card) < 0.35;
  if (column(feet, hatchBase, hatchUp, 1.3, 17, 3)) return true;
  if (column(feet, signBase, hengeUp, 1.6, 1, BEACON.cut + 8)) return true;
  const dir = feet.clone().divideScalar(r);
  const s = surfaceRadius([dir.x, dir.y, dir.z]);
  return r > s - 1.2 && r < s + MOON_TOP;
}

export const grantAll = () => grant(...KEYS);

export const openMoon = (seed: number, builds: Partial<Record<string, Build>> = {}) => {
  if (seed % 2 === 0) grantAll();
  sessionStorage.setItem("moon:here", JSON.stringify([0, RADIUS, 0, 0, 0, -1, 0, 0]));
  return realmProbe(headlessRealm({ builds: { moon: buildMoon, ...builds }, first: "moon" }));
};

export const moon: PlaceSpec = {
  id: "moon",
  open: (seed) => openMoon(seed),
  inside: (feet, place) => place !== "moon" || insideMoon(feet),
  frames: 600,
};

export type MoonRealm = HeadlessRealm;

export const awayFromMoonlet = (p: { state(): { world: { bodies: { name?: string; position: Vector3 }[] }; body: { position: Vector3 } } | null }) => () => {
  const s = p.state()!;
  const m = s.world.bodies.find((b) => b.name === "moonlet");
  return !m || m.position.distanceTo(s.body.position) > 5;
};

export const nearMoon = (p: { state(): { feet: Vector3 } | null }) => (at: Vector3) => {
  const feet = p.state()!.feet;
  if (at.length() > 150 || feet.length() > 150) return;
  const up = at.clone().normalize();
  if (feet.clone().sub(at).projectOnPlane(up).length() < 8) return;
  const side = feet.clone().sub(at).projectOnPlane(up).normalize();
  const dir = up.clone().multiplyScalar(RADIUS).addScaledVector(side, 5).normalize();
  const spot = dir.clone().multiplyScalar(surfaceRadius([dir.x, dir.y, dir.z]) + 0.1);
  (window as unknown as { __moon: { stand(p: number[], toward: number[]): void } }).__moon.stand(spot.toArray(), at.toArray());
};

export const FLOAT_AWAY: Known[] = [
  { id: "F1", invariant: "rise", place: "moon" },
  { id: "F1", invariant: "bounds", place: "moon" },
];
