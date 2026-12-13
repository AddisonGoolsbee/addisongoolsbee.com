import * as THREE from "three";
import { HATCH, RADIUS, isCraterFloor, surfaceRadius } from "../terrain";
import { addScaled, dot, length, normalize, tangent, type V3 } from "../vec";
import { jitter, mix, shade, toon } from "./look";

export function icosphere(detail: number) {
  const t = (1 + Math.sqrt(5)) / 2;
  const verts: V3[] = (
    [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ] as V3[]
  ).map(normalize);
  let faces: [number, number, number][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  for (let d = 0; d < detail; d++) {
    const cache = new Map<number, number>();
    const mid = (a: number, b: number) => {
      const key = a < b ? a * 1e6 + b : b * 1e6 + a;
      let i = cache.get(key);
      if (i === undefined) {
        const p = verts[a];
        const q = verts[b];
        i = verts.push(normalize([p[0] + q[0], p[1] + q[1], p[2] + q[2]])) - 1;
        cache.set(key, i);
      }
      return i;
    };
    const next: [number, number, number][] = [];
    for (const [a, b, c] of faces) {
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }
  return { verts, faces };
}

const MOUTH = 1.3;

function clearMouth(dir: V3): [V3, number, boolean] {
  const offset = tangent(dir, HATCH);
  const d = length(offset) * RADIUS;
  if (dot(dir, HATCH) < 0 || d >= MOUTH) return [dir, surfaceRadius(dir), false];
  const out = d > 1e-6 ? normalize(addScaled(HATCH, offset, MOUTH / d)) : normalize(addScaled(HATCH, [1, 0, 0], MOUTH / RADIUS));
  return [out, surfaceRadius(out) - 0.35, true];
}

export function buildGround() {
  const build = growGround();
  for (let r = build.next(); ; r = build.next()) if (r.done) return r.value;
}

export function* growGround() {
  const ico = icosphere(5);
  yield;
  const placed: ReturnType<typeof clearMouth>[] = [];
  for (let i = 0; i < ico.verts.length; i++) {
    placed.push(clearMouth(ico.verts[i]));
    if (i % 2500 === 2499) yield;
  }
  const verts = placed.map(([d]) => d);
  const radii = placed.map(([, r]) => r);
  const fromAxis = (d: V3) => length(tangent(d, HATCH)) * RADIUS;
  const kept = ico.faces.filter(([a, b, c]) =>
    [
      [a, b],
      [b, c],
      [c, a],
    ].every(([i, j]) => dot(verts[i], HATCH) < 0.9 || fromAxis(normalize(addScaled(verts[i], verts[j], 1))) > 1),
  );
  const positions = new Float32Array(kept.length * 9);
  const colors = new Float32Array(kept.length * 9);
  const base = mix("moon", "moonlit", 0.1);
  const floor = shade("paper-dim", 0.9);
  yield;
  for (let f = 0; f < kept.length; f++) {
    const face = kept[f];
    const c = normalize(face.reduce<V3>((s, i) => [s[0] + verts[i][0], s[1] + verts[i][1], s[2] + verts[i][2]], [0, 0, 0]));
    const tone = isCraterFloor(c) ? floor : base;
    const j = jitter(f * 0.37 + c[0] * 9);
    face.forEach((i, k) => {
      const o = f * 9 + k * 3;
      positions[o] = verts[i][0] * radii[i];
      positions[o + 1] = verts[i][1] * radii[i];
      positions[o + 2] = verts[i][2] * radii[i];
      colors[o] = tone[0] * j;
      colors[o + 1] = tone[1] * j;
      colors[o + 2] = tone[2] * j;
    });
    if (f % 6000 === 5999) yield;
  }
  yield;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return new THREE.Mesh(geometry, toon({ vertexColors: true, radial: true }));
}
