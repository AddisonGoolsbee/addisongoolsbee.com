// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { CharacterController, TriMesh, World, zone } from "../../src/engine/physics3d";
import { buildGround } from "../../src/worlds/moon/scene/ground";
import { GAIT, heavyFall } from "../../src/worlds/moon/gait";
import { PLAYER } from "../../src/worlds/moon/physics";
import { GRAVITY, RADIUS, SPAWN, surfaceRadius } from "../../src/worlds/moon/terrain";

const ground = buildGround();

function moon() {
  const world = new World({ gravity: [zone.sphere(new Vector3(), RADIUS, { g: GRAVITY, range: 20, name: "moon" })] });
  world.addMesh(TriMesh.fromGeometry(ground.geometry, undefined, { cell: 2.5 }));
  const up = new Vector3(...SPAWN);
  const character = new CharacterController(world, { position: up.clone().multiplyScalar(surfaceRadius(SPAWN)), up, forward: new Vector3(0, 0, -1), ...PLAYER, jump: GAIT.jump });
  heavyFall(world, character);
  return { world, character };
}

const height = (c: CharacterController) => c.feet.length() - surfaceRadius(c.feet.clone().normalize().toArray() as [number, number, number]);

describe("moon jump", () => {
  it("rises about three metres and is back down in about a second and a half", () => {
    const { world, character } = moon();
    for (let i = 0; i < 120; i++) world.fixedStep();
    expect(character.grounded).toBe(true);
    const rest = height(character);
    character.input = { x: 0, z: 0, run: false, jump: true };
    let apex = 0;
    let air = 0;
    let rise = 0;
    for (let i = 0; i < 600; i++) {
      world.fixedStep();
      if (i === 2) character.input.jump = false;
      const h = height(character) - rest;
      if (h > apex) {
        apex = h;
        rise = air;
      }
      if (!character.grounded) air += world.fixed;
      else if (air > 0.2) break;
    }
    expect(apex).toBeGreaterThan(2.6);
    expect(apex).toBeLessThan(3.4);
    expect(rise).toBeLessThan(0.95);
    expect(air - rise).toBeLessThan(0.75);
    expect(air).toBeLessThan(1.7);
    expect(character.grounded).toBe(true);
  });

  it("stands still on the ground with no input", () => {
    const { world, character } = moon();
    for (let i = 0; i < 120; i++) world.fixedStep();
    const from = character.feet;
    for (let i = 0; i < 300; i++) world.fixedStep();
    expect(character.feet.distanceTo(from)).toBeLessThan(0.01);
    expect(character.body.gravityScale).toBe(1);
  });
});
