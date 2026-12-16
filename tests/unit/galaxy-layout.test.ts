// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { SHOAL } from "../../src/worlds/galaxy/layout";
import { fromMoon, toMoon } from "../../src/worlds/galaxy/sky";
import { run, setup } from "./galaxy-layout-kit";

describe("the shoal", () => {
  it("gives every arrival, pad, lamp and glint to its own planet's pull", () => {
    const { runtime } = setup();
    const owned = (at: Vector3, up: Vector3) => runtime.ownerAt(at.clone().addScaledVector(up, 0.9));
    for (const [id, s] of runtime.spots) if (!id.includes(":")) expect(owned(s.at, s.up), id).toBe(s.planet);
    for (const b of runtime.blooms) expect(owned(b.pad.at, b.pad.up), b.id).toBe(b.planet);
    for (const b of runtime.beacons) expect(owned(b.spot.at, b.spot.up), b.id).toBe(b.planet);
  });

  it("keeps every pad, lamp, jug, find and checkpoint out of each other's way", () => {
    const { runtime } = setup();
    const things: [string, Vector3][] = [
      ...runtime.blooms.map((b): [string, Vector3] => [`bloom ${b.id}`, b.pad.at]),
      ...runtime.beacons.map((b): [string, Vector3] => [`beacon ${b.id}`, b.spot.at]),
      ...runtime.checkpoints.map((c): [string, Vector3] => [`checkpoint ${c.id}`, c.spot.at]),
      ...runtime.jugs.map((j, i): [string, Vector3] => [`jug ${i}`, j.home]),
      ...[...runtime.finds].map(([id, f]): [string, Vector3] => [`find ${id}`, f.body.position]),
    ];
    const close: string[] = [];
    things.forEach(([a, p], i) => things.slice(i + 1).forEach(([b, q]) => p.distanceTo(q) < 1.6 && close.push(`${a} / ${b} ${p.distanceTo(q).toFixed(2)}`)));
    expect(close).toEqual([]);
  });

  it("stands you on every planet you can arrive at", () => {
    const s = setup();
    for (const p of PLANETS) {
      s.runtime.land(s.runtime.spotOf(p.id));
      run(s, 1);
      expect(s.character.grounded, p.id).toBe(true);
      expect(s.runtime.current, p.id).toBe(p.id);
      expect(s.runtime.dying, p.id).toBe(false);
    }
  });

  it("lists every planet but the hidden ones for the moon's backdrop, where the moon can place them", () => {
    expect(SHOAL.map((p) => p.id).sort()).toEqual(PLANETS.filter((p) => p.region !== "hidden").map((p) => p.id).sort());
    for (const p of SHOAL) expect(PLANETS.find((x) => x.id === p.id)!.center.distanceTo(p.center), p.id).toBeLessThan(1e-9);
    const p = new Vector3(12, -40, 7);
    const back = fromMoon(toMoon(p).toArray() as [number, number, number]);
    expect(back.distanceTo(p)).toBeLessThan(1e-9);
  });
});
