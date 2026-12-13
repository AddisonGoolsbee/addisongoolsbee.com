import { describe, expect, it, vi } from "vitest";
import { chain } from "../../src/pocket/chain";
import { createPocket } from "../../src/pocket/core";
import { STATION_DEFS } from "../../src/worlds/station/pocket";
import { DOOR_PLACE, FIND, MOON_DEFS, WORLD } from "../../src/worlds/moon/finds/defs";
import { FAR_THROW, SWING, createDoor, farEnough, passable, rattle, stepDoor } from "../../src/worlds/moon/finds/door";
import { ROOM } from "../../src/worlds/moon/finds/stage";
import { LOFT } from "../../src/worlds/moon/scene/loft";
import { MOONLET, MOONLET_SIDE, orbitCenter } from "../../src/worlds/moon/moonlet";
import { DIP, GRAVITY, RADIUS, surfaceRadius } from "../../src/worlds/moon/terrain";
import { length, surfacePoint } from "../../src/worlds/moon/vec";
import { CHARACTER } from "../../src/engine/physics3d";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

const run = (d: ReturnType<typeof createDoor>, seconds: number) => {
  let angle = 0;
  for (let t = 0; t < seconds; t += 1 / 60) angle = stepDoor(d, 1 / 60);
  return angle;
};

describe("moon finds", () => {
  it("uses fresh ids and gives every find a model", () => {
    const taken = new Set([...chain.items!, ...chain.unlocks!, ...STATION_DEFS.items!, ...STATION_DEFS.unlocks!].map((d) => d.id));
    const mine = [...MOON_DEFS.items!, ...MOON_DEFS.unlocks!];
    expect(new Set(mine.map((d) => d.id)).size).toBe(mine.length);
    for (const d of mine) {
      expect(taken.has(d.id), d.id).toBe(false);
      expect(d.model, d.id).toBeTruthy();
    }
    expect(mine.map((d) => d.id).sort()).toEqual(Object.values(FIND).sort());
  });

  it("opens the stage door only with the key held at the door, and spends the key", () => {
    vi.useFakeTimers();
    const p = createPocket(memory());
    p.register(MOON_DEFS);
    p.enter(WORLD);
    p.give(FIND.key);
    p.hold(FIND.key);
    expect(p.use(true)).toBe(false);
    p.at(DOOR_PLACE, true);
    expect(p.use(true)).toBe(true);
    vi.advanceTimersByTime(1500);
    expect(p.found(FIND.door)).toBe(true);
    expect(p.has(FIND.key)).toBe(false);
    vi.useRealTimers();
  });

  it("swings the door open and settles it, and a locked door rattles back to shut", () => {
    const d = createDoor(false);
    rattle(d);
    expect(Math.abs(stepDoor(d, 1 / 60))).toBeGreaterThan(0);
    expect(run(d, 1)).toBeCloseTo(0, 3);
    expect(passable(d)).toBe(false);
    d.open = true;
    expect(run(d, 3)).toBeCloseTo(SWING.open, 2);
    expect(passable(d)).toBe(true);
    expect(createDoor(true).angle).toBe(SWING.open);
  });

  it("counts a throw as far only past the line", () => {
    expect(farEnough(FAR_THROW - 0.01)).toBe(false);
    expect(farEnough(FAR_THROW)).toBe(true);
  });

  it("keeps the crate steps, the room roof and the little moon within a jump", () => {
    const apex = CHARACTER.jump ** 2 / (2 * GRAVITY);
    expect(LOFT.wall - 3 * ROOM.crate).toBeLessThan(apex * 0.8);
    expect(LOFT.deck + ROOM.height + ROOM.wall - 0.03 - 3 * ROOM.crate).toBeLessThan(apex * 0.8);
    expect(MOONLET.low + MOONLET.radius * Math.SQRT1_2).toBeLessThan(apex * 0.9);
  });

  it("puts a boulder beside the bottom of the swoop that clears the moonlet and is an easy hop onto it", () => {
    const apex = CHARACTER.jump ** 2 / (2 * GRAVITY);
    const boulder = 1.3;
    const top = surfaceRadius(surfacePoint(DIP, MOONLET_SIDE, MOONLET.step / RADIUS)) + boulder * 1.3;
    expect(MOONLET.step).toBeGreaterThan(MOONLET.radius + boulder * 1.25);
    expect(length(orbitCenter(0)) + MOONLET.radius - top).toBeLessThan(apex * 0.6);
  });
});
