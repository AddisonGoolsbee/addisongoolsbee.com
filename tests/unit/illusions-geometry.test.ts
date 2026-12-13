import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { area, jugOutline, project, split } from "../../src/worlds/illusions/anamorphic";
import { amesRoom } from "../../src/worlds/illusions/ames";
import { cut } from "../../src/worlds/illusions/kit";
import { AMES, ATTIC, CELLAR, CORRIDOR, DRIVE_IN, LANDING, LEDGE, MASK, MIRROR, PEEP, PERCH, PERCH_STAIR, SHELL, SPOT, UPSTAIR, WING } from "../../src/worlds/illusions/layout";
import { tribar } from "../../src/worlds/illusions/atrium";
import { corridorHeight, corridorWidth } from "../../src/worlds/illusions/corridor";
import { checker, lightAt, maskDepth, maskOpen, shadowAt } from "../../src/worlds/illusions/lock";
import { reflect } from "../../src/worlds/illusions/mirror";
import { anamorphView, placePieces } from "../../src/worlds/illusions/loft";
import { castScale, heldScale, SIZE } from "../../src/worlds/illusions/resize";
import { amesSpec, realAt } from "../../src/worlds/illusions/shop";
import { nucleusGeometry } from "../../src/worlds/drive-in/lot";
import { HULL_PROFILE } from "../../src/engine/props/jug/model";
import { bore, surround } from "../../src/worlds/illusions/porthole";
import { snakeRings } from "../../src/worlds/illusions/drift";
import { HOLES, PORTHOLE, UPPER, WHITE } from "../../src/worlds/illusions/layout";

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

describe("the back rooms", () => {
  it("builds the twin room as the exact mirror image across the glass", () => {
    expect(reflect(MIRROR.z0)).toBe(MIRROR.z0);
    expect(reflect(reflect(-11.3))).toBeCloseTo(-11.3, 9);
    expect(reflect(MIRROR.z1)).toBeGreaterThan(SHELL.z0);
  });

  it("narrows the corridor but leaves the far end tall and wide enough to walk", () => {
    expect(corridorWidth(CORRIDOR.x0)).toBeCloseTo(CORRIDOR.far.w, 9);
    expect(corridorHeight(CORRIDOR.x0)).toBeGreaterThan(1.9);
    expect(CORRIDOR.door.w).toBeGreaterThan(0.6 + 0.05);
    expect(CORRIDOR.door.h).toBeGreaterThan(1.75 + 0.05);
    expect(corridorHeight(CORRIDOR.x1) / corridorHeight(CORRIDOR.x0)).toBeGreaterThan(1.7);
  });

  it("lines the two loose ends of the triangle up with the eye on the perch, at the same size", () => {
    const t = tribar();
    const toNear = t.near.clone().sub(t.eye).normalize();
    const toFar = t.far.clone().sub(t.eye).normalize();
    expect(toNear.dot(toFar)).toBeGreaterThan(1 - 1e-9);
    expect(t.width(t.near) / t.near.distanceTo(t.eye)).toBeCloseTo(t.width(t.far) / t.far.distanceTo(t.eye), 9);
    expect(t.eye.y - PERCH.y).toBeCloseTo(1.62, 6);
    expect(t.top.near.y).toBeCloseTo(PERCH.y, 6);
    expect(t.eye.x).toBeLessThan(PERCH.x1 - 0.3);
    expect(t.eye.z).toBeLessThan(PERCH.z1 - 0.3);
  });

  it("keeps the perch out of the sight lines to the triangle and the bridge a jump up from its edge", () => {
    const t = tribar();
    for (const c of [t.near, t.far, t.c1, t.c2]) {
      const low = c.clone().setY(c.y - t.width(c) / 2);
      const hit = t.eye.clone().lerp(low, (t.eye.y - PERCH.y) / (t.eye.y - low.y));
      expect(hit.x > PERCH.x1 || hit.z > PERCH.z1 || hit.z < PERCH.z0).toBe(true);
    }
    const across = (p: Vector3) => Math.hypot(p.x - t.eye.x, p.z - t.eye.z);
    const slope = (t.top.near.y - t.top.far.y) / (across(t.top.far) - across(t.top.near));
    const step = t.top.near.y + slope * (across(t.top.near) - across(t.edge)) - PERCH.y;
    expect(step).toBeGreaterThan(0.38);
    expect(step).toBeLessThan(1.0);
  });

  it("puts the glass case out of reach from the floor and the bridge at a walkable slope", () => {
    const t = tribar();
    expect(t.top.far.y - WING.y).toBeGreaterThan(1.8);
    const run = t.top.near.clone().setY(0).distanceTo(t.top.far.clone().setY(0));
    expect(Math.atan2(t.top.near.y - t.top.far.y, run)).toBeLessThan((40 * Math.PI) / 180);
    expect(t.top.far.x).toBeGreaterThan(LANDING.x0);
    expect(t.top.far.z).toBeGreaterThan(LANDING.z0);
    expect(t.top.far.z).toBeLessThan(LANDING.z1);
    expect((PERCH.y - WING.y) / PERCH_STAIR.steps).toBeLessThan(0.38);
  });

  it("paints two tiles the same shade, one dark in the light and one light in the shadow", () => {
    const { plates, same } = checker();
    const [a, b] = same;
    expect(a.color.getHex()).toBe(b.color.getHex());
    expect(a.dark).toBe(true);
    expect(b.dark).toBe(false);
    expect(shadowAt(a.x, a.z)).toBeLessThan(0.01);
    expect(shadowAt(b.x, b.z)).toBeGreaterThan(0.97);
    for (const d of plates.slice(2)) expect(d.color.getHex()).not.toBe(a.color.getHex());
    expect(lightAt(a.x, a.z)).toBeGreaterThan(0.6);
  });

  it("opens the mouth of the face onto the cellar clear of the stairs", () => {
    expect(MASK.door.x0).toBeGreaterThan(UPSTAIR.x + UPSTAIR.steps * UPSTAIR.run + 0.05);
    expect(MASK.door.x1).toBeLessThan(CELLAR.x1 - 0.3);
    expect(MASK.mouth.y1 - MASK.mouth.y0).toBeGreaterThan(1.8);
    expect(MASK.mouth.y0 - WING.y).toBeLessThan(1.38);
  });

  it("keeps the room behind the mouth hidden inside the hollow face", () => {
    for (let x = MASK.door.x0 - 1.4; x <= MASK.door.x1 + 0.3; x += 0.02)
      for (let y = WING.y; y <= MASK.mouth.y1 + 0.2; y += 0.02) if (!maskOpen(x, y)) expect(MASK.rim + maskDepth(x, y)).toBeLessThan(MASK.mouth.back - 0.1);
  });
});

describe("upper gallery", () => {
  const jug = Math.max(...HULL_PROFILE.map(([r]) => r));

  it("lets a jug through the hole that looks smaller and not the one that looks bigger", () => {
    expect(bore("real").clear).toBeGreaterThan(jug + 0.01);
    expect(bore("decoy").clear).toBeLessThan(jug);
    expect(Math.min(...surround("real").map((d) => d.r))).toBeGreaterThan(bore("real").clear);
    expect(Math.max(...surround("decoy").map((d) => d.r))).toBeLessThan(bore("decoy").clear);
    expect(HOLES.real.d / HOLES.decoy.d).toBeLessThan(1.2);
  });

  it("runs the real bore downhill out over the plate in the white room", () => {
    const { from, to } = bore("real");
    expect(to.y).toBeLessThan(from.y);
    expect(to.x).toBeCloseTo(PORTHOLE.back, 6);
    expect(to.y - UPPER.y).toBeGreaterThan(0.3);
    expect(Math.abs(to.z - WHITE.plate.z)).toBeLessThan(WHITE.plate.size / 2);
  });

  it("paints rings that drift in turn one way and the other", () => {
    const rings = snakeRings();
    expect(rings.length).toBeGreaterThan(4);
    for (let i = 1; i < rings.length; i++) {
      expect(rings[i].r).toBeGreaterThan(rings[i - 1].r);
      expect(rings[i].turn).toBe(-rings[i - 1].turn);
    }
  });
});
