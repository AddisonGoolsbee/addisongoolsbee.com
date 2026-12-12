import { Vector3 } from "three";
import type { Handoff } from "../../engine/handoff";
import { createLightRide, poseOf, putAt, type Shaft } from "../../engine/lightRide";
import { absolute, frameOf, relative } from "../../engine/portals";
import { edgeOpen } from "../../secrets/keys";
import type { Rig } from "../../engine/rig";
import { COMET } from "../lighthouse/routes";
import { buildDistantLighthouse } from "../lighthouse/distant";
import { glow } from "./distant";
import { LIGHT, RIDE_UP, lightDir, toLighthouse } from "./routes";

const Y = new Vector3(0, 1, 0);

export interface WaysOptions {
  rig: Rig;
  arrival: Handoff | null;
  travel(route: string, h: Handoff): void;
}

export function createWays(o: WaysOptions) {
  const { scene, world, character, look } = o.rig;
  const ride = createLightRide(character);
  const dir = lightDir();
  const shaft: Shaft = { from: LIGHT.pool.clone().addScaledVector(Y, RIDE_UP), dir, radius: LIGHT.r, hold: [0, 60] };
  scene.add(buildDistantLighthouse(toLighthouse().invert()), glow());
  let pending: Handoff | null = null;
  let via = "";
  let sent = false;

  if (o.arrival?.edge === "comet") {
    via = "comet";
    const pose = absolute(frameOf("comet", "drive-in"), o.arrival);
    putAt(character, look, pose, Y);
    ride.start(shaft, -Math.max(6, Math.hypot(...pose.velocity)), true);
  }

  const off = world.onStep((h) => {
    if (pending) return;
    if (!ride.shaft) {
      if (ride.inside(shaft) && ride.leaning(shaft) && edgeOpen("comet", "drive-in")) ride.start(shaft, 0);
      return;
    }
    if (ride.step(h) === "low") ride.stop();
  });

  return {
    get via() {
      return via;
    },
    get riding() {
      return !!ride.shaft;
    },
    frame() {
      if (!pending && ride.shaft && ride.speed > 0 && ride.s >= COMET.cut) pending = { edge: "comet", ...relative(frameOf("comet", "drive-in"), poseOf(character)) };
    },
    after() {
      if (!pending || sent) return;
      sent = true;
      o.travel("/lighthouse", pending);
    },
    dispose: off,
  };
}
