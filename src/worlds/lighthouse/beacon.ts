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
  const shaft: Shaft = { from: o.base.clone(), dir: o.up.clone().normalize(), radius: BEACON.radius, hold: [RIDE_UP + 0.4, BEACON.cut + 6], drift: 0.8 };
  const frame = frameOf("beacon", "moon");
  let gone = false;
  let shown = 0;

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
      if (o.playing() && o.open() && ride.inside(shaft) && ride.leaning(shaft)) ride.start(shaft);
      return;
    }
    if (ride.step(h) === "low") ride.stop();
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
