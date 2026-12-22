import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { frameOf } from "../../src/engine/portals";
import { FAR_GALAXY, FAR_MOON, FAR_PLANET, FAR_VIEW, buildFarPlanet } from "../../src/features/neighbor/far/sight";
import { BERRY, MOON, RING, SHOAL, WICK } from "../../src/worlds/galaxy/layout";
import { CARD, PERIGEE, toMoon } from "../../src/worlds/galaxy/sky";

const door = frameOf("neighbor-door", "moon");
const house = new Vector3(...door.origin);
const up = new Vector3(...door.forward);
const deg = (r: number) => (r * 180) / Math.PI;
const seen = (p: Vector3) => p.clone().sub(house).normalize();

describe("the neighbor's far planet", () => {
  it("sits far out in the same sky as the other planets, inside both star fields", () => {
    const fromWick = FAR_GALAXY.distanceTo(WICK.center);
    expect(fromWick).toBeGreaterThan(RING.center.length() * 2.5);
    expect(fromWick).toBeLessThan(680);
    expect(FAR_MOON.length()).toBeLessThan(850);
    expect(toMoon(FAR_GALAXY).distanceTo(FAR_MOON)).toBeLessThan(1e-6);
    expect(FAR_GALAXY.distanceTo(MOON.center)).toBeGreaterThan(400);
  });

  it("stands alone in the sky over the moon house and seen from the Wick, clear of every other body", () => {
    const elevation = 90 - deg(FAR_VIEW.angleTo(up));
    expect(elevation).toBeGreaterThan(30);
    expect(elevation).toBeLessThan(60);
    const bodies = [...SHOAL.map((b) => b.center), RING.center, BERRY.center, MOON.center, CARD.position, PERIGEE.position];
    for (const p of bodies.filter((p) => p !== MOON.center)) expect(deg(seen(toMoon(p)).angleTo(FAR_VIEW))).toBeGreaterThan(30);
    for (const p of bodies.filter((p) => p !== WICK.center)) expect(deg(p.clone().normalize().angleTo(FAR_GALAXY.clone().normalize()))).toBeGreaterThan(30);
  });

  it("is the postcard: an orange planet, a striped ring, a white moon, a blue moonlet and his dome", () => {
    const g = buildFarPlanet("moon");
    expect(g.position.distanceTo(FAR_MOON)).toBeLessThan(1e-6);
    expect(g.getObjectByName("far-planet-ring")).toBeTruthy();
    expect(g.getObjectByName("far-planet-home")).toBeTruthy();
    expect(g.children.length).toBe(5);
    expect(buildFarPlanet("galaxy").position.distanceTo(FAR_GALAXY)).toBeLessThan(1e-6);
  });
});
