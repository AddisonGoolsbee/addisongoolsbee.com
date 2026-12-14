import { Vector3 } from "three";
import type { Handoff } from "../../engine/handoff";
import { createLightRide, poseOf, putAt, type Shaft } from "../../engine/lightRide";
import type { CharacterController, World } from "../../engine/physics3d";
import { absolute, frameOf, relative } from "../../engine/portals";
import { BEACON, RIDE_UP, WELL } from "./routes";

export interface BeaconOptions {
  world: World;
  character: CharacterController;
  look: { set(yaw: number, pitch: number): void };
  base: Vector3;
  up: Vector3;
  playing(): boolean;
  arrival: Handoff | null;
  open(): boolean;
  fade(color: string, opacity: number, ms: number): void;
  leave(h: Handoff): void;
}

export function createBeaconRide(o: BeaconOptions) {
  const ride = createLightRide(o.character);
  const shaft: Shaft = { from: o.base.clone(), dir: o.up.clone().normalize(), radius: BEACON.radius, hold: [RIDE_UP + 0.4, BEACON.cut + 6], drift: BEACON.rise, side: BEACON.sway, centre: BEACON.centre };
  const frame = frameOf("beacon", "moon");
  let gone = false;
  let shown = 0;
  let armed = !o.arrival;
  const offAxis = new Vector3();
  const inColumn = () => {
    const feet = o.character.feet;
    const a = ride.along(shaft, feet);
    return a > -0.5 && a < shaft.hold[1] && offAxis.subVectors(feet, shaft.from).addScaledVector(shaft.dir, -a).length() <= shaft.radius;
  };

  if (o.arrival?.edge === "beacon") {
    const pose = absolute(frame, o.arrival);
    putAt(o.character, o.look, pose, shaft.dir);
    ride.start(shaft, -Math.max(5, Math.hypot(...pose.velocity)), true);
    o.fade(WELL.color, 1, 0);
    shown = 1;
  }

  const off = o.world.onStep((h) => {
    if (gone) return;
    if (!ride.shaft) {
      const walkedIn = inColumn();
      if (!walkedIn) armed = true;
      if (!o.playing() || !o.open()) return;
      if (armed && walkedIn) {
        armed = false;
        ride.start(shaft, Math.max(BEACON.rise, o.character.body.velocity.dot(shaft.dir)));
      } else if (ride.inside(shaft) && ride.leaning(shaft)) ride.start(shaft);
      return;
    }
    const e = ride.step(h);
    if (e === "low") ride.stop();
    if (e === "low" || e === "out") armed = false;
  });

  return {
    get riding() {
      return !!ride.shaft;
    },
    frame() {
      if (gone) return;
      const k = ride.shaft ? Math.max(0, Math.min(1, (ride.s - BEACON.fadeFrom) / (BEACON.cut - BEACON.fadeFrom))) : 0;
      if (Math.abs(k - shown) > 0.02 || (k === 0 && shown !== 0)) {
        o.fade(WELL.color, k, shown === 1 && k < 1 ? 900 : 90);
        shown = k;
      }
      if (ride.shaft && ride.speed > 0 && ride.s >= BEACON.cut) {
        gone = true;
        o.leave({ edge: "beacon", ...relative(frame, poseOf(o.character)) });
      }
    },
    dispose: off,
  };
}
