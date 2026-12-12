import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { area, jugOutline, project, split } from "../../src/worlds/illusions/anamorphic";
import { amesRoom } from "../../src/worlds/illusions/ames";
import { cut } from "../../src/worlds/illusions/kit";
import { AMES, ATTIC, DRIVE_IN, LEDGE, PEEP, SHELL, SPOT } from "../../src/worlds/illusions/layout";
import { anamorphView, placePieces } from "../../src/worlds/illusions/loft";
import { castScale, heldScale, SIZE } from "../../src/worlds/illusions/resize";
import { amesSpec, realAt } from "../../src/worlds/illusions/shop";
import { nucleusGeometry } from "../../src/worlds/drive-in/lot";

describe("anamorphic jug", () => {
  it("splits the jug outline into pieces that add back up to it", () => {
    const outline = jugOutline(3.6);
    const pieces = split(outline, [-1, -0.25, 0.5, 1], [[-0.35, 0.4], [0.05], [-0.45, 0.25], [0], []]);
    expect(pieces.length).toBe(11);
    const sum = pieces.reduce((s, p) => s + Math.abs(area(p)), 0);
    expect(sum).toBeCloseTo(Math.abs(area(outline)), 6);
  });

  it("every piece projects back onto its outline from the spot, and only from there", () => {
    const view = anamorphView();
    const pieces = placePieces(view);
    const depths = pieces.map((p) => p.depth);
    expect(Math.max(...depths) / Math.min(...depths)).toBeGreaterThan(1.8);
    for (const p of pieces)
      p.points.forEach((v, i) => {
        const back = project(view, v);
        expect(back.distanceTo(p.poly[i])).toBeLessThan(1e-6);
      });
    const aside = { ...view, eye: view.eye.clone().add(new Vector3(0.8, 0, 0.4)) };
    const drift = pieces.flatMap((p) => p.points.map((v, i) => project(aside, v).distanceTo(p.poly[i])));
    expect(Math.max(...drift)).toBeGreaterThan(0.25);
  });

  it("keeps the pieces off the trapdoor and inside the loft", () => {
    for (const p of placePieces(anamorphView()))
      for (const v of p.points) {
        expect(Math.hypot(v.x - SPOT.x, v.z - SPOT.z)).toBeGreaterThan(1.5);
        expect(v.y).toBeGreaterThan(SPOT.y);
        expect(v.y).toBeLessThan(SHELL.top);
      }
  });
});

describe("Ames room", () => {
  const a = amesSpec();

  it("looks like a rectangular box from the peephole", () => {
    for (const face of ["floor", "ceiling", "left", "right", "back"] as const)
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0.5]]) {
        const p = realAt(a, face, u, v);
        const seen = a.apparent(p);
        const back = a.real(seen.r, seen.y, seen.f);
        expect(back.distanceTo(p)).toBeLessThan(1e-9);
        if (face === "floor") expect(seen.y).toBeCloseTo(-AMES.below, 9);
        if (face === "back") expect(seen.f).toBeCloseTo(AMES.depth, 9);
      }
  });

  it("is really a giant corner and a tiny corner", () => {
    const deep = a.corner(1, -1, true);
    const shallow = a.corner(-1, -1, true);
    const height = (r: -1 | 1) => a.corner(r, 1, true).y - a.corner(r, -1, true).y;
    expect(deep.distanceTo(PEEP) / shallow.distanceTo(PEEP)).toBeCloseTo(AMES.deep / AMES.shallow, 6);
    expect(height(1) / height(-1)).toBeCloseTo(AMES.deep / AMES.shallow, 6);
    expect(height(-1)).toBeLessThan(1.95);
    expect(height(1)).toBeGreaterThan(3.5);
  });

  it("fits under the attic and behind the balcony wall", () => {
    for (const r of [-1, 1] as const)
      for (const back of [false, true]) {
        expect(a.corner(r, 1, back).y).toBeLessThan(ATTIC.y - ATTIC.slab);
        expect(a.corner(r, -1, back).x).toBeLessThan(-1.4);
        expect(a.corner(r, -1, back).x).toBeGreaterThan(SHELL.x0 + 1);
      }
  });

  it("moves every point only along its own line of sight", () => {
    const room = amesRoom({ eye: new Vector3(), forward: new Vector3(0, 0, -1), width: 4, front: 0.3, depth: 5, below: 1.5, above: 1, deep: 1.5, shallow: 0.7 });
    for (const [r, y, f] of [[1, 0.2, 3], [-2, -1.5, 5], [2, 1, 0.3]]) {
      const real = room.real(r, y, f).normalize();
      const seen = room.right.clone().multiplyScalar(r).addScaledVector(room.up, y).addScaledVector(room.forward, f).normalize();
      expect(real.distanceTo(seen)).toBeLessThan(1e-9);
    }
  });
});

describe("forced perspective", () => {
  it("keeps the angular size when a toy is picked up", () => {
    const r1 = Math.hypot(0.2, 0.2, 0.2) / 2;
    const s = heldScale(1, 2.2, r1);
    expect(s).toBeLessThan(1);
    expect(heldScale(10, 2.4, r1)).toBeLessThanOrEqual(SIZE.hold);
  });

  it("grows a toy until its nearest corner touches what is behind it", () => {
    const eye = new Vector3();
    const wall = (from: Vector3, dir: Vector3) => (dir.z < 0 ? (-6 - from.z) / dir.z : null);
    const k = castScale(eye, [new Vector3(0, 0, -1), new Vector3(0.1, 0, -1.2)], wall);
    expect(k).toBeCloseTo(5 * SIZE.margin, 6);
  });
});

describe("placement on the drive-in", () => {
  it("cuts rectangles out of a wall", () => {
    const parts = cut(0, 4, 0, 3, [{ a: 1, b: 2, c: 0, d: 2 }]);
    const total = parts.reduce((s, [a, b, c, d]) => s + (b - a) * (d - c), 0);
    expect(total).toBeCloseTo(12 - 2, 9);
  });

  it("stands clear of the comet nucleus", () => {
    const g = nucleusGeometry();
    const pos = g.getAttribute("position");
    const inv = DRIVE_IN.clone().invert();
    const v = new Vector3();
    let inside = 0;
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(inv);
      if (v.x > SHELL.x0 - 0.3 && v.x < SHELL.x1 + 0.3 && v.z > SHELL.z0 - 0.3 && v.z < SHELL.z1 + 0.3 && v.y > SHELL.bottom - 0.3) inside++;
    }
    expect(inside).toBe(0);
  });

  it("keeps the ledge out of jumping reach from the balcony", () => {
    expect(LEDGE.y - 6.6).toBeGreaterThan(1.4 + 0.38 + 0.2);
  });
});
