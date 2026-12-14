import { AdditiveBlending, BoxGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, IcosahedronGeometry, Matrix4, Mesh, MeshBasicMaterial, Shape, TorusGeometry, Vector3, type BufferGeometry, type Material } from "three";
import { TriMesh, box, type World } from "../../engine/physics3d";
import { color, faceted, hash, paint, toon, withOutline } from "../../engine/style";
import { assemble, beam, box as slab, chamferBox, lathe, part as piece, placed, ring, rod, type RGB } from "../../engine/style/shapes";
import { RAIL_GAP } from "../illusions/layout";

export const LOT = { w: 40, front: -21, back: 15 };
export const SCREEN = { z: -18, w: 14, h: 7.875, bottom: 3.2, center: new Vector3(0, 3.2 + 7.875 / 2, -18) };
export const CATWALK = { y: SCREEN.bottom + SCREEN.h + 0.25, z: -18.2 };
export const BOOTH = { x: 0, z: 10.5, w: 5, d: 3, h: 3 };
export const VENT_A = new Vector3(5.5, 0, -6.5);
export const VENT_B = new Vector3(-3, 0, -12.6);
export const GATE = { x: 0, z: 15, w: 4.6, h: 2.6 };
export const SPAWN = new Vector3(5.2, 0.02, 12.6);
export const PROJECTOR = new Vector3(0, 2.0, BOOTH.z - BOOTH.d / 2 + 0.2);

export function part(world: World, parent: Group, size: [number, number, number], at: [number, number, number], material: Material | null, solid = true) {
  if (material) {
    const m = withOutline(new Mesh(faceted(new BoxGeometry(...size)), material));
    m.position.set(...at);
    parent.add(m);
  }
  if (solid) world.add({ shape: box(...size), kind: "static", position: new Vector3(...at), friction: 0.8 });
}

export function nucleusGeometry() {
  const g = new IcosahedronGeometry(1, 4);
  const pos = g.getAttribute("position");
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    const n = v.clone();
    const r = 1 + 0.12 * (hash(Math.round(n.x * 6), Math.round(n.y * 6), Math.round(n.z * 6)) - 0.5);
    v.set(n.x * 31 * r, n.y * 17 * r - 16.6, n.z * 27 * r - 3);
    if (v.y > -0.05) v.y = -0.05 - hash(i, 1, 2) * 0.02;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const ice = new Color("#cfe6f2");
  const dark = new Color("#4a4f66");
  const dust = new Color("#7d7a8f");
  return paint(faceted(g), "#7d7a8f", 0.08, (c) => (c.y > -0.2 ? dust : c.y > -6 ? (hash(c.x, c.z, 3) > 0.6 ? ice : dust) : dark));
}

export function buildNucleus(world: World) {
  const geometry = nucleusGeometry();
  const mesh = withOutline(new Mesh(geometry, toon("#ffffff", { vertexColors: true })));
  world.addMesh(TriMesh.fromGeometry(geometry, new Matrix4()));
  return mesh;
}

export function buildLot(world: World) {
  const group = new Group();
  const asphalt = new Mesh(new BoxGeometry(LOT.w, 0.1, LOT.back - LOT.front), toon("#3a3a4e"));
  asphalt.position.set(0, -0.03, (LOT.back + LOT.front) / 2);
  group.add(asphalt);
  world.add({ shape: box(LOT.w, 0.1, LOT.back - LOT.front), kind: "static", position: asphalt.position.clone(), friction: 0.9 });
  const paintMat = toon("paper-dim");
  for (const z of [-7.5, -1.5, 4.5])
    for (let x = -15; x <= 15; x += 5) {
      const line = new Mesh(new BoxGeometry(0.12, 0.02, 3.4), paintMat);
      line.position.set(x, 0.03, z);
      group.add(line);
    }
  return group;
}

const CAR_COLORS = ["#ff4d6d", "#7fe283", "#ffcf3f", "#5fd6e8", "#a26bff", "#ff9ad0", "#e8edff"];

const CHROME: RGB = rgb("#c9cfe0");
const GLASS: RGB = rgb("#2a2f4a");
const INK: RGB = rgb("ink");
const TAIL: RGB = rgb("#c8283c");

function rgb(name: string): RGB {
  const c = color(name);
  return [c.r, c.g, c.b];
}

function side(points: [number, number][], width: number, bevel: number, arches: number[] = []) {
  const s = new Shape();
  s.moveTo(...points[0]);
  for (const [u, y] of points.slice(1)) {
    const arch = arches.find((c) => Math.abs(u - (c + 0.44)) < 1e-6);
    if (arch !== undefined) {
      s.lineTo(arch - 0.44, 0.3);
      s.absarc(arch, 0.3, 0.44, Math.PI, 0, true);
    }
    s.lineTo(u, y);
  }
  const g = new ExtrudeGeometry(s, { depth: width - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 2 });
  g.translate(0, 0, -(width - 2 * bevel) / 2);
  return g.rotateY(Math.PI / 2);
}

function roofed(g: BufferGeometry, top: RGB) {
  const nor = g.getAttribute("normal");
  const col = g.getAttribute("color");
  for (let i = 0; i < nor.count; i++) if (nor.getY(i) > 0.95) col.setXYZ(i, ...top);
  return g;
}

function carParts(paintRgb: RGB) {
  const body = side(
    [
      [-2.06, 0.3],
      [-0.86, 0.3],
      [1.74, 0.3],
      [2.0, 0.3],
      [2.08, 0.42],
      [2.08, 0.72],
      [1.95, 0.9],
      [0.76, 0.98],
      [-1.4, 0.98],
      [-1.98, 0.94],
      [-2.08, 0.8],
      [-2.08, 0.42],
    ],
    1.9,
    0.04,
    [-1.3, 1.3],
  );
  const house = side(
    [
      [0.72, 0.98],
      [-1.32, 0.98],
      [-0.98, 1.55],
      [0.36, 1.55],
    ],
    1.62,
    0.03,
  );
  const fins = [-1, 1].map((s) =>
    piece(
      side(
        [
          [-1.15, 0.96],
          [-2.06, 0.93],
          [-2.05, 1.18],
        ],
        0.07,
        0,
      ),
      paintRgb,
      { at: [s * 0.9, 0, 0] },
    ),
  );
  const shell = assemble([piece(body, paintRgb), ...fins]);
  const trim: BufferGeometry[] = [roofed(piece(house, GLASS), paintRgb)];
  for (const s of [-1, 1]) {
    const x = s * 0.815;
    trim.push(
      piece(beam(new Vector3(x, 0.98, -0.72), new Vector3(x, 1.56, -0.36), 0.04, 0.09, 0), paintRgb),
      piece(beam(new Vector3(x, 0.98, 1.32), new Vector3(x, 1.56, 0.98), 0.04, 0.12, 0), paintRgb),
      piece(slab(0.02, 0.04, 3.1), CHROME, { at: [s * 0.96, 0.84, 0.05] }),
      piece(slab(0.3, 0.1, 0.03), TAIL, { at: [s * 0.62, 0.72, 2.13] }),
    );
    for (const z of [-1.3, 1.3]) {
      trim.push(piece(lathe([[0.34, -0.11], [0.34, 0.11], [0, 0.11]], 8, Math.PI / 8), INK, { at: [s * 0.95, 0.34, z], rot: [0, 0, -s * (Math.PI / 2)] }));
      trim.push(piece(lathe([[0.19, -0.01], [0, 0.025]], 6), CHROME, { at: [s * 1.06, 0.34, z], rot: [0, 0, -s * (Math.PI / 2)] }));
    }
  }
  trim.push(
    piece(slab(1.7, 0.42, 0.86), INK, { at: [0, 0.54, -1.3] }),
    piece(slab(1.7, 0.42, 0.86), INK, { at: [0, 0.54, 1.3] }),
    piece(slab(1.98, 0.14, 0.16), CHROME, { at: [0, 0.4, -2.1] }),
    piece(slab(1.98, 0.14, 0.16), CHROME, { at: [0, 0.4, 2.1] }),
    piece(slab(0.82, 0.2, 0.04), INK, { at: [0, 0.6, -2.13] }),
  );
  return { shell, trim: assemble(trim) };
}

let headlights: BufferGeometry | null = null;

export function buildCars(world: World, group: Group) {
  const spots: [number, number][] = [
    [-12.5, -7.5],
    [-2.5, -7.5],
    [12.5, -7.5],
    [-7.5, -1.5],
    [7.5, -1.5],
    [-12.5, 4.5],
    [2.5, 4.5],
    [12.5, 4.5],
  ];
  const speakers: Vector3[] = [];
  const dressed = toon("#ffffff", { vertexColors: true });
  const lampMat = new MeshBasicMaterial({ color: "#fff5dc" });
  const lights = (headlights ??= assemble([-0.62, 0.62].map((x) => placed(lathe([[0.11, -0.01], [0.11, 0.01], [0, 0.01]], 8, Math.PI / 8), [x, 0.6, -2.13], [-Math.PI / 2, 0, 0]))));
  spots.forEach(([x, z], i) => {
    const car = new Group();
    car.position.set(x, 0, z);
    car.rotation.y = (hash(i, 1, 5) - 0.5) * 0.12;
    group.add(car);
    const { shell, trim } = carParts(rgb(CAR_COLORS[i % CAR_COLORS.length]));
    car.add(withOutline(new Mesh(shell, dressed)), new Mesh(trim, dressed), new Mesh(lights, lampMat));
    car.updateMatrixWorld(true);
    for (const [size, at] of [
      [[1.9, 0.75, 4.2], [0, 0.65, 0]],
      [[1.7, 0.6, 2.1], [0, 1.3, 0.3]],
    ] as [[number, number, number], [number, number, number]][]) {
      world.add({ shape: box(...size), kind: "static", position: car.localToWorld(new Vector3(...at)), quaternion: car.quaternion.clone(), friction: 0.6 });
    }
    const post = new Vector3(x + 1.7, 0, z - 0.4);
    speakers.push(post);
  });
  speakers.forEach((p) => {
    part(world, group, [0.1, 1.3, 0.1], [p.x, 0.65, p.z], toon("ink"));
    part(world, group, [0.35, 0.3, 0.2], [p.x, 1.35, p.z], toon("dusk"));
    const grille = new Mesh(new CylinderGeometry(0.11, 0.11, 0.02, 10).rotateX(Math.PI / 2), toon("muted"));
    grille.position.set(p.x, 1.35, p.z - 0.11);
    group.add(grille);
  });
}

export function buildSnackBar(world: World, group: Group) {
  const x = -13;
  const z = 10;
  const wall = toon("#e8d4b0");
  const stripe = toon("berry");
  part(world, group, [5, 3, 0.2], [x, 1.5, z + 1.6], wall);
  part(world, group, [0.2, 3, 3.4], [x - 2.5, 1.5, z], wall);
  part(world, group, [0.2, 3, 3.4], [x + 2.5, 1.5, z], wall);
  part(world, group, [5.4, 0.2, 3.8], [x, 3.1, z], stripe);
  part(world, group, [5, 1.0, 0.6], [x, 0.5, z - 1.4], toon("#a87a4e"));
  for (let i = 0; i < 6; i++) {
    const awning = new Mesh(new BoxGeometry(5.4 / 6, 0.05, 1.2), i % 2 ? toon("paper") : stripe);
    awning.position.set(x - 2.7 + (i + 0.5) * (5.4 / 6), 2.8, z - 2.2);
    awning.rotation.x = -0.35;
    group.add(awning);
  }
  const glow = new Mesh(new BoxGeometry(3.2, 0.5, 0.06), new MeshBasicMaterial({ color: "#ffcf3f" }));
  glow.position.set(x, 3.5, z - 1.95);
  group.add(glow);
  const glowFrame = withOutline(new Mesh(faceted(new BoxGeometry(3.4, 0.7, 0.1)), toon("ink")));
  glowFrame.position.set(x, 3.5, z - 1.88);
  group.add(glowFrame);
  return { counter: new Vector3(x, 1.0, z - 1.4) };
}

export function buildBooth(world: World, group: Group) {
  const { x, z, w, d, h } = BOOTH;
  const wall = toon("#c7b8a0");
  const front = z - d / 2;
  const backZ = z + d / 2;
  part(world, group, [w, 1.6, 0.2], [x, 0.8, front], wall);
  part(world, group, [w, 0.6, 0.2], [x, h - 0.3, front], wall);
  part(world, group, [1.4, 1.0, 0.2], [x - 1.8, 2.1, front], wall);
  part(world, group, [1.4, 1.0, 0.2], [x + 1.8, 2.1, front], wall);
  part(world, group, [0.2, h, d], [x - w / 2, h / 2, z], wall);
  part(world, group, [0.2, h, d], [x + w / 2, h / 2, z], wall);
  part(world, group, [1.7, h, 0.2], [x - 1.65, h / 2, backZ], wall);
  part(world, group, [1.7, h, 0.2], [x + 1.65, h / 2, backZ], wall);
  part(world, group, [1.6, 0.7, 0.2], [x, h - 0.35, backZ], wall);
  part(world, group, [w + 0.4, 0.2, d + 0.4], [x, h + 0.1, z], toon("dusk"));
  part(world, group, [0.8, 1.2, 0.8], [PROJECTOR.x, 0.6, PROJECTOR.z + 0.5], toon("ink"));
  const body = withOutline(new Mesh(faceted(new BoxGeometry(0.5, 0.45, 0.8)), toon("muted")));
  body.position.set(PROJECTOR.x, 1.45, PROJECTOR.z + 0.5);
  group.add(body);
  world.add({ shape: box(0.5, 0.45, 0.8), kind: "static", position: body.position.clone() });
  const lens = new Mesh(new CylinderGeometry(0.1, 0.12, 0.25, 10), toon("ink"));
  lens.rotation.x = Math.PI / 2;
  lens.position.set(PROJECTOR.x, 1.5, PROJECTOR.z - 0.02);
  group.add(lens);
  const beam = new Mesh(new CylinderGeometry(0.1, 5.6, 1, 16, 1, true), new MeshBasicMaterial({ color: "#fff5dc", transparent: true, opacity: 0.06, depthWrite: false, side: 2, blending: AdditiveBlending }));
  const toScreen = SCREEN.center.clone().sub(new Vector3(PROJECTOR.x, 1.5, PROJECTOR.z));
  beam.scale.y = toScreen.length();
  beam.position.set(PROJECTOR.x, 1.5, PROJECTOR.z).addScaledVector(toScreen, 0.5);
  beam.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), toScreen.clone().normalize());
  group.add(beam);
  const reels = [0.45, -0.25].map((dz) => {
    const r = withOutline(new Mesh(faceted(new CylinderGeometry(0.32, 0.32, 0.06, 12)), toon("gold-deep")));
    r.rotation.z = Math.PI / 2;
    r.position.set(PROJECTOR.x, 2.05, PROJECTOR.z + 0.5 + dz);
    group.add(r);
    return r;
  });
  return { reels, crankAt: new Vector3(PROJECTOR.x + 0.42, 1.45, PROJECTOR.z + 0.6) };
}

export function buildScreen(world: World, group: Group, face: Material) {
  const { z, w, h, bottom } = SCREEN;
  const frame = toon("#e8edff");
  const back = toon("dusk");
  const panel = new Mesh(new BoxGeometry(w, h, 0.05), face);
  panel.position.set(0, bottom + h / 2, z + 0.16);
  group.add(panel);
  part(world, group, [w + 0.6, h + 0.6, 0.3], [0, bottom + h / 2, z], frame);
  part(world, group, [w + 0.6, 0.2, 1.6], [0, CATWALK.y - 0.1, CATWALK.z], back);
  for (const [a, b] of [[-w / 2 - 0.3, RAIL_GAP.x0], [RAIL_GAP.x1, w / 2 + 0.3]]) part(world, group, [b - a, 1.0, 0.08], [(a + b) / 2, CATWALK.y + 0.5, CATWALK.z - 0.76], toon("gold"));
  for (const s of [-1, 1]) part(world, group, [0.08, 1.0, 1.6], [s * (w / 2 + 0.26), CATWALK.y + 0.5, CATWALK.z], toon("gold"));
  for (const x of [-6, -2, 2, 6]) {
    part(world, group, [0.35, bottom + h, 0.35], [x, (bottom + h) / 2, z - 1.4], back);
    part(world, group, [0.2, 0.2, 1.3], [x, bottom + h * 0.6, z - 0.75], back, false);
  }
  part(world, group, [w, 0.3, 0.3], [0, bottom - 0.4, z + 0.1], back);
  for (let i = 0; i < 3; i++) {
    part(world, group, [0.06, 0.06, 0.5], [w / 2 + 0.45, 0.6 + i * 0.5, z + 0.2], toon("ink"));
  }
  return panel;
}

export function buildVent(group: Group, at: Vector3) {
  const v = new Group();
  v.position.copy(at);
  const lip = withOutline(new Mesh(faceted(new TorusGeometry(0.62, 0.16, 5, 12)), toon("#6a6f88")));
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.05;
  const hole = new Mesh(new CylinderGeometry(0.5, 0.5, 0.02, 12), new MeshBasicMaterial({ color: "#a8f0dd" }));
  hole.position.y = 0.04;
  v.add(lip, hole);
  group.add(v);
  return { group: v, hole: hole.material as MeshBasicMaterial };
}

export function buildGate(world: World, group: Group) {
  const { x, z, w, h } = GATE;
  const INK_RGB = rgb("ink");
  const STEEL = rgb("#3b3a52");
  const FENCE = rgb("#5a5478");
  const GOLD = rgb("gold-deep");
  const BERRY = rgb("berry");
  const dressed = toon("#ffffff", { vertexColors: true });
  for (const s of [-1, 1]) part(world, group, [0.3, h + 0.4, 0.3], [x + s * (w / 2 + 0.15), (h + 0.4) / 2, z], null);
  part(world, group, [w + 0.6, 0.3, 0.3], [x, h + 0.55, z], null);
  const frame: BufferGeometry[] = [piece(chamferBox(w + 0.6, 0.3, 0.3, 0.05), INK_RGB, { at: [x, h + 0.55, z] }), piece(slab(w - 0.2, 0.08, 0.04), GOLD, { at: [x, h + 0.55, z - 0.16] })];
  for (const s of [-1, 1]) {
    const px = x + s * (w / 2 + 0.15);
    frame.push(
      piece(chamferBox(0.3, h + 0.4, 0.3, 0.04), INK_RGB, { at: [px, (h + 0.4) / 2, z] }),
      piece(slab(0.44, 0.24, 0.44), STEEL, { at: [px, 0.12, z] }),
      piece(slab(0.4, 0.1, 0.4), STEEL, { at: [px, h + 0.75, z] }),
      piece(slab(0.26, 0.22, 0.2), STEEL, { at: [px, h + 0.55, z - 0.17] }),
    );
  }
  group.add(withOutline(new Mesh(assemble(frame), dressed)));
  const sideW = LOT.w / 2 - w / 2 - 0.3;
  const half = sideW / 2;
  const fence: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    part(world, group, [sideW, 2.9, 0.12], [x + s * (w / 2 + 0.3 + half), 1.45, z], null);
    for (let k = 0; k <= 8; k++) {
      const fx = x + s * (w / 2 + 0.3 + (k / 8) * sideW);
      fence.push(piece(slab(0.1, 2.8, 0.1), FENCE, { at: [fx, 1.4, z] }), piece(lathe([[0.075, 0], [0, 0.16]], 4, Math.PI / 4), FENCE, { at: [fx, 2.8, z] }));
    }
    for (const y of [0.8, 1.7, 2.6]) fence.push(piece(slab(sideW, 0.06, 0.06), FENCE, { at: [x + s * (w / 2 + 0.3 + half), y, z - 0.08] }));
  }
  group.add(withOutline(new Mesh(assemble(fence), dressed)));
  const lamp = new MeshBasicMaterial({ color: "#7fe283" });
  for (const s of [-1, 1]) {
    const l = new Mesh(new IcosahedronGeometry(0.16, 1), lamp);
    l.position.set(x + s * (w / 2 + 0.15), h + 0.55, z - 0.2);
    group.add(l);
  }
  const grille = new Group();
  grille.position.set(x, 0, z);
  group.add(grille);
  const bars: BufferGeometry[] = [];
  for (let i = 0; i <= 10; i++) {
    const bx = -w / 2 + (i / 10) * w;
    bars.push(piece(rod(0.032, h - 0.22, 6, 0), GOLD, { at: [bx, (h - 0.22) / 2, 0] }), piece(lathe([[0.055, 0], [0, 0.12]], 4, Math.PI / 4), GOLD, { at: [bx, h - 0.24, 0] }));
  }
  for (const y of [0.3, h / 2, h - 0.2]) bars.push(piece(slab(w + 0.04, 0.09, 0.07), GOLD, { at: [0, y, 0] }));
  grille.add(new Mesh(assemble(bars), dressed));
  const wheel = new Group();
  wheel.position.set(x + w / 2 + 0.15, 1.3, z - 0.3);
  const spokes = [0, 1, 2].map((i) => piece(slab(0.5, 0.035, 0.035), BERRY, { rot: [0, 0, (i * Math.PI) / 3] }));
  const knob = piece(rod(0.035, 0.14, 6, 0), INK_RGB, { at: [0.28, 0, -0.07], rot: [Math.PI / 2, 0, 0] });
  const hub = piece(lathe([[0, -0.05], [0.08, -0.04], [0.07, 0.04], [0, 0.05]], 8), STEEL, { rot: [Math.PI / 2, 0, 0] });
  wheel.add(withOutline(new Mesh(assemble([piece(ring(0.28, 0.04, 5, 12), BERRY), ...spokes, hub, knob]), dressed)));
  group.add(wheel);
  world.add({ shape: box(0.6, 0.6, 0.1), kind: "static", position: wheel.position.clone() });
  return { grille, wheel };
}
