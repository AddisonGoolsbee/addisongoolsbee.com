import { BoxGeometry, BufferGeometry, CylinderGeometry, Group, Mesh, PlaneGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { color, faceted, paint, toon, withOutline } from "../../engine/style";
import { DOOR, M, POST, WALL, along } from "./layout";

const slab = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, segs = 1) => {
  const g = new BoxGeometry(x1 - x0, y1 - y0, z1 - z0, 1, 1, segs);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const flat = g.toNonIndexed();
  g.dispose();
  return flat;
};

const finish = (parts: BufferGeometry[], tint: string, jitter = 0.05) => {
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

export function wallGeometry(kind: "solid" | "door", segs: number) {
  const t = WALL.thick / 2;
  const g = along(DOOR.width / 2);
  const spans: [number, number][] = kind === "solid" ? [[-M, M]] : [[-M, -g], [g, M]];
  const low = spans.map(([z0, z1]) => slab(M - t, M + t, z0, z1, 0, BAND, segs));
  const high = spans.map(([z0, z1]) => slab(M - t, M + t, z0, z1, BAND, WALL.height, segs));
  if (kind === "door") high.push(slab(M - t, M + t, -g, g, DOOR.height, WALL.height, 1));
  const geometry = mergeGeometries([finish(low, "plum-deep", 0.05), finish(high, "paper", 0.04)]);
  return geometry;
}

export function trimGeometry(kind: "solid" | "door" | "open") {
  const t = WALL.thick / 2 + 0.03;
  const h = 0.12;
  if (kind === "open") return finish([slab(M - 0.08, M + 0.08, -M, M, 0, 0.05, 8)], "gold", 0.03);
  if (kind === "solid") return finish([slab(M - t, M + t, -M, M, WALL.height - h, WALL.height, 8)], "lagoon-deep", 0.03);
  const g = along(DOOR.width / 2);
  return finish(
    [
      slab(M - t, M + t, -M, M, WALL.height - h, WALL.height, 8),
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
  return finish([slab(M + BACKING, M + BACKING + 0.08, -g, g, 0, DOOR.height + 0.05, 2)], "plum-deep", 0.06);
}

export function postGeometry() {
  const g = new CylinderGeometry(POST, POST * 1.12, WALL.height + 0.2, 8, 2);
  g.translate(M, (WALL.height + 0.2) / 2, M);
  const cap = new CylinderGeometry(POST * 0.4, POST * 1.05, 0.22, 8, 1);
  cap.translate(M, WALL.height + 0.31, M);
  return finish([g, cap], "plum-deep", 0.05);
}

export function frameModel() {
  const group = new Group();
  const w = DOOR.width / 2;
  const post = 0.16;
  const depth = 0.34;
  const parts = [slab(-w - post, -w, -depth / 2, depth / 2, 0, DOOR.height + post), slab(w, w + post, -depth / 2, depth / 2, 0, DOOR.height + post), slab(-w - post, w + post, -depth / 2, depth / 2, DOOR.height, DOOR.height + post)];
  const g = finish(parts, "lagoon-deep", 0.04);
  group.add(withOutline(new Mesh(g, toon("#ffffff", { vertexColors: true }))));
  const sill = finish([slab(-w, w, -depth / 2, depth / 2, -0.02, 0.012)], "gold", 0.02);
  group.add(new Mesh(sill, toon("#ffffff", { vertexColors: true })));
  return group;
}
