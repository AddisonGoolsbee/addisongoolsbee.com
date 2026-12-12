import { Matrix4, Object3D, Quaternion, Vector3 } from "three";
import type { EdgeId, Frame, Relative } from "../../engine/portals";
import { CARD_DIR, CARD_DISTANCE, PAD, SPAWN, surfaceRadius } from "../moon/terrain";
import { MOON_SCALE, moonMatrix } from "../station/moonBelow";
import { headingTowards, normalize, scale, tangent, type V3 } from "../moon/vec";
import { BERRY, MOON, RING, WICK } from "./layout";

const v = (p: V3) => new Vector3(p[0], p[1], p[2]);
const arr = (p: Vector3): V3 => [p.x, p.y, p.z];

const PAD_UP = v(normalize(PAD));
const TO_WICK = WICK.center.clone().sub(MOON.center).normalize();
const MOON_ROLL = (7 * Math.PI) / 6;
export const MOON_TURN = new Quaternion().setFromAxisAngle(TO_WICK, MOON_ROLL).multiply(new Quaternion().setFromUnitVectors(PAD_UP, TO_WICK));

export const fromMoon = (p: V3) => v(p).applyQuaternion(MOON_TURN).add(MOON.center);
export const turnMoon = (d: V3) => v(d).applyQuaternion(MOON_TURN);
const MOON_UNTURN = MOON_TURN.clone().invert();
export const toMoon = (p: Vector3) => p.clone().sub(MOON.center).applyQuaternion(MOON_UNTURN);

const padBase = scale(normalize(PAD), surfaceRadius(normalize(PAD)));
const padForward = normalize(tangent(headingTowards(PAD, SPAWN), normalize(PAD)));

const fromStationMatrix = new Matrix4().compose(MOON.center, MOON_TURN, new Vector3(1, 1, 1)).multiply(moonMatrix().invert());
const perigeeAt = new Vector3();
const perigeeTurn = new Quaternion();
fromStationMatrix.decompose(perigeeAt, perigeeTurn, new Vector3());

export const PERIGEE = { position: perigeeAt, quaternion: perigeeTurn, scale: 1 / MOON_SCALE };

export const fromStation = (p: V3) => v(p).applyMatrix4(fromStationMatrix);
const turnStation = (d: V3) => v(d).applyQuaternion(PERIGEE.quaternion);

const edgeScale = (edge: EdgeId) => (edge === "station-dock" || edge === "station-undock" ? PERIGEE.scale : 1);
const rescale = <T extends Relative>(r: T, k: number): T => ({ ...r, offset: scale(r.offset, k), velocity: scale(r.velocity, k) });
export const inGalaxy = <T extends Relative>(edge: EdgeId, r: T): T => rescale(r, edgeScale(edge));
export const outOfGalaxy = <T extends Relative>(edge: EdgeId, r: T): T => rescale(r, 1 / edgeScale(edge));

const cardPose = new Object3D();
cardPose.position.set(...scale(CARD_DIR, CARD_DISTANCE));
cardPose.lookAt(0, 0, 0);
export const CARD = {
  position: fromMoon(scale(CARD_DIR, CARD_DISTANCE)),
  quaternion: MOON_TURN.clone().multiply(cardPose.quaternion),
};

const surface = (body: { center: Vector3; radius: number }): Frame => {
  const up = WICK.center.clone().sub(body.center).normalize();
  return {
    origin: arr(body.center.clone().addScaledVector(up, body.radius)),
    up: arr(up),
    forward: arr(new Vector3(0, 1, 0).projectOnPlane(up).normalize()),
  };
};

const frame = (origin: Vector3, up: Vector3, forward: Vector3): Frame => ({ origin: arr(origin), up: arr(up), forward: arr(forward) });

export const GALAXY_FRAMES = {
  "moon-pad": frame(fromMoon(padBase), turnMoon(normalize(PAD)), turnMoon(padForward)),
  "station-dock": frame(fromStation([0, 0, 5]), turnStation([0, 1, 0]), turnStation([0, 0, -1])),
  "station-undock": frame(fromStation([0, 0, 5]), turnStation([0, 1, 0]), turnStation([0, 0, 1])),
  "berry-land": surface(BERRY),
  "berry-launch": surface(BERRY),
  ring: surface(RING),
  card: frame(CARD.position, new Vector3(0, 1, 0).applyQuaternion(CARD.quaternion), new Vector3(0, 0, -1).applyQuaternion(CARD.quaternion)),
} satisfies Record<string, Frame>;
