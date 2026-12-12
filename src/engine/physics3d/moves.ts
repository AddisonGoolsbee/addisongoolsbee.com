import { Vector3 } from "three";
import type { CharacterController, MoveInput } from "./controller";

export const MOVES = {
  cut: 0.42,
  cutWindow: 0.45,
  long: { speed: 10.5, rise: 4.8, fast: 0.6, memory: 0.22 },
  high: { rise: 1.38, back: 2.4 },
  pound: { hang: 0.2, speed: 20, after: 0.14, airborne: 0.12 },
  kick: { out: 6.2, rise: 1.15, slide: 2.2, grace: 0.12, wall: 0.35, hold: 0.24 },
  spin: { lift: 4.6, time: 0.42 },
};

export type MoveState = "ground" | "air" | "jump" | "long" | "high" | "hang" | "pound" | "kick" | "boost" | "launch";
export type MoveKind = "jump" | "long" | "high" | "pound" | "slam" | "kick" | "spin" | "land" | "boost";

export interface MoveEvent {
  kind: MoveKind;
  point: Vector3;
  normal: Vector3;
  speed: number;
}

const tmp = new Vector3();
const flat = new Vector3();
const side = new Vector3();

export class Moves {
  state: MoveState = "ground";
  spin = 0;
  spun = false;
  readonly wall = new Vector3();
  private wallT = 1;
  private t = 0;
  private press = { jump: false, crouch: false, release: false };
  private was = { jump: false, crouch: false };
  private held: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false };
  private jumps: number;
  private landed: number;
  private fast = 0;
  private fastT = 0;
  private fall = 0;
  private listeners = new Set<(e: MoveEvent) => void>();
  private off: () => void;

  constructor(readonly character: CharacterController) {
    this.jumps = character.jumps;
    this.landed = character.landed;
    this.off = character.world.onStep((h) => this.step(h));
  }

  input(i: MoveInput) {
    if (i.jump && !this.was.jump) this.press.jump = true;
    if (!i.jump && this.was.jump) this.press.release = true;
    if (i.crouch && !this.was.crouch) this.press.crouch = true;
    this.was.jump = i.jump;
    this.was.crouch = !!i.crouch;
    Object.assign(this.held, i);
  }

  on(fn: (e: MoveEvent) => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  boost(velocity: Vector3, hold = 0.25) {
    this.character.launch(velocity, hold / 0.85);
    this.enter("boost");
    this.spun = false;
    this.emit("boost", velocity.length());
  }

  launched() {
    this.enter("launch");
  }

  reset() {
    this.enter("ground");
    this.spin = 0;
    this.spun = false;
    this.press.jump = this.press.crouch = this.press.release = false;
    this.jumps = this.character.jumps;
    this.landed = this.character.landed;
    this.fast = 0;
  }

  get pounding() {
    return this.state === "hang" || this.state === "pound";
  }

  dispose() {
    this.off();
    this.listeners.clear();
  }

  private enter(s: MoveState) {
    this.state = s;
    this.t = 0;
  }

  private emit(kind: MoveKind, speed = 0, normal?: Vector3) {
    const c = this.character;
    const e: MoveEvent = { kind, point: c.feet, normal: (normal ?? c.up).clone(), speed };
    for (const fn of this.listeners) fn(e);
  }

  private up(v: Vector3) {
    return v.dot(this.character.up);
  }

  private setUp(v: Vector3, along: number) {
    v.addScaledVector(this.character.up, along - this.up(v));
  }

  private gravity() {
    return Math.max(1, this.character.world.gravityAt(this.character.body.position, tmp).length());
  }

  private touchWall() {
    const c = this.character;
    const b = c.body;
    for (const m of c.world.contacts(b)) {
      const n = m.b === b ? m.normal : tmp.copy(m.normal).negate();
      if (Math.abs(n.dot(c.up)) > MOVES.kick.wall) continue;
      this.wall.copy(n).addScaledVector(c.up, -n.dot(c.up)).normalize();
      return true;
    }
    return false;
  }

  private step(h: number) {
    const c = this.character;
    const v = c.body.velocity;
    const press = this.press;
    this.t += h;
    this.spin = Math.max(0, this.spin - h);
    flat.copy(v).addScaledVector(c.up, -this.up(v));
    const speed = flat.length();
    this.fastT += h;
    if (speed >= this.fast || this.fastT > MOVES.long.memory) {
      this.fast = speed;
      this.fastT = 0;
    }
    this.wallT = this.touchWall() ? 0 : this.wallT + h;

    const jumped = c.jumps !== this.jumps;
    this.jumps = c.jumps;
    const landed = c.landed !== this.landed;
    this.landed = c.landed;

    if (landed) {
      const was = this.state;
      this.spun = false;
      if (was === "pound") this.emit("slam", this.fall);
      else this.emit("land", this.fall);
      this.enter("ground");
      if (was === "pound") this.t = -MOVES.pound.after;
    }
    if (!c.grounded) this.fall = Math.max(0, -this.up(v));
    else if (!jumped) this.fall = 0;

    if (jumped) {
      press.jump = false;
      press.release = false;
      const top = c.o.speed * c.o.sprint;
      if (this.held.crouch && this.fast > top * MOVES.long.fast) {
        const dir = flat.lengthSq() > 1e-4 ? flat.normalize() : c.heading(flat);
        const air = (2 * MOVES.long.rise) / this.gravity();
        const vel = dir.multiplyScalar(MOVES.long.speed).addScaledVector(c.up, MOVES.long.rise);
        c.launch(vel, air);
        this.enter("long");
        this.emit("long", MOVES.long.speed);
      } else if (this.held.crouch) {
        const back = c.heading(flat).multiplyScalar(-MOVES.high.back);
        const rise = c.o.jump * MOVES.high.rise;
        c.launch(back.addScaledVector(c.up, rise), Math.min(0.5, rise / this.gravity()));
        this.enter("high");
        this.spin = MOVES.spin.time * 1.4;
        this.emit("high", rise);
      } else {
        this.enter("jump");
        this.emit("jump", c.o.jump);
      }
      press.crouch = false;
      return;
    }

    if (c.grounded && this.state !== "ground" && this.state !== "launch") this.enter("ground");
    if (!c.grounded && this.state === "ground") this.enter("air");
    if (this.state === "launch" && !c.launched) this.enter(c.grounded ? "ground" : "air");

    if (press.release) {
      press.release = false;
      if (this.state === "jump" && this.t < MOVES.cutWindow && this.up(v) > 0) this.setUp(v, this.up(v) * MOVES.cut);
    }

    const airborne = !c.grounded && this.state !== "launch";
    if (press.crouch) {
      press.crouch = false;
      if (airborne && !this.pounding && (c.airTime > MOVES.pound.airborne || this.state !== "air")) {
        c.launch(v.set(0, 0, 0), 0);
        this.enter("hang");
        this.spin = MOVES.pound.hang;
        this.emit("pound");
      }
    }

    if (press.jump) {
      press.jump = false;
      if (airborne && !this.pounding) {
        if (this.wallT < MOVES.kick.grace) {
          const rise = c.o.jump * MOVES.kick.rise;
          const vel = tmp.copy(this.wall).multiplyScalar(MOVES.kick.out).addScaledVector(c.up, rise);
          c.launch(vel, MOVES.kick.hold / 0.85);
          this.enter("kick");
          this.spun = false;
          this.wallT = 1;
          this.emit("kick", vel.length(), this.wall);
        } else if (!this.spun) {
          this.spun = true;
          this.spin = MOVES.spin.time;
          if (this.up(v) < MOVES.spin.lift) this.setUp(v, MOVES.spin.lift);
          this.emit("spin", MOVES.spin.lift);
        }
      }
    }

    if (this.state === "hang") {
      v.set(0, 0, 0);
      if (this.t >= MOVES.pound.hang) this.enter("pound");
    } else if (this.state === "pound") {
      v.copy(c.up).multiplyScalar(-MOVES.pound.speed);
    } else if (airborne && this.wallT < MOVES.kick.grace && this.up(v) < -MOVES.kick.slide) {
      const fwd = c.heading(tmp);
      const into = fwd.dot(this.wall) * this.held.z + side.crossVectors(fwd, c.up).dot(this.wall) * this.held.x;
      if (into < -0.2) this.setUp(v, -MOVES.kick.slide);
    }
    if (this.state === "ground" && this.t < 0) v.addScaledVector(flat, -Math.min(1, h * 30));
  }
}
