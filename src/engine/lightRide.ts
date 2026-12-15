import { Vector3 } from "three";
import type { CharacterController } from "./physics3d";

export interface Shaft {
  from: Vector3;
  dir: Vector3;
  radius: number;
  hold: [number, number];
  drift?: number;
  side?: number;
  centre?: number;
}

export const RIDE = { top: 13, push: 7, drag: 0.8, side: 2.4, brake: 4.5 };

export type RideEvent = "ride" | "low" | "high" | "out";

export function createLightRide(character: CharacterController) {
  let shaft: Shaft | null = null;
  let s = 0;
  let speed = 0;
  let carry: number | null = null;
  const rel = new Vector3();
  const look = new Vector3();
  const right = new Vector3();
  const wish = new Vector3();
  const v = new Vector3();

  const along = (sh: Shaft, p: Vector3) => rel.subVectors(p, sh.from).dot(sh.dir);
  const aim = () => {
    const { input, pitch, up } = character;
    character.heading(look);
    right.crossVectors(look, up);
    look.multiplyScalar(Math.cos(pitch)).addScaledVector(up, Math.sin(pitch));
    return wish.copy(look).multiplyScalar(input.z).addScaledVector(right, input.x);
  };
  const apart = (sh: Shaft, p: Vector3) => {
    const a = along(sh, p);
    return rel.addScaledVector(sh.dir, -a).length();
  };

  return {
    get shaft() {
      return shaft;
    },
    get s() {
      return s;
    },
    get speed() {
      return speed;
    },
    inside(sh: Shaft, p = character.body.position) {
      const a = along(sh, p);
      return a >= sh.hold[0] - 0.6 && a <= sh.hold[1] + 0.6 && apart(sh, p) <= sh.radius;
    },
    along: (sh: Shaft, p = character.body.position) => along(sh, p),
    leaning: (sh: Shaft) => aim().dot(sh.dir) > 0.3,
    start(sh: Shaft, axial = character.body.velocity.dot(sh.dir), carried = false) {
      shaft = sh;
      speed = axial;
      carry = carried ? axial : null;
      s = along(sh, character.body.position);
      character.fly(true);
    },
    stop() {
      if (!shaft) return;
      shaft = null;
      carry = null;
      character.fly(false);
    },
    step(h: number): RideEvent | null {
      if (!shaft) return null;
      const p = character.body.position;
      s = along(shaft, p);
      const push = aim().dot(shaft.dir);
      const drift = carry ?? shaft.drift ?? 0;
      if (Math.abs(push) > 0.15) speed += push * RIDE.push * h;
      else speed = drift + (speed - drift) * Math.exp(-RIDE.drag * h);
      speed = Math.max(-RIDE.top, Math.min(RIDE.top, speed));
      const [lo, hi] = shaft.hold;
      if (speed > 0) speed = Math.min(speed, Math.sqrt(2 * RIDE.brake * Math.max(0, hi - s)));
      if (speed < 0) speed = Math.max(speed, -Math.sqrt(2 * RIDE.brake * Math.max(0, s - lo)));
      wish.addScaledVector(shaft.dir, -push).multiplyScalar(shaft.side ?? RIDE.side);
      rel.subVectors(p, shaft.from).addScaledVector(shaft.dir, -s);
      v.copy(shaft.dir).multiplyScalar(speed).add(wish).addScaledVector(rel, -(shaft.centre ?? 0));
      character.body.velocity.copy(v);
      if (rel.length() > shaft.radius) {
        this.stop();
        return "out";
      }
      if (s >= hi - 0.05 && speed >= 0) {
        carry = null;
        return "high";
      }
      if (s <= lo + 0.05 && speed <= 0) {
        carry = null;
        return "low";
      }
      return "ride";
    },
  };
}

export type LightRide = ReturnType<typeof createLightRide>;

export interface Posed {
  position: [number, number, number];
  look: [number, number, number];
  velocity: [number, number, number];
}

export function poseOf(character: CharacterController, up = character.up): Posed {
  const look = character.heading(new Vector3()).multiplyScalar(Math.cos(character.pitch)).addScaledVector(character.up, Math.sin(character.pitch));
  const feet = character.body.position.clone().addScaledVector(up, -character.ride);
  return { position: feet.toArray(), look: look.toArray(), velocity: character.body.velocity.toArray() };
}

export function putAt(character: CharacterController, look: { set(yaw: number, pitch: number): void }, pose: Posed, up: Vector3) {
  const dir = new Vector3(...pose.look);
  const flat = dir.clone().projectOnPlane(up);
  if (flat.lengthSq() > 1e-6) character.forward.copy(flat.normalize());
  character.teleport(new Vector3(...pose.position), up);
  character.yaw = 0;
  look.set(0, Math.asin(Math.max(-1, Math.min(1, dir.normalize().dot(up)))));
  character.body.velocity.set(...pose.velocity);
}
