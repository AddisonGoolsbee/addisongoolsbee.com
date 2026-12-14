import { Vector3 } from "three";
import type { Body, CharacterController } from "../../../engine/physics3d";

export const ICE = { grip: 3.4, drag: 0.22, top: 15, carry: 6.2, land: 0.45 };

export function createCarry(character: CharacterController) {
  const down = new Vector3();
  let on = false;
  return {
    start() {
      on = true;
    },
    stop() {
      on = false;
    },
    get on() {
      return on;
    },
    step() {
      if (!on) return;
      const c = character;
      const v = c.body.velocity;
      const near = v.dot(c.up) < 0 && !!c.world.raycast(c.body.position, down.copy(c.up).negate(), c.ride + ICE.land, (x) => x !== c.body && x !== c.legs);
      if (near || c.grounded) on = false;
      else c.launch(v, 3 / 60);
    },
  };
}

export function createIce(character: CharacterController, ice: Set<Body>, o: { top?: number; drag?: number } = {}) {
  const top = o.top ?? ICE.top;
  const drag = o.drag ?? ICE.drag;
  const slide = new Vector3();
  const normal = new Vector3();
  const base = new Vector3();
  const g = new Vector3();
  const fwd = new Vector3();
  const right = new Vector3();
  const wish = new Vector3();
  let on = false;
  const carry = createCarry(character);
  let jumps = character.jumps;

  const step = (h: number) => {
    const c = character;
    const v = c.body.velocity;
    const jumped = c.jumps !== jumps;
    jumps = c.jumps;
    const body = c.grounded ? c.ground?.body : null;
    if (!body || !ice.has(body)) {
      if (on && jumped) {
        const rise = v.clone().sub(base).dot(c.up);
        v.copy(base).add(slide).addScaledVector(c.up, rise);
      }
      if (on && !c.grounded && slide.length() > ICE.carry) carry.start();
      on = false;
      carry.step();
      return;
    }
    carry.stop();
    normal.copy(c.ground!.normal);
    body.pointVelocity(c.body.position, base);
    if (!on) slide.copy(v).sub(base).projectOnPlane(normal);
    on = true;
    c.world.gravityAt(c.body.position, g).projectOnPlane(normal);
    c.heading(fwd);
    right.crossVectors(fwd, c.up);
    wish.set(0, 0, 0).addScaledVector(fwd, c.input.z).addScaledVector(right, c.input.x).projectOnPlane(normal);
    if (wish.lengthSq() > 1) wish.normalize();
    slide.addScaledVector(g, h).addScaledVector(wish, ICE.grip * h).multiplyScalar(1 - drag * h).projectOnPlane(normal);
    if (slide.length() > top) slide.setLength(top);
    const along = v.clone().sub(base).dot(normal);
    v.copy(base).add(slide).addScaledVector(normal, along);
  };

  return {
    step,
    get on() {
      return on;
    },
    get speed() {
      return on ? slide.length() : 0;
    },
    reset() {
      on = false;
      carry.stop();
      slide.set(0, 0, 0);
    },
  };
}
