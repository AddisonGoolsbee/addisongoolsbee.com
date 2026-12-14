import { Vector3 } from "three";
import type { PaletteName } from "../../../palette";
import { Build, ballOf, cached, convex, decal, fit, mix, shell, slab, type P3, type RGB, type Skin, type Tint } from "./kit/look";

const T = 0.035;
const mirror = (pts: P3[]): P3[] => pts.map(([x, y, z]) => [x, y, -z]);

function crane(b: Build, main: Tint, under: Tint) {
  b.add(
    convex([
      [0.34, -0.06, 0],
      [-0.34, -0.06, 0],
      [0, -0.34, 0],
      [0, 0.06, 0.15],
      [0, 0.06, -0.15],
      [0.12, 0.08, 0],
      [-0.12, 0.08, 0],
    ]),
    under,
  );
  const inner: P3[] = [
    [-0.27, 0.03, 0.1],
    [0.27, 0.03, 0.1],
    [0.1, 0.24, 0.52],
    [-0.12, 0.24, 0.52],
  ];
  const outer: P3[] = [
    [-0.12, 0.24, 0.52],
    [0.1, 0.24, 0.52],
    [-0.16, 0.44, 0.98],
  ];
  for (const wing of [inner, outer]) {
    b.add(slab(wing, T), main);
    b.add(slab(mirror(wing), T), main);
  }
  b.add(slab([[0.17, -0.15, 0], [0.33, -0.04, 0], [0.72, 0.6, 0]], 0.06), under);
  b.add(slab([[0.66, 0.53, 0], [0.75, 0.63, 0], [0.92, 0.46, 0]], 0.05), main);
  b.add(slab([[-0.17, -0.15, 0], [-0.33, -0.04, 0], [-0.8, 0.56, 0]], 0.06), under);
}

function waterBomb(b: Build, main: Tint, under: Tint) {
  const k = 0.6;
  const faces: [Vector3, Vector3, Vector3][] = [
    [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)],
    [new Vector3(-1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)],
    [new Vector3(0, 1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1)],
    [new Vector3(0, -1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1)],
    [new Vector3(0, 0, 1), new Vector3(1, 0, 0), new Vector3(0, 1, 0)],
    [new Vector3(0, 0, -1), new Vector3(1, 0, 0), new Vector3(0, 1, 0)],
  ];
  faces.forEach(([n, u, v], f) => {
    const corner = (a: number, c: number) => n.clone().add(u.clone().multiplyScalar(a)).add(v.clone().multiplyScalar(c)).multiplyScalar(k);
    const ring = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    const mids = ring.map((p, i) => p.clone().add(ring[(i + 1) % 4]).multiplyScalar(0.5).multiplyScalar(1.16));
    const centre = n.clone().multiplyScalar(k * 0.84);
    const tris: P3[][] = [];
    ring.forEach((p, i) => {
      tris.push([p.toArray() as P3, mids[i].toArray() as P3, centre.toArray() as P3]);
      tris.push([mids[i].toArray() as P3, ring[(i + 1) % 4].toArray() as P3, centre.toArray() as P3]);
    });
    b.add(shell(tris), f % 2 === 0 ? main : under, { seed: f });
  });
  const top = new Vector3(0, k * 0.84, 0);
  b.add(decal([0, 1, 2, 3].map((i) => top.clone().add(new Vector3(Math.cos(i * Math.PI / 2 + Math.PI / 4) * 0.07, 0, Math.sin(i * Math.PI / 2 + Math.PI / 4) * 0.07)).toArray() as P3), new Vector3(0, 1, 0), 0.02), "ink", { outline: false, jitter: 0 });
}

function star(b: Build, main: Tint) {
  const tris: P3[][] = [];
  const tip = (k: number): P3 => [Math.cos(Math.PI / 2 + (k * 2 * Math.PI) / 5), Math.sin(Math.PI / 2 + (k * 2 * Math.PI) / 5), 0];
  const notch = (k: number): P3 => [Math.cos(Math.PI / 2 + ((k + 0.5) * 2 * Math.PI) / 5) * 0.44, Math.sin(Math.PI / 2 + ((k + 0.5) * 2 * Math.PI) / 5) * 0.44, 0];
  for (const side of [1, -1]) {
    const centre: P3 = [0, 0, 0.34 * side];
    for (let k = 0; k < 5; k++) {
      const t = tip(k);
      const ridge: P3 = [t[0] * 0.5, t[1] * 0.5, 0.21 * side];
      tris.push([notch(k - 1), t, ridge], [t, notch(k), ridge], [notch(k - 1), ridge, centre], [ridge, notch(k), centre]);
    }
  }
  b.add(shell(tris), main, { jitter: 0.06 });
}

function plane(b: Build, main: Tint, under: Tint) {
  const wing: P3[] = [
    [0.95, 0.02, 0.01],
    [-0.72, 0.02, 0.05],
    [-0.78, 0.15, 0.64],
  ];
  b.add(slab(wing, T), main);
  b.add(slab(mirror(wing), T), main);
  b.add(slab([[0.92, 0, 0], [-0.7, 0, 0], [-0.66, -0.27, 0], [0.2, -0.12, 0]], 0.05), under);
  b.add(slab([[0.5, 0.05, 0.02], [-0.7, 0.05, 0.08], [-0.72, 0.11, 0.3]], 0.02), under);
  b.add(slab(mirror([[0.5, 0.05, 0.02], [-0.7, 0.05, 0.08], [-0.72, 0.11, 0.3]]), 0.02), under);
}

function fortune(b: Build, pockets: Tint[], under: Tint) {
  const g = 0.025;
  [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ].forEach(([sx, sz], i) => {
    const x0 = sx * g;
    const z0 = sz * g;
    const x1 = sx * 0.52;
    const z1 = sz * 0.52;
    b.add(
      convex([
        [x0, 0, z0],
        [x1, 0, z0],
        [x1, 0, z1],
        [x0, 0, z1],
        [sx * 0.29, 0.56, sz * 0.29],
      ]),
      pockets[i % pockets.length],
      { seed: i },
    );
  });
  b.add(convex([-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => [[sx * 0.54, -0.01, sz * 0.54] as P3, [sx * 0.54, -0.05, sz * 0.54] as P3]))), under);
  b.add(
    convex([0, 1, 2, 3].flatMap((k) => {
      const a = (k * Math.PI) / 2;
      return [[Math.cos(a) * 0.5, -0.05, Math.sin(a) * 0.5] as P3, [Math.cos(a) * 0.5, -0.09, Math.sin(a) * 0.5] as P3];
    })),
    pockets[1 % pockets.length],
  );
}

function fox(b: Build, fur: Tint, light: Tint) {
  const half: P3[] = [
    [-0.66, 0.26, 0],
    [0, 0.26, 0.16],
    [0, -0.68, 0.1],
  ];
  const lift = 0.04;
  const normal = (tri: P3[]) => {
    const [a, c, d] = tri.map((p) => new Vector3(...p));
    const n = c.sub(a).cross(d.sub(a)).normalize();
    return n.z < 0 ? n.negate() : n;
  };
  const shrink = (tri: P3[], k: number): P3[] => {
    const c = tri.reduce((s, p) => s.add(new Vector3(...p)), new Vector3()).divideScalar(3);
    return tri.map((p) => new Vector3(...p).sub(c).multiplyScalar(k).add(c).toArray() as P3);
  };
  b.add(slab(half, 0.05), fur, { seed: 1 });
  b.add(slab(half.map(([x, y, z]) => [-x, y, z] as P3), 0.05), fur, { seed: 2 });
  for (const s of [1, -1]) {
    const ear: P3[] = [
      [s * 0.64, 0.26, -0.01],
      [s * 0.14, 0.26, 0.1],
      [s * 0.5, 0.86, -0.04],
    ];
    b.add(slab(ear, 0.05), fur, { seed: 3 + s });
    b.add(decal(shrink(ear, 0.55), normal(ear), lift), light, { outline: false, jitter: 0 });
    const side = half.map(([x, y, z]) => [-s * x, y, z] as P3);
    const face = normal(side);
    const at = (x: number, y: number): P3 => [s * x, y, -0.2424 * x + 0.0638 * y + 0.1434];
    b.add(decal([at(0.2, 0.06), at(0.31, 0.11), at(0.4, 0.06), at(0.31, 0.02)], face, lift), "ink", { outline: false, jitter: 0 });
    b.add(decal([at(0.02, -0.3), at(0.3, -0.08), at(0.02, -0.56)], face, lift), light, { outline: false, jitter: 0 });
  }
  b.add(convex([[-0.07, -0.58, 0.12], [0.07, -0.58, 0.12], [0, -0.72, 0.1], [0, -0.62, 0.19]]), "ink");
}

function boat(b: Build, main: Tint, under: Tint) {
  const top = 0.06;
  const bottom = -0.34;
  b.add(
    convex([
      [0.95, top, 0.17],
      [0.95, top, -0.17],
      [-0.95, top, 0.17],
      [-0.95, top, -0.17],
      [0.52, bottom, 0.06],
      [0.52, bottom, -0.06],
      [-0.52, bottom, 0.06],
      [-0.52, bottom, -0.06],
    ]),
    main,
  );
  b.add(slab([[-0.52, top - 0.02, 0], [0.52, top - 0.02, 0], [0, 0.78, 0]], 0.07), under);
  b.add(slab([[-0.5, top, 0.05], [0.5, top, 0.05], [0, 0.6, 0.03]], 0.03), main);
  b.add(slab([[-0.5, top, -0.05], [0.5, top, -0.05], [0, 0.6, -0.03]], 0.03), main);
}

const paper = (c: PaletteName): RGB => mix(c, "moonlit", 0.08);
const back = (c: PaletteName): RGB => mix(c, "moonlit", 0.62);

const COLOURS: PaletteName[] = ["berry", "lagoon", "gold", "moonlit", "plum", "gold-lo", "crystal", "go", "portal"];

const FOLDS: ((b: Build, c: PaletteName) => void)[] = [
  (b, c) => crane(b, paper(c), back(c)),
  (b, c) => waterBomb(b, paper(c), "moonlit"),
  (b, c) => star(b, paper(c)),
  (b, c) => plane(b, paper(c), back(c)),
  (b, c) => fortune(b, [paper(c), "moonlit", paper("berry"), "moonlit-lo"], back(c)),
  (b, c) => fox(b, mix(c === "moonlit" ? "gold-lo" : c, "berry", 0.3), "moonlit"),
  (b, c) => boat(b, paper(c), back(c)),
];

function build(i: number, round: number) {
  const b = new Build();
  const c = COLOURS[(i + round * 3) % COLOURS.length];
  FOLDS[i](b, c);
  return fit(b.geometry(), 0.97, true);
}

const origami: Skin = {
  id: "origami",
  name: "Origami",
  ball: (index, seed) => {
    const i = index % FOLDS.length;
    const round = Math.floor(index / FOLDS.length) % 3;
    return ballOf(seed + index * 7, cached(`origami-${i}-${round}`, () => build(i, round)));
  },
};

export default origami;
