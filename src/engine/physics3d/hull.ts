import { Vector3 } from "three";
import { ConvexHull } from "three/examples/jsm/math/ConvexHull.js";

export interface HullFace {
  normal: Vector3;
  offset: number;
  verts: number[];
}

export interface HullEdge {
  a: number;
  b: number;
  left: number;
  right: number;
}

export interface Hull {
  verts: Vector3[];
  faces: HullFace[];
  edges: HullEdge[];
  radius: number;
}

const COPLANAR = 1 - 1e-4;

function finish(verts: Vector3[], loops: number[][]): Hull {
  const faces = loops.map((loop) => {
    const a = verts[loop[0]];
    const normal = new Vector3();
    for (let i = 1; i + 1 < loop.length; i++) {
      const u = verts[loop[i]].clone().sub(a);
      const w = verts[loop[i + 1]].clone().sub(a);
      normal.add(u.cross(w));
    }
    normal.normalize();
    return { normal, offset: normal.dot(a), verts: loop };
  });
  const directed = new Map<string, number>();
  faces.forEach((f, fi) => f.verts.forEach((v, i) => directed.set(`${v},${f.verts[(i + 1) % f.verts.length]}`, fi)));
  const edges: HullEdge[] = [];
  faces.forEach((f, fi) =>
    f.verts.forEach((a, i) => {
      const b = f.verts[(i + 1) % f.verts.length];
      if (a > b) return;
      const right = directed.get(`${b},${a}`);
      if (right === undefined) throw new Error("hull is not closed");
      edges.push({ a, b, left: fi, right });
    }),
  );
  const radius = Math.max(...verts.map((v) => v.length()));
  return { verts, faces, edges, radius };
}

export function boxHull(hx: number, hy: number, hz: number): Hull {
  const verts: Vector3[] = [];
  for (const x of [-hx, hx]) for (const y of [-hy, hy]) for (const z of [-hz, hz]) verts.push(new Vector3(x, y, z));
  const loops = [
    [4, 6, 7, 5],
    [0, 1, 3, 2],
    [2, 3, 7, 6],
    [0, 4, 5, 1],
    [1, 5, 7, 3],
    [0, 2, 6, 4],
  ];
  return finish(verts, loops);
}

export function triangleHull(a: Vector3, b: Vector3, c: Vector3): Hull {
  return finish([a, b, c], [[0, 1, 2], [2, 1, 0]]);
}

export function pointsHull(points: Vector3[]): Hull {
  const quick = new ConvexHull().setFromPoints(points);
  const verts: Vector3[] = [];
  const index = (p: Vector3) => {
    const found = verts.findIndex((v) => v.distanceToSquared(p) < 1e-12);
    if (found >= 0) return found;
    verts.push(p.clone());
    return verts.length - 1;
  };
  const groups: { normal: Vector3; offset: number; ids: Set<number> }[] = [];
  for (const face of quick.faces) {
    let e = face.edge;
    const ids: number[] = [];
    do {
      ids.push(index(e.head().point));
      e = e.next;
    } while (e !== face.edge);
    const group = groups.find((g) => g.normal.dot(face.normal) > COPLANAR && Math.abs(g.offset - face.constant) < 1e-4);
    if (group) ids.forEach((i) => group.ids.add(i));
    else groups.push({ normal: face.normal.clone(), offset: face.constant, ids: new Set(ids) });
  }
  const loops = groups.map((g) => {
    const ids = [...g.ids];
    const center = ids.reduce((s, i) => s.add(verts[i]), new Vector3()).divideScalar(ids.length);
    const u = verts[ids[0]].clone().sub(center).normalize();
    const w = g.normal.clone().cross(u);
    const angle = (i: number) => {
      const d = verts[i].clone().sub(center);
      return Math.atan2(d.dot(w), d.dot(u));
    };
    return ids.sort((a, b) => angle(a) - angle(b));
  });
  const used = [...new Set(loops.flat())].sort((a, b) => a - b);
  const remap = new Map(used.map((old, i) => [old, i]));
  return finish(
    used.map((i) => verts[i]),
    loops.map((l) => l.map((i) => remap.get(i)!)),
  );
}

export function hullVolume(hull: Hull) {
  let volume = 0;
  const centroid = new Vector3();
  const o = hull.verts[0];
  for (const f of hull.faces) {
    for (let i = 1; i + 1 < f.verts.length; i++) {
      const a = hull.verts[f.verts[0]].clone().sub(o);
      const b = hull.verts[f.verts[i]].clone().sub(o);
      const c = hull.verts[f.verts[i + 1]].clone().sub(o);
      const v = a.dot(b.clone().cross(c)) / 6;
      volume += v;
      centroid.addScaledVector(a.add(b).add(c), v / 4);
    }
  }
  return { volume, centroid: centroid.divideScalar(volume).add(o) };
}

export function hullInertia(hull: Hull, mass: number): number[] {
  const { volume } = hullVolume(hull);
  const density = mass / volume;
  const c = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const f of hull.faces) {
    for (let i = 1; i + 1 < f.verts.length; i++) {
      const p = [hull.verts[f.verts[0]], hull.verts[f.verts[i]], hull.verts[f.verts[i + 1]]];
      const det = p[0].dot(p[1].clone().cross(p[2]));
      for (let r = 0; r < 3; r++)
        for (let s = 0; s < 3; s++) {
          let sum = 0;
          for (let j = 0; j < 3; j++)
            for (let k = 0; k < 3; k++) sum += (j === k ? 2 : 1) * p[j].getComponent(r) * p[k].getComponent(s);
          c[r * 3 + s] += (density * det * sum) / 120;
        }
    }
  }
  const trace = c[0] + c[4] + c[8];
  return [trace - c[0], -c[1], -c[2], -c[3], trace - c[4], -c[5], -c[6], -c[7], trace - c[8]];
}
