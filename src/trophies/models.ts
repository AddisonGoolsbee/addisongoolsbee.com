import {
  Box3,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  IcosahedronGeometry,
  Shape,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type Material,
} from "three";
import { color, toon } from "../engine/style";
import { assemble, chamferBox, lathe, part, ring, rod, rgb, strut, tube, type RGB } from "../engine/style/shapes";
import type { TrophyModel } from "./registry";

export const HEIGHT = 0.6;

const C = (name: string): RGB => rgb(name);
const painted = () => toon("#ffffff", { vertexColors: true });
const solid = (parts: BufferGeometry[], material: Material = painted()) => new Mesh(assemble(parts), material);
const moved = (geos: BufferGeometry[], m: Matrix4) => geos.map((g) => g.applyMatrix4(m));
const at = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const turn = (x: number, y: number, z: number) => new Matrix4().makeRotationFromEuler(new Euler(x, y, z));

function starShape(r: number, inner: number, points: number) {
  const s = new Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / points;
    const k = i % 2 ? inner : r;
    if (i) s.lineTo(Math.cos(a) * k, Math.sin(a) * k);
    else s.moveTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  return s;
}

function star(r: number, inner: number, depth: number, points = 5) {
  const g = new ExtrudeGeometry(starShape(r, inner, points), { depth, bevelEnabled: true, bevelThickness: depth * 0.45, bevelSize: r * 0.08, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
}

export const sparkleGeometry = () => star(1, 0.26, 0.1, 4);

function segments(start: Matrix4, lengths: number[], radius: number, bend: Euler, tint: RGB, seed: number) {
  const out: BufferGeometry[] = [];
  let m = start.clone();
  let r = radius;
  lengths.forEach((len, i) => {
    const g = part(rod(r, len * 1.1, 6, r * 0.45), tint, { jitter: 0.05, seed: seed + i });
    out.push(g.applyMatrix4(at(0, len / 2, 0).premultiply(m)));
    m = m.clone().multiply(at(0, len, 0)).multiply(new Matrix4().makeRotationFromEuler(bend));
    r *= 0.9;
  });
  return out;
}

function hand(side: 1 | -1) {
  const gold = C("gold");
  const out: BufferGeometry[] = [
    part(chamferBox(0.034, 0.118, 0.1, 0.012), gold, { at: [0, 0.074, 0], jitter: 0.05, seed: 2 }),
    part(chamferBox(0.03, 0.024, 0.094, 0.01), C("gold-hi"), { at: [side * 0.004, 0.128, 0], jitter: 0.04, seed: 3 }),
    part(rod(0.03, 0.06, 10, 0.01), gold, { at: [0, -0.008, 0], scale: [0.62, 1, 0.95], seed: 4 }),
    part(ring(0.034, 0.009, 4, 16), C("gold-lo"), { at: [0, -0.024, 0], rot: [Math.PI / 2, 0, 0], scale: [0.66, 1, 1], seed: 5 }),
  ];
  const fingers: [number, number][] = [
    [-0.036, 0.076],
    [-0.012, 0.092],
    [0.012, 0.087],
    [0.036, 0.069],
  ];
  fingers.forEach(([z, len], i) => {
    const splay = z * 1.4;
    out.push(...segments(at(0, 0.136, z).multiply(turn(splay, 0, -side * 0.06)), [len * 0.55, len * 0.45], 0.0108, new Euler(0, 0, -side * 0.12), gold, 10 + i * 3));
  });
  out.push(...segments(at(side * 0.006, 0.05, 0.046).multiply(turn(0.85, 0, -side * 0.35)), [0.042, 0.034], 0.014, new Euler(-0.35, 0, -side * 0.3), gold, 30));
  return out;
}

function plinth(radius: number, height: number, band = "gold") {
  const r = radius;
  const h = height;
  return [
    part(
      lathe(
        [
          [0, 0],
          [r, 0],
          [r * 1.02, h * 0.15],
          [r * 1.02, h * 0.38],
          [r * 0.9, h * 0.5],
          [r * 0.78, h * 0.56],
          [r * 0.72, h * 0.92],
          [r * 0.66, h],
          [0, h],
        ],
        14,
      ),
      C("turquoise"),
      { jitter: 0.06, seed: 40 },
    ),
    part(ring(r * 1.02, h * 0.07, 4, 28), C(band), { at: [0, h * 0.27, 0], rot: [Math.PI / 2, 0, 0], seed: 41 }),
    part(ring(r * 0.69, h * 0.05, 4, 24), C("lagoon"), { at: [0, h * 0.96, 0], rot: [Math.PI / 2, 0, 0], seed: 42 }),
  ];
}

function finish(root: Group) {
  const box = new Box3().setFromObject(root);
  const size = box.getSize(new Vector3());
  const k = HEIGHT / Math.max(size.y, size.x * 0.9);
  const inner = new Group();
  inner.add(...root.children);
  inner.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  root.add(inner);
  root.scale.setScalar(k);
  return root;
}

const spinOf = (t: number, speed: number) => t * speed;

function bolt() {
  const pts = [[-0.012, 0.05], [0.022, 0.05], [0.004, 0.012], [0.02, 0.012], [-0.018, -0.05], [-0.004, -0.004], [-0.02, -0.004]].map(([x, y]) => new Vector2(x, y));
  const g = new ExtrudeGeometry(new Shape(pts), { depth: 0.008, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 1 });
  g.translate(0, 0, -0.004);
  return g;
}

export async function clappers(): Promise<TrophyModel> {
  const root = new Group();
  const base = 0.11;
  const parts: BufferGeometry[] = [...plinth(0.15, base)];
  const lean = 0.3;
  parts.push(...moved(hand(1), at(-0.074, base + 0.03, 0).multiply(turn(0, 0, -lean))));
  parts.push(...moved(hand(-1), at(0.074, base + 0.03, 0).multiply(turn(0, 0, lean))));
  parts.push(part(chamferBox(0.2, 0.026, 0.09, 0.01), C("gold-lo"), { at: [0, base + 0.01, 0], seed: 50 }));
  parts.push(part(bolt(), C("gold-hi"), { at: [0, base * 0.7, 0.128], rot: [-0.25, 0, 0], scale: 0.75, seed: 51 }));
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const rr = 0.2 + i * 0.034;
      const from = 0.5 + i * 0.05;
      const pts = Array.from({ length: 6 }, (_, k) => {
        const a = from + (k / 5) * (0.42 - i * 0.06);
        return new Vector3(side * Math.sin(a) * rr, base + 0.04 + Math.cos(a) * rr, -0.01);
      });
      parts.push(part(tube(pts, 0.0062 - i * 0.0008, 10, 4), C(i ? "seafoam" : "cream"), { seed: 60 + i }));
    }
  root.add(solid(parts));
  const burst = new Mesh(assemble([part(star(0.075, 0.022, 0.01, 10), C("gold-hi"), { jitter: 0.03, seed: 70 })]), painted());
  burst.position.set(0, base + 0.25, -0.045);
  root.add(burst);
  finish(root);
  return {
    root,
    tick: (t) => {
      burst.rotation.z = spinOf(t, 0.6);
      burst.scale.setScalar(1 + 0.08 * Math.sin(t * 9.75 * Math.PI));
    },
  };
}

async function digitTexture() {
  await document.fonts.load("600 80px Fredoka");
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = color("ink").getStyle();
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = color("moonlit").getStyle();
  g.font = "600 92px Fredoka";
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (let d = 0; d < 10; d++) {
    g.save();
    g.translate((d + 0.5) * (c.width / 10), c.height / 2);
    g.rotate(Math.PI / 2);
    g.fillText(String(d), 0, 6);
    g.restore();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const ROLL = { at: 0.9, time: 0.8 };

function highFive() {
  const gold = C("gold");
  const out: BufferGeometry[] = [
    part(chamferBox(0.1, 0.104, 0.034, 0.012), gold, { at: [0, 0.07, 0], jitter: 0.05, seed: 21 }),
    part(chamferBox(0.094, 0.026, 0.03, 0.01), C("gold-hi"), { at: [0, 0.112, 0.004], jitter: 0.04, seed: 22 }),
    part(rod(0.036, 0.05, 10, 0.01), gold, { at: [0, 0.004, 0], scale: [1, 1, 0.62], seed: 23 }),
    part(ring(0.038, 0.009, 4, 16), C("gold-lo"), { at: [0, -0.018, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.62, 1], seed: 24 }),
  ];
  const fingers: [number, number][] = [
    [-0.036, 0.074],
    [-0.012, 0.09],
    [0.012, 0.086],
    [0.036, 0.068],
  ];
  fingers.forEach(([x, len], i) => {
    out.push(...segments(at(x, 0.118, 0).multiply(turn(0, 0, -x * 2.2)), [len * 0.55, len * 0.45], 0.0112, new Euler(0.06, 0, 0), gold, 25 + i * 3));
  });
  out.push(...segments(at(0.046, 0.05, 0.004).multiply(turn(0.2, 0, -0.95)), [0.04, 0.034], 0.0145, new Euler(0.1, 0, 0.18), gold, 40));
  return out;
}

function clapRing() {
  return ring(1, 0.22, 3, 10);
}

export async function odometer(): Promise<TrophyModel> {
  const root = new Group();
  const parts: BufferGeometry[] = [
    part(chamferBox(0.48, 0.05, 0.21, 0.014), C("turquoise"), { at: [0, 0.025, 0], seed: 1 }),
    part(chamferBox(0.49, 0.012, 0.22, 0.004), C("gold"), { at: [0, 0.043, 0], seed: 2 }),
    part(chamferBox(0.43, 0.13, 0.15, 0.022), C("night"), { at: [0, 0.114, 0], jitter: 0.05, seed: 3 }),
    part(chamferBox(0.42, 0.044, 0.02, 0.006), C("gold"), { at: [0, 0.153, 0.09], seed: 4 }),
    part(chamferBox(0.42, 0.044, 0.02, 0.006), C("gold"), { at: [0, 0.077, 0.09], seed: 5 }),
    part(chamferBox(0.018, 0.12, 0.02, 0.005), C("gold"), { at: [-0.205, 0.115, 0.09], seed: 6 }),
    part(chamferBox(0.018, 0.12, 0.02, 0.005), C("gold"), { at: [0.205, 0.115, 0.09], seed: 7 }),
    part(chamferBox(0.008, 0.016, 0.008, 0.002), C("ink"), { at: [-0.1, 0.1, 0.103], rot: [0, 0, -0.3], seed: 8 }),
    part(chamferBox(0.008, 0.016, 0.008, 0.002), C("ink"), { at: [0.05, 0.1, 0.103], rot: [0, 0, -0.3], seed: 9 }),
    part(lathe([[0, 0], [0.07, 0], [0.07, 0.012], [0.05, 0.024], [0, 0.024]], 12), C("gold-lo"), { at: [0, 0.179, 0], seed: 10 }),
  ];
  root.add(solid(parts));
  const hand = new Group();
  hand.position.set(0, 0.22, 0);
  hand.add(solid(highFive()));
  root.add(hand);
  const map = await digitTexture();
  const face = toon("#ffffff");
  face.map = map;
  const cap = toon("gold-lo");
  const drumGeo = new CylinderGeometry(0.038, 0.038, 0.036, 20, 1);
  const drums = Array.from({ length: 8 }, (_, i) => {
    const pivot = new Group();
    pivot.position.set(-0.175 + i * 0.05, 0.115, 0.049);
    pivot.rotation.z = Math.PI / 2;
    const drum = new Mesh(drumGeo, [face, cap, cap]);
    pivot.add(drum);
    root.add(pivot);
    return drum;
  });
  const show = (d: number) => -((d + 0.5) / 10) * Math.PI * 2;
  finish(root);
  return {
    root,
    spark: clapRing,
    tick: (t) => {
      const k = Math.min(1, Math.max(0, (t - ROLL.at) / ROLL.time));
      const e = 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;
      drums.forEach((d, i) => (d.rotation.y = i ? show(9 + e) : show(e)));
      const slap = Math.exp(-Math.max(0, t - ROLL.at - ROLL.time) * 7) * (t > ROLL.at + ROLL.time ? 1 : 0);
      hand.rotation.x = -0.35 * slap;
      hand.rotation.z = 0.06 * Math.sin(t * 1.3);
    },
  };
}

export async function lantern(): Promise<TrophyModel> {
  const root = new Group();
  const gold = C("gold");
  const parts: BufferGeometry[] = [
    ...plinth(0.14, 0.07, "gold-lo"),
    part(rod(0.022, 0.08, 8, 0.007), C("gold-lo"), { at: [0, 0.105, 0], seed: 1 }),
    part(chamferBox(0.17, 0.022, 0.17, 0.008), gold, { at: [0, 0.155, 0], seed: 2 }),
    part(chamferBox(0.17, 0.022, 0.17, 0.008), gold, { at: [0, 0.345, 0], seed: 3 }),
    part(lathe([[0, 0], [0.04, 0], [0.04, 0.012], [0.028, 0.024], [0, 0.024]], 8), C("gold-hi"), { at: [0, 0.166, 0], seed: 4 }),
    part(
      lathe(
        [
          [0, 0],
          [0.125, 0],
          [0.125, 0.014],
          [0.03, 0.095],
          [0.018, 0.1],
          [0, 0.1],
        ],
        4,
        Math.PI / 4,
      ),
      C("lagoon-deep"),
      { at: [0, 0.356, 0], jitter: 0.07, seed: 5 },
    ),
    part(rod(0.012, 0.03, 6), C("gold-lo"), { at: [0, 0.47, 0], seed: 6 }),
    part(ring(0.026, 0.007, 4, 14), gold, { at: [0, 0.51, 0], seed: 7 }),
  ];
  for (const [x, z] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ])
    parts.push(part(rod(0.01, 0.18, 6, 0.003), gold, { at: [x * 0.072, 0.25, z * 0.072], seed: 8 + x + z * 2 }));
  const tilt = new Matrix4().makeRotationFromEuler(new Euler(0.38, 0, 0.12));
  const orbit = 0.21;
  const centre = new Vector3(0, 0.25, 0);
  parts.push(part(ring(orbit, 0.0045, 4, 48), C("gold-lo"), { rot: [Math.PI / 2, 0, 0], seed: 20 }).applyMatrix4(tilt).applyMatrix4(at(centre.x, centre.y, centre.z)));
  for (const a of [Math.PI * 0.5, Math.PI * 1.5]) {
    const p = new Vector3(Math.cos(a) * orbit, 0, Math.sin(a) * orbit).applyMatrix4(tilt).add(centre);
    parts.push(part(strut(new Vector3(0, 0.12, 0), p, 0.0035, 4), C("gold-lo"), { seed: 21 }));
  }
  root.add(solid(parts));
  const glass = new Mesh(
    assemble([0, 1, 2, 3].map((i) => part(chamferBox(0.13, 0.168, 0.006, 0.002), C("seafoam"), { at: new Vector3(0, 0.25, 0.069).applyAxisAngle(new Vector3(0, 1, 0), (i * Math.PI) / 2), rot: [0, (i * Math.PI) / 2, 0], seed: 30 + i }))),
    Object.assign(painted(), { transparent: true, opacity: 0.32, depthWrite: false }),
  );
  root.add(glass);
  const flame = new Mesh(
    assemble([part(new OctahedronGeometry(0.044, 0), C("cream"), { scale: [1, 1.75, 1], seed: 40 }), part(new OctahedronGeometry(0.024, 0), C("gold-hi"), { at: [0, -0.01, 0], scale: [1, 1.5, 1], seed: 41 })]),
    new MeshBasicMaterial({ vertexColors: true }),
  );
  flame.position.set(0, 0.25, 0);
  root.add(flame);
  const tints = ["lagoon", "plum", "seafoam", "berry", "moon", "go"];
  const planets = tints.map((tint, i) => {
    const geos = [part(new IcosahedronGeometry(i === 0 ? 0.024 : 0.017 + (i % 3) * 0.003, 0), C(tint), { jitter: 0.08, seed: 50 + i })];
    if (i === 0) geos.push(part(ring(0.038, 0.004, 3, 18), C("seafoam"), { rot: [1.2, 0, 0.3], seed: 60 }));
    const m = new Mesh(assemble(geos), painted());
    root.add(m);
    return m;
  });
  const place = (t: number) =>
    planets.forEach((m, i) => {
      const a = (i / planets.length) * Math.PI * 2 + t * 0.7;
      m.position.set(Math.cos(a) * orbit, 0, Math.sin(a) * orbit).applyMatrix4(tilt).add(centre);
      m.rotation.y = t * 1.5 + i;
    });
  place(0);
  finish(root);
  return {
    root,
    tick: (t) => {
      place(t);
      flame.scale.set(1, 1 + 0.06 * Math.sin(t * 7), 1);
      flame.rotation.y = t * 1.2;
    },
  };
}

function smallKey(tint: RGB, seed: number) {
  return [
    part(rod(0.005, 0.062, 6, 0.002), tint, { at: [0, -0.042, 0], seed }),
    part(ring(0.012, 0.0035, 4, 12), tint, { at: [0, -0.002, 0], seed: seed + 1 }),
    part(chamferBox(0.014, 0.009, 0.004, 0.0015), tint, { at: [0.008, -0.066, 0], seed: seed + 2 }),
    part(chamferBox(0.009, 0.006, 0.004, 0.0015), tint, { at: [0.006, -0.054, 0], seed: seed + 3 }),
  ];
}

export async function lastKey(): Promise<TrophyModel> {
  const root = new Group();
  const gold = C("gold");
  const parts: BufferGeometry[] = [
    part(chamferBox(0.27, 0.032, 0.19, 0.01), C("turquoise"), { at: [0, 0.016, 0], seed: 1 }),
    part(chamferBox(0.28, 0.01, 0.2, 0.003), C("gold-lo"), { at: [0, 0.028, 0], seed: 2 }),
    part(chamferBox(0.2, 0.12, 0.14, 0.016), C("night"), { at: [0, 0.092, 0], jitter: 0.05, seed: 3 }),
    part(chamferBox(0.09, 0.09, 0.01, 0.004), gold, { at: [0, 0.092, 0.073], seed: 4 }),
    part(rod(0.013, 0.008, 10, 0.002), C("ink"), { at: [0, 0.1, 0.079], rot: [Math.PI / 2, 0, 0], seed: 5 }),
    part(chamferBox(0.012, 0.03, 0.008, 0.002), C("ink"), { at: [0, 0.084, 0.079], seed: 6 }),
    part(chamferBox(0.06, 0.012, 0.03, 0.004), gold, { at: [0, 0.157, 0], seed: 7 }),
    part(rod(0.015, 0.25, 8, 0.004), gold, { at: [0, 0.28, 0], seed: 8 }),
    part(ring(0.02, 0.006, 4, 14), C("gold-hi"), { at: [0, 0.2, 0], rot: [Math.PI / 2, 0, 0], seed: 9 }),
    part(chamferBox(0.05, 0.03, 0.03, 0.008), C("gold-lo"), { at: [0, 0.385, 0], seed: 10 }),
    part(ring(0.066, 0.015, 6, 24), gold, { at: [0, 0.465, 0], seed: 11 }),
  ];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    parts.push(part(ring(0.022, 0.0065, 4, 14), C("gold-hi"), { at: [Math.cos(a) * 0.028, 0.465 + Math.sin(a) * 0.028, 0], seed: 12 + i }));
  }
  parts.push(part(ring(0.042, 0.0042, 4, 20), C("gold-lo"), { at: [0, 0.255, 0], rot: [Math.PI / 2 - 0.35, 0, 0.2], seed: 20 }));
  root.add(solid(parts));
  const gem = new Mesh(assemble([part(new OctahedronGeometry(0.03, 0), C("berry"), { scale: [1, 1.2, 0.7], jitter: 0.1, seed: 30 })]), painted());
  gem.position.set(0, 0.465, 0);
  root.add(gem);
  const charms = new Group();
  charms.position.set(0, 0.255, 0);
  const tints = ["moon", "lagoon", "plum"];
  const hang = tints.map((tint, i) => {
    const a = -0.9 + i * 0.9;
    const pivot = new Group();
    pivot.position.set(Math.sin(a) * 0.042, -Math.abs(Math.cos(a)) * 0.012, Math.cos(a) * 0.042);
    const m = new Mesh(assemble(smallKey(C(tint), 40 + i * 5)), painted());
    m.rotation.y = a;
    pivot.add(m);
    charms.add(pivot);
    return pivot;
  });
  root.add(charms);
  finish(root);
  return {
    root,
    tick: (t) => {
      gem.rotation.y = spinOf(t, 1.4);
      hang.forEach((p, i) => (p.rotation.z = 0.16 * Math.sin(t * 2.1 + i * 1.7)));
    },
  };
}
