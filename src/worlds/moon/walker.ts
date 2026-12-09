import { addScaled, cross, damp, dot, length, normalize, rotateAround, scale, tangent, type V3 } from "./vec";

export const PHYSICS = {
  gravity: 4.2,
  jumpSpeed: 5.4,
  walkSpeed: 5.5,
  sprintSpeed: 7.5,
  groundAccel: 10,
  airAccel: 1.8,
  jumpCut: 5,
  stepUp: 0.55,
  snap: 0.4,
  coyote: 0.12,
  buffer: 0.14,
  eye: 1.7,
  pitchLimit: 1.45,
};

export interface Contact {
  radius: number;
  source: number;
}

export type GroundProbe = (dir: V3, feet: number) => Contact | null;

export interface Walker {
  pos: V3;
  vel: V3;
  fwd: V3;
  pitch: number;
  grounded: boolean;
  source: number;
  coyote: number;
  buffer: number;
}

export interface WalkInput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  turn: number;
  look: number;
  jumpPressed: boolean;
  jumpHeld: boolean;
}

export interface StepResult {
  jumped: boolean;
  landed: number;
  moved: number;
}

export const idleInput = (): WalkInput => ({ moveX: 0, moveY: 0, sprint: false, turn: 0, look: 0, jumpPressed: false, jumpHeld: false });

export function createWalker(pos: V3, heading: V3): Walker {
  const up = normalize(pos);
  return { pos, vel: [0, 0, 0], fwd: normalize(tangent(heading, up)), pitch: 0, grounded: false, source: -1, coyote: 0, buffer: 0 };
}

export function basis(w: Walker) {
  const up = normalize(w.pos);
  const right = cross(w.fwd, up);
  const look = addScaled(scale(w.fwd, Math.cos(w.pitch)), up, Math.sin(w.pitch));
  return { up, right, fwd: w.fwd, look };
}

export const eyeOf = (w: Walker, height = PHYSICS.eye) => addScaled(w.pos, normalize(w.pos), height);

export const radialSpeed = (w: Walker) => dot(w.vel, normalize(w.pos));

export function stepWalker(w: Walker, input: WalkInput, dt: number, probe: GroundProbe): StepResult {
  const up = normalize(w.pos);
  w.fwd = normalize(tangent(rotateAround(w.fwd, up, -input.turn), up));
  w.pitch = Math.max(-PHYSICS.pitchLimit, Math.min(PHYSICS.pitchLimit, w.pitch + input.look));
  const right = cross(w.fwd, up);

  const mag = Math.hypot(input.moveX, input.moveY);
  const norm = mag > 1 ? 1 / mag : 1;
  const speed = input.sprint ? PHYSICS.sprintSpeed : PHYSICS.walkSpeed;
  const desired = addScaled(scale(w.fwd, input.moveY * norm * speed), right, input.moveX * norm * speed);

  let vr = dot(w.vel, up);
  let vt = tangent(w.vel, up);
  if (w.grounded || mag > 0) {
    const k = damp(w.grounded ? PHYSICS.groundAccel : PHYSICS.airAccel, dt);
    vt = addScaled(vt, addScaled(desired, vt, -1), k);
  }

  if (input.jumpPressed) w.buffer = PHYSICS.buffer;
  let jumped = false;
  if (w.buffer > 0 && (w.grounded || w.coyote > 0)) {
    vr = PHYSICS.jumpSpeed;
    w.grounded = false;
    w.coyote = 0;
    w.buffer = 0;
    jumped = true;
  }
  w.buffer = Math.max(0, w.buffer - dt);
  w.coyote = Math.max(0, w.coyote - dt);

  if (!w.grounded) {
    if (!input.jumpHeld && vr > 0) vr -= vr * damp(PHYSICS.jumpCut, dt);
    vr -= PHYSICS.gravity * dt;
  }

  w.vel = addScaled(vt, up, vr);
  const before = w.pos;
  w.pos = addScaled(w.pos, w.vel, dt);

  const wasGrounded = w.grounded;
  const nextUp = normalize(w.pos);
  const r = length(w.pos);
  const contact = probe(nextUp, r);
  let landed = 0;
  if (contact && (r <= contact.radius || (wasGrounded && r - contact.radius < PHYSICS.snap))) {
    if (!wasGrounded) landed = Math.max(0, -dot(w.vel, nextUp));
    w.pos = scale(nextUp, contact.radius);
    w.vel = tangent(w.vel, nextUp);
    w.grounded = true;
    w.source = contact.source;
  } else {
    if (wasGrounded) w.coyote = PHYSICS.coyote;
    w.grounded = false;
    w.source = -1;
  }

  w.fwd = normalize(tangent(w.fwd, nextUp));
  return { jumped, landed, moved: length(tangent(addScaled(w.pos, before, -1), nextUp)) };
}

export function sphereTop(dir: V3, center: V3, radius: number) {
  const b = dot(dir, center);
  const disc = b * b - dot(center, center) + radius * radius;
  return disc < 0 ? null : b + Math.sqrt(disc);
}

export function pushOutOfPillar(w: Walker, base: V3, radius: number, top: number, bodyRadius = 0.35) {
  const up = normalize(w.pos);
  if (length(w.pos) >= top - PHYSICS.stepUp) return 0;
  const offset = tangent(addScaled(w.pos, base, -1), up);
  const d = length(offset);
  const reach = radius + bodyRadius;
  if (d >= reach || d === 0) return 0;
  const n = scale(offset, 1 / d);
  w.pos = addScaled(w.pos, n, reach - d);
  const into = dot(w.vel, n);
  if (into < 0) w.vel = addScaled(w.vel, n, -into);
  return Math.max(1e-3, -into);
}

export function pushOutOfSphere(w: Walker, center: V3, radius: number, bodyRadius = 0.35, height = PHYSICS.eye) {
  const up = normalize(w.pos);
  const top = sphereTop(up, center, radius);
  if (top !== null && top <= length(w.pos) + PHYSICS.stepUp) return null;
  const along = Math.max(0, Math.min(height, dot(addScaled(center, w.pos, -1), up)));
  const closest = addScaled(w.pos, up, along);
  const offset = addScaled(closest, center, -1);
  const d = length(offset);
  const reach = radius + bodyRadius;
  if (d >= reach || d === 0) return null;
  const flatOffset = tangent(offset, up);
  const fl = length(flatOffset);
  const n = fl > 1e-4 ? scale(flatOffset, 1 / fl) : scale(offset, 1 / d);
  w.pos = addScaled(w.pos, n, reach - d);
  const into = dot(w.vel, n);
  if (into < 0) w.vel = addScaled(w.vel, n, -into);
  return { normal: n, speed: -into };
}
