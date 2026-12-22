// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { Mesh, Vector3 } from "three";
import { World, box, sphere } from "../../src/engine/physics3d";
import { buildOrbit, zones } from "../../src/worlds/lab/orbit";
import { HATCH, SEESAW, SHELF, launchEnd, loadEnd, mountHidden } from "../../src/worlds/lab/hidden";
import { sim } from "./hidden-harness";

const lab = (feet: Vector3, up?: Vector3) => {
  const world = new World({ gravity: zones() });
  for (const [x0, x1, z0, z1] of [[-6.5, -0.8, -8.5, 8.5], [0.8, 6.5, -8.5, 8.5], [-0.8, 0.8, -8.5, -3.4], [-0.8, 0.8, -1, 8.5]]) {
    world.add({ shape: box(x1 - x0, 1, z1 - z0), kind: "static", position: new Vector3((x0 + x1) / 2, -0.5, (z0 + z1) / 2), friction: 0.8 });
  }
  world.add({ shape: box(1.6, 0.04, 2.4), kind: "static", position: new Vector3(0, -0.02, -2.2), friction: 0.8 });
  world.add({ shape: box(0.5, 5, 17), kind: "static", position: new Vector3(6.25, 2.5, 0) });
  world.add({ shape: box(13, 0.4, 17), kind: "static", position: new Vector3(0, 5.2, 0) });
  world.add({ shape: box(0.9, 0.06, 3), kind: "static", position: new Vector3(5.55, 1.1, 3.6) });
  const orbit = buildOrbit(world, new Vector3(0, 0, -6.3), new Mesh());
  const ball = world.add({ shape: sphere(0.09), mass: 6, friction: 0.5, restitution: 0.15, position: new Vector3(-3, 0.1, -5), name: "steel-ball" });
  const s = sim({ world, gravity: [], feet, up, mount: mountHidden });
  return { ...s, ball, orbit };
};

beforeEach(() => localStorage.clear());

describe("the seesaw shelf", () => {
  const onShelf = (s: ReturnType<typeof lab>) => s.feet().y > SHELF.y - 0.1 && s.feet().x > SHELF.x0;

  it("flings you onto the shelf when the steel ball lands on the raised end", () => {
    const s = lab(launchEnd().setY(0.3));
    s.run(0.6);
    expect(s.character.grounded).toBe(true);
    s.ball.teleport(loadEnd().add(new Vector3(0, 1.6, 0)));
    s.ball.velocity.set(0, 0, 0);
    s.run(2.5);
    expect(onShelf(s)).toBe(true);
    expect(s.reached("lab-seesaw")).toBe(true);
    s.act("hidden-find-lab-seesaw");
  });

  it("does the same for a ball thrown from the low end", () => {
    const s = lab(launchEnd().setY(0.3).add(new Vector3(0, 0, -0.2)));
    s.run(0.6);
    s.ball.teleport(s.character.eye(1).add(new Vector3(0, 0, -0.6)));
    s.run(0.1);
    expect(s.grab("steel-ball")).toBe(true);
    s.run(0.2);
    expect(s.throwAt(s.character.eye(1).add(new Vector3(0, Math.sin(1.31), -Math.cos(1.31)).multiplyScalar(5)))).toBeTruthy();
    s.run(2.5);
    expect(onShelf(s)).toBe(true);
    expect(s.reached("lab-seesaw")).toBe(true);
  });

  it("will not fling you when you jump on the raised end yourself, or drop the ball gently", () => {
    const s = lab(new Vector3(SEESAW.pivot.x, 0, SEESAW.pivot.z - 2.6));
    s.run(0.5);
    s.walkTo(loadEnd().setY(0), { seconds: 3, jump: () => s.distance(loadEnd()) < 1.4 });
    s.run(1);
    s.walkTo(launchEnd(), { seconds: 3 });
    s.ball.teleport(loadEnd().add(new Vector3(0, 0.25, 0)));
    s.run(2.5);
    expect(s.feet().y).toBeLessThan(1);
    expect(s.reached("lab-seesaw")).toBe(false);
  });

  it("is out of a jump's reach from the floor and the low shelf", () => {
    for (const from of [new Vector3(4.9, 0, 0.8), new Vector3(5.55, 1.15, 2.4)]) {
      const s = lab(from);
      s.run(0.6);
      s.hop(new Vector3(5.6, SHELF.y, 1), { seconds: 3, run: true });
      s.run(1);
      expect(onShelf(s)).toBe(false);
      expect(s.reached("lab-seesaw")).toBe(false);
    }
  });
});

describe("the hatch under the glass floor", () => {
  const { plate, face, depth, floor } = HATCH;
  const door = (s: ReturnType<typeof lab>) => s.body("hidden-hatch").position.x;
  const through = new Vector3(0.3, floor, -7);
  const stuck = (s: ReturnType<typeof lab>) => !(s.feet().z > face + depth && s.feet().y < HATCH.top) && !s.reached("lab-hatch");

  it("stays open on a crate left in the doorway, and you crawl through", () => {
    const s = lab(new Vector3(-0.55, 0, -7.4));
    const crate = s.world.add({ shape: box(0.5, 0.5, 0.5), mass: 1.4, friction: 0.6, position: new Vector3(-0.55, 0.25, -6.7), name: "crate" });
    s.run(0.5);
    expect(s.grab("crate")).toBe(true);
    s.walkTo(new Vector3(-0.55, 0, -9.3), { seconds: 4 });
    s.run(1.5);
    expect(s.feet().y).toBeLessThan(floor + 0.1);
    s.walkTo(new Vector3(-0.2, floor, -9.2), { seconds: 2, within: 0.1 });
    s.lookAt(new Vector3(-0.3, floor + 0.7, -8.2));
    s.run(0.3);
    s.grabber.release();
    s.run(1);
    expect(crate.max.z).toBeGreaterThan(face);
    s.walkTo(plate, { seconds: 3, within: 0.15 });
    s.run(0.5);
    expect(door(s)).toBeLessThan(-1.5);
    s.walkTo(new Vector3(-1.5, floor, -10.2), { seconds: 2 });
    s.run(0.5);
    expect(door(s)).toBeLessThan(-0.8);
    s.walkTo(new Vector3(0.3, floor, -9.2), { seconds: 3 });
    s.walkTo(through, { seconds: 4, crouch: true });
    s.walkTo(new Vector3(0, floor, -2.2), { seconds: 4, crouch: true });
    s.run(0.5);
    expect(s.reached("lab-hatch")).toBe(true);
    s.act("hidden-find-lab-hatch");
    s.walkTo(new Vector3(0.3, floor, -9.6), { seconds: 6, crouch: true });
    expect(s.feet().z).toBeLessThan(face - depth);
  });

  it("shuts before you can walk or sprint through from the plate", () => {
    for (const run of [false, true]) {
      const s = lab(plate.clone().add(new Vector3(0.25, 0, 0.25)));
      s.run(0.6);
      expect(door(s)).toBeLessThan(-1.5);
      s.walkTo(through, { seconds: 3, run, crouch: !run });
      s.run(0.5);
      expect(door(s)).toBeGreaterThan(-0.05);
      expect(stuck(s)).toBe(true);
    }
  });

  it("never lets a jump from the plate or at the shut door get behind it", () => {
    const s = lab(plate.clone().add(new Vector3(0.25, 0, 0.25)));
    s.run(0.6);
    s.hop(through, { seconds: 3, run: true });
    s.walkTo(through, { seconds: 2, crouch: true });
    expect(stuck(s)).toBe(true);
    const t = lab(new Vector3(0.3, floor, face - 0.4));
    t.run(0.6);
    for (let i = 0; i < 3; i++) t.hop(through, { seconds: 3, run: true });
    expect(stuck(t)).toBe(true);
  });
});
