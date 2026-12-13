import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, OctahedronGeometry, PlaneGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { color, faceted, paint, toon, withOutline } from "../../engine/style";
import { DOOR, M, POST, WALL, along } from "./layout";
import { PLINTH, SPIRE } from "./plan";

export const slab = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, segs = 1) => {
  const g = new BoxGeometry(x1 - x0, y1 - y0, z1 - z0, 1, 1, segs);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const flat = g.toNonIndexed();
  g.dispose();
  return flat;
};

export const finish = (parts: BufferGeometry[], tint: string, jitter = 0.05) => {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  parts.forEach((p) => p.dispose());
  return paint(faceted(g), tint, jitter);
};

export function floorGeometry(n: number) {
  const g = new PlaneGeometry(2 * M, 2 * M, n, n);
  g.rotateX(-Math.PI / 2);
  const edge = M - (2 * M) / n;
  return paint(faceted(g), "#ffffff", 0.07, (c) => (n > 4 && Math.max(Math.abs(c.x), Math.abs(c.z)) > edge ? color("#cfe9e4") : null));
}

const BAND = 0.9;

export const WINDOW = { sill: 1.1, head: 2.1, bars: 4 };

export function wallGeometry(kind: "solid" | "door" | "window", segs: number) {
  const t = WALL.thick / 2;
  const g = along(DOOR.width / 2);
  const spans: [number, number][] = kind === "solid" ? [[-M, M]] : [[-M, -g], [g, M]];
  const low = spans.map(([z0, z1]) => slab(M - t, M + t, z0, z1, 0, BAND, segs));
  const high = spans.map(([z0, z1]) => slab(M - t, M + t, z0, z1, BAND, WALL.height, segs));
  if (kind === "door") high.push(slab(M - t, M + t, -g, g, DOOR.height, WALL.height, 1));
  if (kind === "window") {
    low.push(slab(M - t, M + t, -g, g, 0, BAND, 1));
    high.push(slab(M - t, M + t, -g, g, BAND, WINDOW.sill, 1), slab(M - t, M + t, -g, g, WINDOW.head, WALL.height, 1));
    for (let i = 1; i < WINDOW.bars; i++) {
      const z = -g + (2 * g * i) / WINDOW.bars;
      low.push(slab(M - 0.03, M + 0.03, z - 0.025, z + 0.025, WINDOW.sill, WINDOW.head, 1));
    }
  }
  const geometry = mergeGeometries([finish(low, "plum-deep", 0.05), finish(high, "paper", 0.04)]);
  return geometry;
}

export function trimGeometry(kind: "solid" | "door" | "open", segs = 8) {
  const t = WALL.thick / 2 + 0.03;
  const h = 0.12;
  if (kind === "open") return finish([slab(M - 0.08, M + 0.08, -M, M, 0, 0.05, segs)], "gold", 0.03);
  const top = WALL.height + 0.02;
  if (kind === "solid") return finish([slab(M - t, M + t, -M, M, WALL.height - h, top, segs)], "lagoon-deep", 0.03);
  const g = along(DOOR.width / 2);
  return finish(
    [
      slab(M - t, M + t, -M, M, WALL.height - h, top, segs),
      slab(M - t, M + t, -g - 0.06, -g + 0.02, 0, DOOR.height, 1),
      slab(M - t, M + t, g - 0.02, g + 0.06, 0, DOOR.height, 1),
    ],
    "lagoon-deep",
    0.03,
  );
}

export const BACKING = 0.62;

export function backingGeometry() {
  const g = along(DOOR.width / 2) + 0.1;
  return finish([slab(M + BACKING, M + BACKING + 0.08, -g, g, 0, DOOR.height + 0.05, 2)], "night", 0.03);
}

export function postGeometry(sides = 8) {
  const g = new CylinderGeometry(POST, POST * 1.12, WALL.height + 0.2, sides, sides > 5 ? 2 : 1, sides <= 5);
  g.translate(M, (WALL.height + 0.2) / 2, M);
  const cap = new CylinderGeometry(POST * 0.4, POST * 1.05, 0.22, sides, 1, sides <= 5);
  cap.translate(M, WALL.height + 0.31, M);
  return finish([g, cap], "plum-deep", 0.05);
}

export function frameModel(door = DOOR, tint = "lagoon-deep") {
  const group = new Group();
  const w = door.width / 2;
  const post = 0.16;
  const depth = 0.34;
  const parts = [slab(-w - post, -w, -depth / 2, depth / 2, 0, door.height + post), slab(w, w + post, -depth / 2, depth / 2, 0, door.height + post), slab(-w - post, w + post, -depth / 2, depth / 2, door.height, door.height + post)];
  const g = finish(parts, tint, 0.04);
  group.add(withOutline(new Mesh(g, toon("#ffffff", { vertexColors: true }))));
  const sill = finish([slab(-w, w, -depth / 2, depth / 2, -0.02, 0.012)], "gold", 0.02);
  group.add(new Mesh(sill, toon("#ffffff", { vertexColors: true })));
  return group;
}

const radial = (theta: number, r0: number, r1: number, width: number, y0: number, y1: number) => {
  const g = slab(r0, r1, -width / 2, width / 2, y0, y1);
  g.rotateY(-theta);
  return g;
};

export function lanternGeometry() {
  const post = new CylinderGeometry(0.09, 0.14, 1.5, 8, 2);
  post.translate(0, 0.75, 0);
  const cup = new CylinderGeometry(0.2, 0.1, 0.14, 8, 1);
  cup.translate(0, 1.55, 0);
  return finish([post, cup], "plum-deep", 0.05);
}

export function lanternGlowGeometry() {
  const g = new OctahedronGeometry(0.2, 0);
  g.scale(1, 1.4, 1);
  g.translate(0, 1.86, 0);
  return finish([g], "paper", 0.02);
}

export function lampGeometry() {
  const post = new CylinderGeometry(0.05, 0.08, 0.85, 6, 1);
  post.translate(0, 0.425, 0);
  return finish([post], "lagoon-deep", 0.04);
}

export function lampGlowGeometry() {
  const g = new OctahedronGeometry(0.1, 0);
  g.translate(0, 0.95, 0);
  return finish([g], "gold", 0.02);
}

export function spireGeometry() {
  const column = new CylinderGeometry(SPIRE.column + 0.1, SPIRE.column + 0.16, SPIRE.top, 10, 3);
  column.translate(0, SPIRE.top / 2, 0);
  const lip = new CylinderGeometry(SPIRE.column + 0.22, SPIRE.column + 0.12, 0.14, 10, 1);
  lip.translate(0, SPIRE.top - 0.07, 0);
  const step = (2 * Math.PI - 0.5) / SPIRE.steps;
  const steps = Array.from({ length: SPIRE.steps }, (_, i) => radial(i * step, SPIRE.inner, SPIRE.outer, SPIRE.width, 0, SPIRE.rise * (i + 1)));
  return mergeGeometries([finish([column, lip], "plum-deep", 0.05), finish(steps, "paper", 0.06)]);
}

export function needleGeometry() {
  const g = new ConeGeometry(0.16, SPIRE.needle - SPIRE.top, 6, 4);
  g.translate(0, SPIRE.top + (SPIRE.needle - SPIRE.top) / 2, 0);
  return finish([g], "gold", 0.03);
}

export function plinthGeometry() {
  const h = PLINTH.half;
  const s = PLINTH.step;
  return finish([slab(-h, h, -h, h, 0, PLINTH.top), slab(h, h + s, -h, h, 0, (PLINTH.top * 2) / 3), slab(h + s, h + 2 * s, -h, h, 0, PLINTH.top / 3)], "paper-dim", 0.05);
}

export function sockGeometry() {
  return finish([slab(-0.05, 0.05, -0.05, 0.05, 0.02, 0.3), slab(-0.05, 0.05, -0.05, 0.16, 0.02, 0.1), slab(-0.055, 0.055, -0.055, 0.055, 0.24, 0.3)], "berry", 0.05);
}

export function parallelsGeometry() {
  const a = new CylinderGeometry(0.018, 0.018, 0.42, 5, 1);
  a.rotateZ(Math.PI / 2 - 0.12);
  a.translate(0, 0.08, -0.05);
  const b = new CylinderGeometry(0.018, 0.018, 0.42, 5, 1);
  b.rotateZ(Math.PI / 2 + 0.12);
  b.translate(0, 0.08, 0.05);
  return finish([a, b], "crystal", 0.02);
}

export function pointGeometry() {
  const g = new OctahedronGeometry(0.11, 0);
  g.translate(0, 0.2, 0);
  return finish([g], "gold", 0.02);
}
