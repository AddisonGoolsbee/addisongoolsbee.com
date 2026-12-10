import * as THREE from "three";
import { CharacterController, Grabber, type World } from "../../engine/physics3d";

export class Player {
  readonly controller: CharacterController;
  readonly grabber: Grabber;

  constructor(world: World, feet: THREE.Vector3) {
    this.controller = new CharacterController(world, { position: feet, height: 1.75, eye: 1.62, crouch: 0.98, speed: 3.6, sprint: 1.65 });
    this.grabber = new Grabber(world, this.controller.body);
  }

  get feet() {
    return this.controller.feet;
  }

  dispose() {
    this.grabber.release();
    this.controller.dispose();
  }
}
