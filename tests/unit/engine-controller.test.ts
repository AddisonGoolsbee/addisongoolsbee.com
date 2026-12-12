import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Quaternion, Scene, Vector3 } from "three";
import { createJug } from "../../src/engine/props/jug";
import {
  CHARACTER,
  CharacterController,
  GRAB,
  World,
  box,
  dominantField,
  flight,
  gravityAt,
  planet,
  solveLaunch,
  sphere,
  uniform,
} from "../../src/engine/physics3d";
import { VIEW, viewFov, widenFov } from "../../src/engine/view";

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

function flat() {
  const w = new World({ gravity: [uniform(v(0, -9.81, 0))] });
  w.add({ shape: box(60, 1, 60), kind: "static", position: v(0, -0.5, 0) });
  return w;
}

const run = (w: World, seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds / w.fixed); i++) {
    each?.();
    w.fixedStep();
  }
};

describe("character controller", () => {
  it("floats at ride height and walks at its speed", () => {
    const w = flat();
    const c = new CharacterController(w, { position: v(0, 0, 0) });
    run(w, 1);
    expect(c.grounded).toBe(true);
    expect(Math.abs(c.feet.y)).toBeLessThan(0.03);
    c.input = { x: 0, z: 1, run: false, jump: false };
    run(w, 1);
    const start = c.body.position.z;
    run(w, 1);
    expect(start - c.body.position.z).toBeCloseTo(4.2, 0);
  });

  it("reaches full speed in about 0.08 s and stops in about 0.06 s, sprinting at 1.6 times", () => {
    const w = flat();
    const c = new CharacterController(w, { position: v(0, 0, 0) });
    run(w, 1);
    const speed = () => Math.hypot(c.body.velocity.x, c.body.velocity.z);
    const timeTo = (done: () => boolean) => {
      let t = 0;
      while (!done() && t < 1) {
        w.fixedStep();
        t += w.fixed;
      }
      return t;
    };
    c.input = { x: 0, z: 1, run: false, jump: false };
    const up = timeTo(() => speed() > CHARACTER.speed * 0.98);
    expect(up).toBeGreaterThan(0.05);
    expect(up).toBeLessThan(0.11);
    run(w, 0.5);
    c.input = { x: 0, z: 0, run: false, jump: false };
    const down = timeTo(() => speed() < 0.05);
    expect(down).toBeGreaterThan(0.03);
    expect(down).toBeLessThan(0.09);
    c.input = { x: 0, z: 1, run: true, jump: false };
    run(w, 0.5);
    expect(speed()).toBeCloseTo(CHARACTER.speed * 1.6, 1);
    expect(c.sprinting).toBe(true);
  });

  it("steers in the air at about 30 percent of ground control", () => {
    const sideways = (airborne: boolean) => {
      const w = flat();
      const c = new CharacterController(w, { position: v(0, airborne ? 30 : 0, 0) });
      run(w, airborne ? 0.2 : 1);
      c.input = { x: 1, z: 0, run: false, jump: false };
      run(w, 0.03);
      return c.body.velocity.x;
    };
    expect(sideways(true) / sideways(false)).toBeCloseTo(0.3, 1);
  });

  it("buffers a jump pressed about 100 ms before landing but not 250 ms before, and allows one 60 ms after walking off", () => {
    const drop = (pressAt: number) => {
      const w = flat();
      const c = new CharacterController(w, { position: v(0, 2.2, 0) });
      while (c.feet.y > pressAt) w.fixedStep();
      expect(c.grounded).toBe(false);
      c.input = { x: 0, z: 0, run: false, jump: true };
      w.fixedStep();
      c.input = { x: 0, z: 0, run: false, jump: false };
      run(w, 0.6);
      return c.jumps;
    };
    expect(drop(0.85)).toBe(1);
    expect(drop(1.9)).toBe(0);
    const ledge = new World({ gravity: [uniform(v(0, -9.81, 0))] });
    ledge.add({ shape: box(4, 1, 4), kind: "static", position: v(0, -0.5, 0) });
    const d = new CharacterController(ledge, { position: v(0, 0, 1.5) });
    run(ledge, 0.5);
    d.input = { x: 0, z: -1, run: false, jump: false };
    let off = 0;
    while (d.grounded && off < 3) {
      ledge.fixedStep();
      off += ledge.fixed;
    }
    run(ledge, 0.06);
    d.input = { x: 0, z: -1, run: false, jump: true };
    run(ledge, 0.05);
    expect(d.jumps).toBe(1);
    const e = new CharacterController(ledge, { position: v(10, 0, 0) });
    expect(e.jumps).toBe(0);
  });

  it("places the camera at eye height with a small bob and a sprint FOV kick, both off under reduced motion", () => {
    const sample = (reduced: boolean) => {
      const w = flat();
      const c = new CharacterController(w, { position: v(0, 0, 0) });
      const cam = new PerspectiveCamera(70);
      run(w, 1);
      c.input = { x: 0, z: 1, run: true, jump: false };
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < 90; i++) {
        w.fixedStep();
        c.place(cam, 0, 1, w.fixed, { fov: 70, reduced });
        if (i > 30) {
          lo = Math.min(lo, cam.position.y);
          hi = Math.max(hi, cam.position.y);
        }
      }
      return { bob: hi - lo, fov: cam.fov, eye: (hi + lo) / 2 };
    };
    const lively = sample(false);
    expect(lively.bob).toBeGreaterThan(0.03);
    expect(lively.bob).toBeLessThan(0.08);
    expect(lively.fov).toBeGreaterThan(75);
    expect(lively.eye).toBeCloseTo(CHARACTER.eye, 1);
    const calm = sample(true);
    expect(calm.bob).toBeLessThan(0.01);
    expect(calm.fov).toBe(70);
  });

  it("crouches lower and slower, cannot stand up under a low ceiling, and flies freely in zero g", () => {
    const w = flat();
    w.add({ shape: box(4, 0.2, 4), kind: "static", position: v(0, 1.5, -6) });
    const c = new CharacterController(w, { position: v(0, 0, 0) });
    const cam = new PerspectiveCamera(70);
    run(w, 1);
    c.input = { x: 0, z: 0, run: false, jump: false, crouch: true };
    run(w, 0.6, () => c.place(cam, 0, 1, w.fixed, { fov: 70, reduced: true }));
    expect(c.crouched).toBe(true);
    expect(cam.position.y).toBeLessThan(1.1);
    c.input = { x: 0, z: 1, run: false, jump: false, crouch: true };
    run(w, 2.6);
    expect(Math.hypot(c.body.velocity.x, c.body.velocity.z)).toBeCloseTo(CHARACTER.speed * CHARACTER.crouchSpeed, 1);
    expect(c.body.position.z).toBeLessThan(-5);
    c.input = { x: 0, z: 0, run: false, jump: false, crouch: false };
    run(w, 0.3);
    expect(c.crouched).toBe(true);
    const space = new World();
    const f = new CharacterController(space, { position: v(0, 0, 0) });
    f.fly(true);
    f.pitch = Math.PI / 2;
    f.input = { x: 0, z: 1, run: false, jump: false };
    run(space, 1);
    expect(f.body.position.y).toBeGreaterThan(3);
    f.input = { x: 0, z: 0, run: false, jump: false };
    run(space, 0.6);
    expect(f.body.velocity.length()).toBeLessThan(0.05);
  });

  it("jumps once per press and lands again", () => {
    const w = flat();
    const c = new CharacterController(w, { position: v(0, 0, 0) });
    run(w, 0.5);
    let peak = 0;
    c.input = { x: 0, z: 0, run: false, jump: true };
    run(w, 1.4, () => (peak = Math.max(peak, c.feet.y)));
    c.input = { x: 0, z: 0, run: false, jump: false };
    run(w, 0.5);
    expect(c.jumps).toBe(1);
    expect(peak).toBeGreaterThan(1.1);
    expect(c.grounded).toBe(true);
  });

  it("jumps the same whether Space is tapped or held, as high as the gravity allows", () => {
    const jump = (g: number, frames: number) => {
      const w = new World({ gravity: [uniform(v(0, -g, 0))] });
      w.add({ shape: box(60, 1, 60), kind: "static", position: v(0, -0.5, 0) });
      const c = new CharacterController(w, { position: v(0, 0, 0) });
      run(w, 0.5);
      let n = 0;
      let peak = 0;
      let air = 0;
      run(w, 5, () => {
        c.input = { x: 0, z: 0, run: false, jump: n++ < frames };
        peak = Math.max(peak, c.feet.y);
        if (!c.grounded) air += w.fixed;
      });
      return { peak, air };
    };
    for (const g of [4.2, 9.81]) {
      const tap = jump(g, 1);
      const held = jump(g, 40);
      expect(tap.peak).toBeCloseTo(held.peak, 1);
      expect(tap.peak).toBeCloseTo(CHARACTER.jump ** 2 / (2 * g), 0);
      expect(tap.air).toBeCloseTo((2 * CHARACTER.jump) / g, 0);
    }
    expect(jump(4.2, 1).air).toBeGreaterThan(2.2);
  });

  it("kicks loose things at its feet, standing or lying, and never walks through a jug", () => {
    for (const lying of [false, true])
      for (const fill of [1, 0.4]) {
        const w = flat();
        const jug = createJug(w, new Scene(), { position: v(0, 0, -1.5), fill, quaternion: lying ? new Quaternion().setFromAxisAngle(v(0, 0, 1), Math.PI / 2) : undefined });
        const start = jug.body.position.clone();
        const c = new CharacterController(w, { position: v(0, 0, 0) });
        run(w, 0.5);
        c.input = { x: 0, z: 1, run: false, jump: false };
        let through = false;
        run(w, 1.2, () => {
          const d = Math.hypot(c.body.position.x - jug.body.position.x, c.body.position.z - jug.body.position.z);
          if (d < CHARACTER.radius * 0.8) through = true;
        });
        expect(through).toBe(false);
        expect(jug.body.position.distanceTo(start)).toBeGreaterThan(0.5);
        jug.dispose();
      }
  });

  it("keeps the camera a head's width out of anything it is pressed into", () => {
    const w = flat();
    const c = new CharacterController(w, { position: v(0, 0, 0) });
    run(w, 0.5);
    const cam = new PerspectiveCamera(70);
    const slab = w.add({ shape: box(2, 2, 0.2), kind: "kinematic", position: v(0, CHARACTER.eye, -0.15) });
    c.place(cam, 0, 1, w.fixed, { fov: 70, reduced: true });
    expect(cam.position.z).toBeGreaterThan(-0.05 + CHARACTER.head - 1e-3);
    w.remove(slab);
    c.place(cam, 0, 1, w.fixed, { fov: 70, reduced: true });
    expect(cam.position.z).toBeCloseTo(0, 3);
  });

  it("backs the camera off a wall ahead so it never fills the view, and leaves it alone with the wall behind", () => {
    const w = flat();
    w.add({ shape: box(4, 3, 0.2), kind: "static", position: v(0, 1.5, -1.5) });
    const c = new CharacterController(w, { position: v(0, 0, 0) });
    const cam = new PerspectiveCamera(70);
    c.input = { x: 0, z: 1, run: false, jump: false };
    let nearest = Infinity;
    run(w, 2, () => {
      c.place(cam, 0, 1, w.fixed, { fov: 70, reduced: true });
      nearest = Math.min(nearest, -1.4 - cam.position.z);
    });
    expect(CHARACTER.standoff).toBeGreaterThanOrEqual(0.4);
    expect(-nearest).toBeGreaterThan(CHARACTER.standoff - 0.01);
    c.yaw = Math.PI;
    c.input = { x: 0, z: -1, run: false, jump: false };
    run(w, 1.5);
    c.place(cam, 0, 1, w.fixed, { fov: 70, reduced: true });
    expect(c.eye(1).z).toBeLessThan(-1.4 + CHARACTER.radius + 0.05);
    expect(cam.position.z).toBeCloseTo(c.eye(1).z, 3);
  });

  it("defaults to a calm view: 80 degrees across on a wide screen, at least 55 across on a phone, and widens a given fov on a phone", () => {
    const across = (aspect: number) => (2 * Math.atan(Math.tan((viewFov(aspect) * Math.PI) / 360) * aspect) * 180) / Math.PI;
    expect(across(1.6)).toBeCloseTo(VIEW.horizontal, 6);
    expect(across(16 / 9)).toBeCloseTo(VIEW.horizontal, 6);
    expect(across(0.55)).toBeCloseTo(VIEW.narrowest, 6);
    expect(viewFov(0.4)).toBe(VIEW.tallest);
    expect(widenFov(70, 1.6)).toBe(70);
    expect(widenFov(70, 0.55)).toBeGreaterThan(85);
    const w = flat();
    const c = new CharacterController(w, { position: v(0, 0, 0) });
    const cam = new PerspectiveCamera(70, 1.6);
    for (let i = 0; i < 120; i++) c.place(cam, 0, 1, 1 / 60, { reduced: true });
    expect(cam.fov).toBeCloseTo(viewFov(1.6), 1);
    const phone = new PerspectiveCamera(70, 0.55);
    for (let i = 0; i < 120; i++) c.place(phone, 0, 1, 1 / 60, { fov: 70, reduced: true });
    expect(phone.fov).toBeCloseTo(widenFov(70, 0.55), 1);
  });

  it("is pushed smoothly by a door driven by velocity, never jumped", () => {
    const w = flat();
    const hinge = v(-1, 1.1, 0);
    const width = 1.6;
    const door = w.add({ shape: box(width, 2.2, 0.12), kind: "kinematic", position: v(-1 + width / 2, 1.1, 0) });
    const c = new CharacterController(w, { position: v(0, 0, 0.5) });
    run(w, 0.5);
    let angle = 0;
    const q = new Quaternion();
    const at = new Vector3();
    w.onStep((h) => {
      angle = Math.min(1.6, angle + 1.4 * h);
      q.setFromAxisAngle(v(0, 1, 0), -angle);
      door.drive(at.set(width / 2, 0, 0).applyQuaternion(q).add(hinge), q, h);
    });
    let last = c.body.position.clone();
    let jump = 0;
    run(w, 1.6, () => {
      jump = Math.max(jump, c.body.position.distanceTo(last));
      last = c.body.position.clone();
    });
    expect(c.body.position.z).toBeGreaterThan(1);
    expect(jump).toBeLessThan(1.4 * width * w.fixed * 1.5);
    expect(door.quaternion.angleTo(q)).toBeLessThan(1e-3);
  });

  it("climbs a low step and is stopped by a tall one", () => {
    const climb = (height: number) => {
      const w = flat();
      w.add({ shape: box(4, height, 20), kind: "static", position: v(0, height / 2, -11) });
      const c = new CharacterController(w, { position: v(0, 0, 0) });
      run(w, 0.5);
      c.input = { x: 0, z: 1, run: false, jump: false };
      run(w, 2);
      return c;
    };
    const low = climb(0.3);
    expect(low.body.position.z).toBeLessThan(-1.5);
    expect(low.feet.y).toBeCloseTo(0.3, 1);
    const tall = climb(0.65);
    expect(tall.body.position.z).toBeGreaterThan(-1.1);
    expect(tall.feet.y).toBeLessThan(0.1);
  });

  it("walks up a gentle slope and slides off a steep one", () => {
    const slope = (degrees: number) => {
      const w = flat();
      const a = (degrees * Math.PI) / 180;
      const q = new Quaternion().setFromAxisAngle(v(1, 0, 0), a);
      w.add({ shape: box(4, 0.2, 12), kind: "static", quaternion: q, position: v(0, Math.sin(a) * 6 - 0.1, -6 + 6 * (1 - Math.cos(a))) });
      const c = new CharacterController(w, { position: v(0, 0.3, 1) });
      run(w, 0.5);
      c.input = { x: 0, z: 1, run: false, jump: false };
      run(w, 2.5);
      return c;
    };
    expect(slope(25).feet.y).toBeGreaterThan(2.5);
    expect(slope(62).feet.y).toBeLessThan(0.8);
  });

  it("pushes bodies it walks into and is pushed by bodies thrown at it", () => {
    const w = flat();
    const crate = w.add({ shape: box(0.5, 0.5, 0.5), position: v(0, 0.25, -2), mass: 4 });
    const c = new CharacterController(w, { position: v(0, 0, 0) });
    run(w, 0.5);
    c.input = { x: 0, z: 1, run: false, jump: false };
    run(w, 2);
    expect(crate.position.z).toBeLessThan(-3);
    c.input = { x: 0, z: 0, run: false, jump: false };
    run(w, 0.5);
    const before = c.body.position.clone();
    w.add({ shape: sphere(0.3), position: c.body.position.clone().add(v(3, 0.2, 0)), velocity: v(-14, 0, 0), mass: 30 });
    run(w, 0.4);
    expect(c.body.position.x).toBeLessThan(before.x - 0.2);
  });

  it("bumps a loose rock far slower than a throw of the same rock, even at a sprint", () => {
    const w = flat();
    const rock = w.add({ shape: sphere(0.15), position: v(0, 0.15, -1.5), mass: 2 });
    const c = new CharacterController(w, { position: v(0, 0, 0) });
    run(w, 0.5);
    c.input = { x: 0, z: 1, run: true, jump: false };
    let peak = 0;
    run(w, 1.5, () => {
      peak = Math.max(peak, Math.hypot(rock.velocity.x, rock.velocity.z));
    });
    expect(rock.position.z).toBeLessThan(-1.7);
    expect(peak).toBeLessThan((CHARACTER.shove * CHARACTER.shoveMass) / (CHARACTER.shoveMass + 2) + 0.3);
    expect(peak * 3).toBeLessThan((GRAB.throwSpeed * GRAB.arm) / (GRAB.arm + 2));
  });

  it("casts a soft shadow under itself only when asked, and hides it over nothing", () => {
    const w = flat();
    const scene = new Scene();
    new CharacterController(w, { position: v(0, 0, 0) });
    expect(scene.children).toHaveLength(0);
    const c = new CharacterController(w, { position: v(3, 0, 0), shadow: scene });
    run(w, 0.5);
    const cam = new PerspectiveCamera(70);
    c.place(cam, 0, 1, w.fixed, { reduced: true });
    const shadow = scene.children[0];
    expect(shadow.visible).toBe(true);
    expect(shadow.position.y).toBeGreaterThan(0);
    expect(shadow.position.y).toBeLessThan(0.05);
    expect(Math.hypot(shadow.position.x - 3, shadow.position.z)).toBeLessThan(0.05);
    c.body.position.set(80, 1, 0);
    c.place(cam, 0, 1, w.fixed, { reduced: true });
    expect(shadow.visible).toBe(false);
    c.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it("rides a moving platform", () => {
    const w = flat();
    const deck = w.add({ shape: box(3, 0.3, 3), kind: "kinematic", position: v(0, 1, 0), velocity: v(1.5, 0, 0) });
    const c = new CharacterController(w, { position: v(0, 1.15, 0) });
    run(w, 2);
    expect(c.grounded).toBe(true);
    expect(c.body.position.x).toBeCloseTo(deck.position.x, 0);
  });
});

describe("gravity fields", () => {
  const a = planet(v(0, 0, 0), 3, 9, 12, "A");
  const b = planet(v(14, 0, 0), 2, 7, 9, "B");

  it("pulls toward each planet with inverse square falloff and fades at its range", () => {
    const g = gravityAt([a], v(0, 3, 0));
    expect(g.y).toBeCloseTo(-9, 5);
    expect(gravityAt([a], v(0, 6, 0)).length()).toBeCloseTo(9 / 4, 5);
    expect(gravityAt([a], v(0, 12.5, 0)).length()).toBe(0);
  });

  it("hands off between planets and fades a room field at its walls", () => {
    expect(dominantField([a, b], v(4, 0, 0))).toBe(0);
    expect(dominantField([a, b], v(11, 0, 0))).toBe(1);
    expect(dominantField([a, b], v(40, 0, 0))).toBe(-1);
  });

  it("solves a launch that lands on the target", () => {
    const fields = [a, b];
    const from = v(0, 3.1, 0);
    const to = v(14, 2.1, 0);
    const vel = solveLaunch(fields, from, to, 1.6);
    expect(flight(fields, from, vel, 1.6, 1 / 120).distanceTo(to)).toBeLessThan(0.01);
  });

  it("stands a character on a planet, walks it around and hops it to another", () => {
    const fields = [a, b];
    const w = new World({ gravity: fields });
    w.add({ shape: sphere(3), kind: "static", position: v(0, 0, 0) });
    w.add({ shape: sphere(2), kind: "static", position: v(14, 0, 0) });
    const c = new CharacterController(w, { position: v(0, 3.4, 0) });
    run(w, 1);
    expect(c.grounded).toBe(true);
    c.input = { x: 0, z: 1, run: false, jump: false };
    run(w, 2.5);
    const r = c.feet.length();
    expect(r).toBeCloseTo(3, 0);
    expect(c.up.dot(c.feet.normalize())).toBeGreaterThan(0.98);
    c.input = { x: 0, z: 0, run: false, jump: false };
    run(w, 0.5);
    const from = c.body.position.clone();
    const to = v(14, 0, 0).add(v(0, 2 + c.ride, 0));
    c.launch(solveLaunch(fields, from, to, 1.8), 1.8);
    run(w, 2.6);
    expect(c.grounded).toBe(true);
    expect(c.feet.distanceTo(v(14, 0, 0))).toBeCloseTo(2, 0);
    expect(c.up.dot(c.feet.sub(v(14, 0, 0)).normalize())).toBeGreaterThan(0.97);
  });
});
