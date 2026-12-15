import type { Vector3 } from "three";
import type { Target } from "../../engine/interact";
import type { Body, Grabber, HoldPose } from "../../engine/physics3d";
import type { Loose } from "./physics";

export function looseTarget(l: Loose, i: number, grabber: Grabber, eye: () => Vector3, grab: (body: Body, point: Vector3, pose?: HoldPose) => void): Target {
  return {
    id: `${l.kind}-${i}`,
    label: l.kind === "jug" ? "Water jug" : "Rock",
    object: l.object,
    assist: l.kind === "rock" ? 0.9 : 0.5,
    enabled: () => !l.body.held && !grabber.held,
    within: () => grabber.reaches(l.body, eye()),
    act: () => grab(l.body, l.body.position.clone(), l.kind === "jug" ? { upright: true, centre: true } : undefined),
  };
}
