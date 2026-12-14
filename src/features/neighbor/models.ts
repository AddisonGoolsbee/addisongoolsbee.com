import { BufferGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, Shape, ShapeGeometry, TorusGeometry, Vector3 } from "three";
import { chamferBox } from "../../engine/style/shapes";
import { palette, type PaletteName } from "../../palette";

interface Model {
  root: Group;
  sway?: boolean;
  tick?: (t: number) => void;
}

const mat = (name: PaletteName | `#${string}`, rough = 0.8) => new MeshStandardMaterial({ color: name.startsWith("#") ? name : palette[name as PaletteName], flatShading: true, roughness: rough, metalness: 0.02, side: DoubleSide });

const mesh = (g: BufferGeometry, name: PaletteName | `#${string}`, at: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0], rough?: number) => {
  const m = new Mesh(g, mat(name, rough));
  m.position.set(...at);
  m.rotation.set(...rot);
  return m;
};

function triangle(w: number, h: number) {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, -h);
  s.closePath();
  return new ShapeGeometry(s);
}

function envelope(seal: PaletteName, urgent: boolean): Model {
  const g = new Group();
  g.add(mesh(chamferBox(1.25, 0.8, 0.05, 0.02), "moonlit"));
  g.add(mesh(triangle(1.22, 0.46), "moonlit-lo", [0, 0.39, 0.03]));
  g.add(mesh(new CylinderGeometry(0.11, 0.12, 0.04, 9), seal, [0, -0.06, 0.04], [Math.PI / 2, 0, 0], 0.5));
  g.add(mesh(chamferBox(0.22, 0.26, 0.02, 0.01), "turquoise", [0.44, 0.22, 0.035]));
  g.add(mesh(new IcosahedronGeometry(0.06, 0), "moon", [0.44, 0.24, 0.06]));
  if (urgent) g.add(mesh(chamferBox(0.9, 0.12, 0.02, 0.01), "turquoise", [-0.08, -0.25, 0.04], [0, 0, 0.18]));
  else for (const y of [-0.22, -0.3]) g.add(mesh(chamferBox(0.5, 0.025, 0.012), "ink", [-0.2, y, 0.035]));
  g.rotation.set(-0.15, 0.35, 0.08);
  return { root: g, sway: true };
}

function lump(geo: BufferGeometry, seed: number, amount: number) {
  const pos = geo.getAttribute("position");
  const v = new Vector3();
  const seen = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let k = seen.get(key);
    if (k === undefined) {
      const s = Math.sin((v.x * 12.9 + v.y * 78.2 + v.z * 37.7 + seed) * 43.1) * 4375.5;
      k = 1 + (s - Math.floor(s) - 0.5) * amount;
      seen.set(key, k);
    }
    pos.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

function mitten(side: 1 | -1, seed: number) {
  const m = new Group();
  m.add(mesh(lump(new IcosahedronGeometry(0.34, 1), seed, 0.12).scale(0.86, 1.22, 0.5), "lagoon-deep", [0, 0.12, 0]));
  m.add(mesh(lump(new IcosahedronGeometry(0.13, 1), seed + 1, 0.1).scale(0.8, 1.35, 0.7), "lagoon-deep", [0.27 * side, 0.02, 0.02], [0, 0, -0.55 * side]));
  m.add(mesh(new CylinderGeometry(0.27, 0.25, 0.2, 9), "seafoam", [0, -0.34, 0]));
  for (const y of [-0.06, 0.12, 0.3]) m.add(mesh(chamferBox(0.52, 0.035, 0.36, 0.012), "lagoon", [0, y, 0]));
  return m;
}

function mittens(): Model {
  const g = new Group();
  const left = mitten(1, 3);
  left.position.set(-0.22, 0, 0);
  left.rotation.set(0.1, 0.25, 0.22);
  const right = mitten(-1, 7);
  right.position.set(0.24, -0.05, 0.12);
  right.rotation.set(-0.08, -0.3, -0.25);
  g.add(left, right);
  return { root: g, sway: true };
}

function postcard(): Model {
  const g = new Group();
  g.add(mesh(chamferBox(1.3, 0.86, 0.03, 0.015), "moonlit-hi"));
  g.add(mesh(chamferBox(1.16, 0.72, 0.01, 0.004), "night", [0, 0, 0.018]));
  g.add(mesh(new IcosahedronGeometry(0.2, 1).scale(1, 1, 0.35), "#d9875c", [-0.05, 0, 0.04]));
  g.add(mesh(new TorusGeometry(0.3, 0.035, 3, 18).scale(1, 0.3, 0.3), "seafoam", [-0.05, 0, 0.05], [0, 0, -0.3]));
  g.add(mesh(new IcosahedronGeometry(0.05, 0), "moonlit", [0.38, 0.22, 0.03]));
  g.add(mesh(chamferBox(0.2, 0.24, 0.012, 0.004), "turquoise", [0.45, 0.24, -0.022]));
  for (const y of [-0.12, -0.22]) g.add(mesh(chamferBox(0.4, 0.02, 0.008), "ink", [0.3, y, -0.02]));
  g.rotation.set(-0.12, 0.4, -0.06);
  return { root: g, sway: true };
}

function note(): Model {
  const g = new Group();
  g.add(mesh(chamferBox(0.9, 0.62, 0.03, 0.012), "moonlit-hi", [0, 0, 0], [0, 0, 0.04]));
  g.add(mesh(chamferBox(0.9, 0.3, 0.03, 0.012), "moonlit", [0, 0.29, 0.07], [-0.5, 0, 0.04]));
  for (const y of [0.06, -0.06]) g.add(mesh(chamferBox(0.52, 0.025, 0.012), "ink", [-0.06, y, 0.022], [0, 0, 0.04]));
  g.add(mesh(chamferBox(0.22, 0.04, 0.012, 0.006), "turquoise", [0.22, -0.18, 0.022], [0, 0, 0.2]));
  g.rotation.set(-0.2, 0.3, 0.05);
  return { root: g, sway: true };
}

export const NEIGHBOR_MODELS: Record<string, () => Model> = {
  "neighbor-complaint": () => envelope("berry", false),
  "neighbor-cease": () => envelope("plum", true),
  "neighbor-mittens": mittens,
  "neighbor-postcard": postcard,
  "neighbor-invite": () => envelope("gold", false),
  "neighbor-thanks": note,
};
