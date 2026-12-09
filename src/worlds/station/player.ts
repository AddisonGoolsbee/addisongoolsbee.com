import * as THREE from "three";
import { CharacterController, Grabber, type World } from "../../engine/physics3d";

export const STAND = { height: 1.75, eye: 1.62 };
export const CROUCH = { height: 0.98, eye: 0.78 };
export const THRUST = 3.4;
export const DRIFT_MAX = 3.6;

export class Player {
  controller: CharacterController;
  grabber: Grabber;
  crouched = false;
  private eyeOffset = { value: STAND.eye, vel: 0 };

  constructor(
    readonly world: World,
    feet: THREE.Vector3,
  ) {
    this.controller = this.make(feet, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), STAND);
    this.grabber = new Grabber(world, this.controller.body);
  }

  private make(feet: THREE.Vector3, up: THREE.Vector3, forward: THREE.Vector3, size: typeof STAND) {
    return new CharacterController(this.world, { position: feet, up, forward, height: size.height, eye: size.eye, speed: 3.6, run: 6 });
  }

  crouch(on: boolean) {
    if (on === this.crouched) return;
    const c = this.controller;
    const velocity = c.body.velocity.clone();
    const held = this.grabber.release();
    const next = this.make(c.feet, c.up.clone(), c.forward.clone(), on ? CROUCH : STAND);
    next.yaw = c.yaw;
    next.body.velocity.copy(velocity);
    c.dispose();
    this.controller = next;
    this.grabber = new Grabber(this.world, next.body);
    this.crouched = on;
    return held;
  }

  get feet() {
    return this.controller.feet;
  }

  eye(alpha: number, dt: number, calm: boolean, out = new THREE.Vector3()) {
    const c = this.controller;
    const target = this.crouched ? CROUCH.eye : STAND.eye;
    if (calm) this.eyeOffset.value = target;
    else {
      this.eyeOffset.vel += (180 * (target - this.eyeOffset.value) - 22 * this.eyeOffset.vel) * dt;
      this.eyeOffset.value += this.eyeOffset.vel * dt;
    }
    out.lerpVectors(c.body.previous.position, c.body.position, alpha);
    return out.addScaledVector(c.up, this.eyeOffset.value - c.ride);
  }

  drift(dir: THREE.Vector3, dt: number) {
    const v = this.controller.body.velocity.clone();
    if (dir.lengthSq() > 0) v.addScaledVector(dir.clone().normalize(), THRUST * dt);
    else v.multiplyScalar(Math.exp(-0.35 * dt));
    if (v.length() > DRIFT_MAX) v.setLength(DRIFT_MAX);
    this.controller.launch(v, 0.12);
  }

  dispose() {
    this.grabber.release();
    this.controller.dispose();
  }
}
