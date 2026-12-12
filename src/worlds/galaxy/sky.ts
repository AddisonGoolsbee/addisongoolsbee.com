import { Matrix4, Object3D, Quaternion, Vector3 } from "three";
import type { Frame } from "../../engine/portals";
import { CARD_DIR, CARD_DISTANCE, PAD, RADIUS, SPAWN, surfaceRadius } from "../moon/terrain";
import { cross, headingTowards, normalize, scale, sub, surfacePoint, tangent, type V3 } from "../moon/vec";
import { BERRY, MOON, RING, WICK } from "./layout";

const v = (p: V3) => new Vector3(p[0], p[1], p[2]);
const arr = (p: Vector3): V3 => [p.x, p.y, p.z];

const PAD_UP = v(normalize(PAD));
const TO_WICK = WICK.center.clone().sub(MOON.center).normalize();
const MOON_ROLL = (7 * Math.PI) / 6;
export const MOON_TURN = new Quaternion().setFromAxisAngle(TO_WICK, MOON_ROLL).multiply(new Quaternion().setFromUnitVectors(PAD_UP, TO_WICK));

export const fromMoon = (p: V3) => v(p).applyQuaternion(MOON_TURN).add(MOON.center);
export const turnMoon = (d: V3) => v(d).applyQuaternion(MOON_TURN);

const heading = (degrees: number): V3 => [Math.sin((degrees * Math.PI) / 180), 0, -Math.cos((degrees * Math.PI) / 180)];
export const POD_SITE: V3 = surfacePoint(SPAWN, heading(150), 0.5);
export const PERIGEE_ALTITUDE = 150;

const padBase = scale(normalize(PAD), surfaceRadius(normalize(PAD)));
const padForward = normalize(tangent(headingTowards(PAD, SPAWN), normalize(PAD)));

const stationAt: V3 = scale(POD_SITE, RADIUS + PERIGEE_ALTITUDE);
const stationOut = normalize(tangent(sub(scale(normalize(PAD), MOON.center.distanceTo(WICK.center)), stationAt), POD_SITE));
const stationRight = cross(POD_SITE, stationOut);

export const PERIGEE = {
  position: fromMoon(stationAt),
  quaternion: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(turnMoon(stationRight), turnMoon(POD_SITE), turnMoon(stationOut))),
};

export const fromStation = (p: V3) => v(p).applyQuaternion(PERIGEE.quaternion).add(PERIGEE.position);
const turnStation = (d: V3) => v(d).applyQuaternion(PERIGEE.quaternion);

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
