// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { Mesh } from "three";
import { BUDGET, radiusOf, triangles, type Skin } from "../../src/features/juggle/skins/kit/look";
import { homePlanet, juggleOnlyPlanet, JUGGLE_PLANETS } from "../../src/features/juggle/skins/kit/planets";

const modules = import.meta.glob<{ default: Skin }>("../../src/features/juggle/skins/*.ts", { eager: true });
const skins = Object.entries(modules)
  .filter(([path]) => !/\/(index|types|planets)\.ts$/.test(path))
  .map(([, m]) => m.default);

const planetSkins: Skin[] = [
  { id: "home-planets", name: "Home planets", ball: (i, seed) => homePlanet((["moon", "ring", "berry"] as const)[i % 3], seed) },
  { id: "juggle-planets", name: "Juggle planets", ball: (i, seed) => juggleOnlyPlanet(i, seed) },
];

const meshesOf = (root: ReturnType<Skin["ball"]>) => {
  const out: Mesh[] = [];
  root.traverse((o) => {
    if ((o as Mesh).isMesh) out.push(o as Mesh);
  });
  return out;
};

describe("juggle skins", () => {
  it("has the balls skin and at least four more of its own", () => {
    expect(skins.map((s) => s.id)).toContain("balls");
    expect(skins.length).toBeGreaterThanOrEqual(5);
    expect(new Set(skins.map((s) => s.id)).size).toBe(skins.length);
  });

  it("has eight juggle-only planets", () => {
    expect(JUGGLE_PLANETS.length).toBe(8);
  });

  for (const skin of [...skins, ...planetSkins]) {
    describe(skin.name, () => {
      const balls = Array.from({ length: 10 }, (_, i) => skin.ball(i, 3));

      it("builds balls 0..9 within the triangle budget", () => {
        for (const ball of balls) {
          const n = triangles(ball);
          expect(n).toBeGreaterThan(30);
          expect(n).toBeLessThanOrEqual(BUDGET);
        }
      });

      it("fills the unit circle without leaving it", () => {
        for (const ball of balls) {
          const r = radiusOf(ball);
          expect(r).toBeGreaterThanOrEqual(0.85);
          expect(r).toBeLessThanOrEqual(1.0001);
        }
      });

      it("colours every vertex from the palette range", () => {
        for (const ball of balls)
          for (const mesh of meshesOf(ball)) {
            const color = mesh.geometry.getAttribute("color");
            expect(color.count).toBe(mesh.geometry.getAttribute("position").count);
            expect(mesh.geometry.getAttribute("hull").count).toBe(color.count);
            for (const v of color.array as Float32Array) expect(v >= 0 && v <= 1).toBe(true);
          }
      });

      it("returns a fresh object each call and the same ball for the same index and seed", () => {
        const a = skin.ball(4, 11);
        const b = skin.ball(4, 11);
        expect(a).not.toBe(b);
        expect(meshesOf(a)[0].geometry).toBe(meshesOf(b)[0].geometry);
        a.updateMatrixWorld(true);
        b.updateMatrixWorld(true);
        expect(meshesOf(a)[0].matrixWorld.equals(meshesOf(b)[0].matrixWorld)).toBe(true);
      });

      it("shares geometry and material between balls", () => {
        const geometries = new Set(balls.flatMap((b) => meshesOf(b).map((m) => m.geometry)));
        const materials = new Set(balls.flatMap((b) => meshesOf(b).map((m) => m.material)));
        expect(geometries.size).toBeLessThanOrEqual(10);
        expect(materials.size).toBe(1);
      });
    });
  }

  it("varies the first seven balls of every skin", () => {
    for (const skin of [...skins, planetSkins[1]]) {
      const geometries = new Set(Array.from({ length: 7 }, (_, i) => meshesOf(skin.ball(i, 1))[0].geometry));
      expect(geometries.size, skin.id).toBe(7);
    }
  });
});
