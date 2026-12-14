import {
  BufferGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Path,
  Points,
  PointsMaterial,
  BufferAttribute,
  Quaternion,
  RingGeometry,
  Shape,
  Vector3,
} from "three";
import { box, TriMesh, type World } from "../../engine/physics3d";
import { color, faceted, hash, paint, rock, stars, toon } from "../../engine/style";
import { assemble, chamferBox, lathe, part, ring, rgb, strut, type RGB } from "../../engine/style/shapes";
import { DOOR, GROUND, ROOM, WELL, WINDOWS, segmentAngle } from "./layout";

const Y = new Vector3(0, 1, 0);
const C = (name: string): RGB => rgb(name);
const painted = (double = false) => {
  const m = toon("#ffffff", { vertexColors: true });
  if (double) m.side = DoubleSide;
  return m;
};
const turned = (g: BufferGeometry, angle: number, radius: number, y: number) =>
  g.applyMatrix4(new Matrix4().compose(new Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius), new Quaternion().setFromAxisAngle(Y, angle), new Vector3(1, 1, 1)));

function staticBox(world: World, size: [number, number, number], at: Vector3, yaw = 0) {
  world.add({ shape: box(...size), kind: "static", position: at, quaternion: new Quaternion().setFromAxisAngle(Y, yaw), friction: 0.9 });
}

function floor(world: World) {
  const outline = new Shape().absarc(0, 0, ROOM.radius + ROOM.thick / 2, 0, Math.PI * 2, false);
  outline.holes.push(new Path().absarc(WELL.at.x, -WELL.at.z, WELL.inner, 0, Math.PI * 2, true));
  const slab = new ExtrudeGeometry(outline, { depth: ROOM.floor, bevelEnabled: false, curveSegments: 40 });
  slab.rotateX(-Math.PI / 2).translate(0, -ROOM.floor, 0);
  world.addMesh(TriMesh.fromGeometry(slab, new Matrix4(), { cell: 1, friction: 0.9, restitution: 0.02 }));
  const parts: BufferGeometry[] = [part(slab, C("turquoise-deep"), { jitter: 0.02, seed: 1 })];
  parts.push(part(lathe([[ROOM.radius - 0.5, 0.004], [ROOM.radius - 0.05, 0.004], [ROOM.radius - 0.05, 0.012], [ROOM.radius - 0.5, 0.012]], 48), C("lagoon-deep"), { seed: 2 }));
  parts.push(part(ring(1.8, 0.035, 3, 48), C("gold"), { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.3], at: [0, 0.006, 0], seed: 3 }));
  parts.push(part(ring(2.15, 0.02, 3, 56), C("gold-lo"), { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.3], at: [0, 0.006, 0], seed: 4 }));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const from = new Vector3(Math.sin(a) * 2.35, 0.006, Math.cos(a) * 2.35);
    const to = new Vector3(Math.sin(a) * (ROOM.radius - 0.6), 0.006, Math.cos(a) * (ROOM.radius - 0.6));
    const mid = new Vector3();
    let near = Infinity;
    for (let k = 0; k <= 10; k++) near = Math.min(near, mid.lerpVectors(from, to, k / 10).distanceTo(WELL.at));
    if (near < WELL.rim + 0.25) continue;
    const len = from.distanceTo(to);
    parts.push(part(chamferBox(0.05, 0.012, len, 0.004), C(i % 2 ? "gold-lo" : "gold"), { at: from.clone().add(to).multiplyScalar(0.5), rot: [0, a, 0], seed: 10 + i }));
  }
  const starShape = new Shape();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 ? 0.34 : i % 4 ? 0.9 : 1.45;
    if (i) starShape.lineTo(Math.sin(a) * r, Math.cos(a) * r);
    else starShape.moveTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  const compass = new ExtrudeGeometry(starShape, { depth: 0.014, bevelEnabled: false });
  compass.rotateX(-Math.PI / 2);
  parts.push(part(compass, C("gold"), { at: [0, 0.002, 0], jitter: 0.06, seed: 30 }));
  parts.push(part(lathe([[0, 0.018], [0.22, 0.018], [0.24, 0.026], [0, 0.026]], 12), C("cream"), { seed: 31 }));
  return new Mesh(assemble(parts), painted());
}

function walls(world: World) {
  const { radius, thick, wall, segments, sill, head } = ROOM;
  const mid = radius + thick / 2;
  const width = 2 * mid * Math.tan(Math.PI / segments) + 0.02;
  const parts: BufferGeometry[] = [];
  const glass: BufferGeometry[] = [];
  const paper = C("paper-dim");
  for (let i = 0; i < segments; i++) {
    const a = segmentAngle(i);
    const door = i === 0;
    const window = WINDOWS.includes(i);
    const piece = (y0: number, y1: number, tint: RGB, seed: number) => parts.push(turned(part(chamferBox(width, y1 - y0, thick, 0.03), tint, { jitter: 0.04, seed }), a, mid, (y0 + y1) / 2));
    if (door) piece(DOOR.height, wall, paper, i);
    else if (window) {
      piece(0, sill, paper, i);
      piece(head, wall, paper, i + 40);
      glass.push(turned(part(chamferBox(width - 0.1, head - sill, 0.03, 0.01), C("seafoam")), a, mid, (sill + head) / 2));
      parts.push(turned(part(chamferBox(width - 0.04, 0.08, thick + 0.12, 0.02), C("gold-lo"), { seed: i + 80 }), a, mid, sill + 0.04));
      parts.push(turned(part(chamferBox(0.22, 0.26, thick + 0.1, 0.03), C("gold"), { seed: i + 90 }), a, mid, head + 0.1));
    } else piece(0, wall, paper, i);
    if (!door) staticBox(world, [width, wall, thick], new Vector3(Math.sin(a) * mid, wall / 2, Math.cos(a) * mid), a);
    if (!door) parts.push(turned(part(chamferBox(width + 0.01, 0.7, thick + 0.06, 0.03), C("turquoise"), { seed: i + 120 }), a, mid, 0.35));
  }
  for (let i = 0; i < segments; i++) {
    const a = segmentAngle(i + 0.5);
    parts.push(turned(part(chamferBox(0.34, wall - 0.75, 0.16, 0.04), C("moonlit"), { seed: i + 160 }), a, radius - 0.02, 0.75 + (wall - 0.75) / 2));
    parts.push(turned(part(chamferBox(0.46, 0.2, 0.24, 0.05), C("gold-lo"), { seed: i + 200 }), a, radius - 0.04, wall - 0.25));
  }
  parts.push(part(lathe([[radius - 0.25, wall - 0.12], [radius + thick + 0.1, wall - 0.12], [radius + thick + 0.1, wall + 0.12], [radius - 0.4, wall + 0.12]], 48), C("gold"), { seed: 240 }));
  const meshes = [new Mesh(assemble(parts), painted())];
  const pane = painted();
  pane.transparent = true;
  pane.opacity = 0.14;
  pane.depthWrite = false;
  meshes.push(new Mesh(assemble(glass), pane));
  return meshes;
}

function door(world: World) {
  const { width, height, out, porch } = DOOR;
  const z0 = ROOM.radius;
  const depth = out - z0;
  const parts: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    parts.push(part(chamferBox(0.5, height + 0.4, depth, 0.04), C("paper-dim"), { at: [s * (width / 2 + 0.25), (height + 0.4) / 2, z0 + depth / 2], seed: 1 + s }));
    parts.push(part(chamferBox(0.16, height, 0.2, 0.03), C("gold"), { at: [s * (width / 2 + 0.04), height / 2, z0 + 0.08], seed: 5 + s }));
    staticBox(world, [0.5, height + 0.4, depth + 1.6], new Vector3(s * (width / 2 + 0.25), (height + 0.4) / 2, z0 + depth / 2 + 0.8));
  }
  parts.push(part(chamferBox(width + 1, 0.4, depth, 0.04), C("paper-dim"), { at: [0, height + 0.2, z0 + depth / 2], seed: 9 }));
  parts.push(part(chamferBox(width + 0.3, 0.18, 0.24, 0.04), C("gold"), { at: [0, height + 0.02, z0 + 0.08], seed: 10 }));
  parts.push(part(chamferBox(width + 0.6, 0.24, porch - z0 + 0.4, 0.04), C("turquoise"), { at: [0, -0.12, (z0 + porch) / 2 + 0.2], seed: 11 }));
  for (let k = 0; k < 4; k++) parts.push(part(chamferBox(width + 0.4 - k * 0.1, 0.03, 0.5, 0.01), C(k % 2 ? "gold-lo" : "gold"), { at: [0, 0.004, z0 + 0.6 + k * 0.6], seed: 12 + k }));
  staticBox(world, [width + 0.6, 0.4, porch - z0 + 0.4], new Vector3(0, -0.2, (z0 + porch) / 2 + 0.2));
  staticBox(world, [width + 1, 1, 0.4], new Vector3(0, 0.5, porch + 0.2));
  return new Mesh(assemble(parts), painted());
}

function dome() {
  const { radius, thick, wall, apex, oculus } = ROOM;
  const outer = radius + thick;
  const h = apex - wall;
  const profile: [number, number][] = [];
  for (let k = 0; k <= 8; k++) {
    const t = k / 8;
    const r = oculus + (outer - oculus) * Math.cos((t * Math.PI) / 2);
    profile.push([r, wall + 0.1 + h * Math.sin((t * Math.PI) / 2) * 0.98]);
  }
  profile.reverse();
  const shell = part(lathe(profile, 32), C("lagoon-deep"), { jitter: 0.05, seed: 1 });
  const parts: BufferGeometry[] = [shell];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const pts = profile.map(([r, y]) => new Vector3(Math.sin(a) * (r - 0.12), y - 0.08, Math.cos(a) * (r - 0.12)));
    for (let k = 0; k < pts.length - 1; k++) parts.push(part(strut(pts[k], pts[k + 1], 0.07, 4), C(i % 2 ? "gold-lo" : "gold"), { seed: 10 + i * 9 + k }));
  }
  parts.push(part(ring(oculus + 0.05, 0.12, 4, 24), C("gold-hi"), { rot: [Math.PI / 2, 0, 0], at: [0, apex - 0.02, 0], seed: 200 }));
  const top: BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    const r = (radius + oculus) * 0.62;
    const y = wall + h * 0.7;
    top.push(part(starPrism(0.16), C(i % 2 ? "cream" : "gold-hi"), { at: [Math.sin(a) * r, y, Math.cos(a) * r], rot: [0, a, 0], seed: 300 + i }));
  }
  const inside = new Mesh(assemble([...parts, ...top]), painted(true));
  return inside;
}

function starPrism(r: number) {
  const s = new Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const k = i % 2 ? r * 0.42 : r;
    if (i) s.lineTo(Math.sin(a) * k, Math.cos(a) * k);
    else s.moveTo(Math.sin(a) * k, Math.cos(a) * k);
  }
  return new ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015);
}

function well(world: World) {
  const { at, inner, rim, curb, depth } = WELL;
  const lip: [number, number][] = [
    [inner, -depth],
    [inner, curb - 0.04],
    [inner + 0.06, curb],
    [rim - 0.08, curb],
    [rim, curb - 0.08],
    [rim, 0.08],
    [rim + 0.06, 0],
  ];
  const head = lathe(lip, 28);
  const m = new Matrix4().makeTranslation(at.x, at.y, at.z);
  world.addMesh(TriMesh.fromGeometry(head.clone(), m, { cell: 0.5, friction: 0.9, restitution: 0.02 }));
  head.dispose();
  const parts = [
    part(lathe(lip.slice(1), 28), C("moonlit"), { jitter: 0.05, seed: 1 }).applyMatrix4(m),
    part(lathe(lip.slice(0, 2).map(([r, y]) => [r - 0.004, y] as [number, number]), 28), C("night"), { jitter: 0.08, seed: 5 }).applyMatrix4(m),
    part(ring(rim - 0.04, 0.045, 4, 28), C("gold"), { rot: [Math.PI / 2, 0, 0], at: [at.x, at.y + curb + 0.005, at.z], seed: 2 }),
    part(ring(rim + 0.02, 0.05, 4, 28), C("turquoise"), { rot: [Math.PI / 2, 0, 0], at: [at.x, at.y + 0.16, at.z], seed: 3 }),
  ];
  const shaft = new Mesh(assemble(parts), painted(true));
  const down = new Group();
  const glow = new Mesh(new RingGeometry(0, inner, 28), new MeshBasicMaterial({ color: color("night") }));
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(at.x, -depth + 0.02, at.z);
  const specks = 120;
  const pos = new Float32Array(specks * 3);
  const tint = new Float32Array(specks * 3);
  const names = ["gold", "lagoon", "starlight", "seafoam", "berry", "gold-hi"];
  for (let i = 0; i < specks; i++) {
    const a = hash(i, 1, 3) * Math.PI * 2;
    const r = Math.sqrt(hash(i, 2, 5)) * (inner - 0.08);
    pos.set([at.x + Math.cos(a) * r, -depth + 0.06 + hash(i, 4, 1) * 0.4, at.z + Math.sin(a) * r], i * 3);
    tint.set(C(names[i % names.length]), i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("color", new BufferAttribute(tint, 3));
  down.add(glow, new Points(g, new PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true })));
  const lid = new Mesh(new RingGeometry(0, inner + 0.02, 28), Object.assign(painted(), { transparent: true, opacity: 0.22, depthWrite: false }));
  paint(lid.geometry, "seafoam", 0);
  lid.rotation.x = -Math.PI / 2;
  lid.position.set(at.x, curb - 0.06, at.z);
  return { shaft, down, lid };
}

function outside() {
  const group = new Group();
  const ground = rock(GROUND.radius, 5.1, 3, 0.004, 1);
  paint(ground, "lagoon", 0.05, (c) => {
    const band = Math.floor((c.y / GROUND.radius + 1) * 40 + 3 * Math.sin(c.x * 0.05 + c.z * 0.03));
    return band % 3 === 0 ? color("lagoon-deep") : band % 3 === 2 ? color("seafoam") : null;
  });
  const planet = new Mesh(ground, painted());
  planet.position.set(0, GROUND.top - GROUND.radius, 0);
  group.add(planet);
  const base = new Mesh(
    assemble([part(lathe([[ROOM.radius + 0.9, GROUND.top - 1], [ROOM.radius + 0.9, -0.6], [ROOM.radius + 0.45, -0.25], [ROOM.radius + 0.45, 0]], 32), C("paper-dim"), { jitter: 0.06, seed: 9 })]),
    painted(),
  );
  group.add(base);
  const bands: [number, number, string][] = [
    [1.42, 1.62, "seafoam"],
    [1.66, 1.71, "gold"],
    [1.75, 2.02, "seafoam"],
  ];
  const rings = new Group();
  for (const [a, b, tint] of bands) {
    const m = toon(tint);
    m.side = DoubleSide;
    rings.add(new Mesh(faceted(new RingGeometry(a * GROUND.radius, b * GROUND.radius, 72, 1)), m));
  }
  rings.position.copy(planet.position);
  rings.rotation.set(0.32, 0.55, 0.12);
  group.add(rings);
  group.add(stars(900, 900, 4));
  return group;
}

export function buildHall(world: World) {
  const group = new Group();
  group.add(floor(world), ...walls(world), door(world), dome(), outside());
  const w = well(world);
  const leaf = new Mesh(
    assemble([
      part(chamferBox(DOOR.width - 0.04, DOOR.height - 0.04, 0.08, 0.02), C("turquoise"), { seed: 1 }),
      part(chamferBox(DOOR.width - 0.3, 0.06, 0.1, 0.02), C("gold-lo"), { at: [0, 0.4, 0], seed: 2 }),
      part(chamferBox(DOOR.width - 0.3, 0.06, 0.1, 0.02), C("gold-lo"), { at: [0, -0.6, 0], seed: 3 }),
      part(ring(0.07, 0.016, 4, 12), C("gold"), { at: [0.6, -0.1, 0.07], seed: 4 }),
    ]),
    painted(),
  );
  leaf.position.set(0, DOOR.height / 2, ROOM.radius + 0.8);
  group.add(w.shaft, w.down, w.lid, leaf);
  return { group, lid: w.lid, leaf };
}

