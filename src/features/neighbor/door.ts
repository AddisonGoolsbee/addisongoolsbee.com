import type { Vector3 } from "three";

export const HOUSE_DOOR = { width: 0.9, height: 2.05, plane: 7, wall: 0.3 };
export const HOUSE_OPENING = { offset: 0, radius: 1.2 };
export const CROSS_PAST = 0.05;
export const CRATE_DOOR = 14;

export const outOfHouse = (feet: Vector3, velocity: Vector3) => feet.z > HOUSE_DOOR.plane + CROSS_PAST && Math.abs(feet.x) < HOUSE_DOOR.width / 2 && velocity.z > 0;
export const outBack = (feet: Vector3, velocity: Vector3) => feet.z < -HOUSE_DOOR.plane - CROSS_PAST && Math.abs(feet.x) < HOUSE_DOOR.width / 2 && velocity.z < 0;
export const intoCrate = (feet: Vector3, velocity: Vector3) => feet.z > CRATE_DOOR + CROSS_PAST && Math.abs(feet.x) < HOUSE_DOOR.width / 2 && velocity.z > 0;
