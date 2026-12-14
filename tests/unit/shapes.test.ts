import { describe, expect, it } from "vitest";
import { BufferGeometry, Vector3 } from "three";
import { assemble, chamferBox, lathe, part, rod, triangles } from "../../src/engine/style/shapes";

function closed(g: BufferGeometry) {
  const pos = g.getAttribute("position");
  const q = (x: number) => Math.round(x * 1e5) || 0;
  const key = (i: number) => `${q(pos.getX(i))},${q(pos.getY(i))},${q(pos.getZ(i))}`;
  const edges = new Map<string, number>();
  for (let f = 0; f < pos.count / 3; f++)
    for (let e = 0; e < 3; e++) {
      const a = key(f * 3 + e);
      const b = key(f * 3 + ((e + 1) % 3));
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      edges.set(k, (edges.get(k) ?? 0) + 1);
    }
  return [...edges.values()].every((n) => n === 2);
}

function volume(g: BufferGeometry) {
  const pos = g.getAttribute("position");
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  let v = 0;
  for (let f = 0; f < pos.count / 3; f++) {
    a.fromBufferAttribute(pos, f * 3);
    b.fromBufferAttribute(pos, f * 3 + 1);
    c.fromBufferAttribute(pos, f * 3 + 2);
    v += a.dot(b.clone().cross(c)) / 6;
  }
  return v;
}

describe("shapes", () => {
  it("chamferBox is a closed, outward facing solid a little smaller than its box", () => {
    const g = chamferBox(1, 0.5, 0.3, 0.04);
    expect(triangles(g)).toBe(44);
    expect(closed(g)).toBe(true);
    const v = volume(g);
    expect(v).toBeLessThan(0.15);
    expect(v).toBeGreaterThan(0.15 * 0.9);
  });

  it("rod and lathe profiles are closed and outward facing", () => {
    for (const g of [rod(0.05, 1, 8), lathe([[0, 0], [0.5, 0], [0.5, 0.2], [0, 0.2]], 12)]) {
      expect(closed(g)).toBe(true);
      expect(volume(g)).toBeGreaterThan(0);
    }
  });

  it("assemble merges painted parts into one geometry with colours", () => {
    const g = assemble([part(chamferBox(1, 1, 1), [1, 0, 0], { at: [0, 0.5, 0] }), part(rod(0.1, 1), [0, 1, 0], { at: [2, 0, 0] })]);
    expect(g.getAttribute("color").count).toBe(g.getAttribute("position").count);
    expect(g.getAttribute("normal").count).toBe(g.getAttribute("position").count);
  });
});
