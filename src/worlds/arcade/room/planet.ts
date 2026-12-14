import * as THREE from "three";
import { box, convex, sphere, type World } from "../../../engine/physics3d";
import { hash, paint } from "../../../engine/style";
import { berryPlanet, palette } from "../../../palette";
import { assemble, beam, lathe, part, rgb, strut } from "../../../engine/style/shapes";
import { lowPoly } from "./props";
import { FLOOR_R, GAP, PLANET, SPIRE, STAIRS, around, planetCenter, stairs } from "./site";

const UP = new THREE.Vector3(0, 1, 0);
const LIP = 0.16;
const SPIRE_SIDES = 16;
const RAIL = { h: 0.95, w: 0.07, every: 4 };

function surface() {
  const n = 64;
  const profile = Array.from({ length: n + 1 }, (_, i) => {
    const t = Math.PI * ((n - i) / n) ** 1.5;
    return new THREE.Vector2(PLANET.radius * Math.sin(t), PLANET.radius * Math.cos(t));
  });
  const geo = new THREE.LatheGeometry(profile, 72).toNonIndexed();
  geo.computeVertexNormals();
  const tones = [berryPlanet.deep, berryPlanet.base, berryPlanet.light].map((n) => new THREE.Color(palette[n]));
  paint(geo, tones[1], 0.08, (c) => {
    const d = c.clone().normalize();
    const k = hash(d.x * 5, d.y * 5, d.z * 5);
    return tones[k < 0.2 ? 0 : k < 0.75 ? 1 : 2];
  });
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.position.set(...planetCenter());
  return mesh;
}

function spire() {
  const height = PLANET.ground - LIP + SPIRE.sink;
  const top = FLOOR_R - 0.05;
  const geo = lowPoly(new THREE.CylinderGeometry(top, SPIRE.base, height, SPIRE_SIDES, 5, true), 0.5, 7, (v) => v.y > height / 2 - 1e-3);
  geo.translate(0, -LIP - height / 2, 0);
  const group = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(SPIRE.base, SPIRE_SIDES).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#04050c" }));
  floor.position.y = -PLANET.ground + 0.05;
  group.add(
    new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: "#3a3f6e", flatShading: true })),
    new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: "#04050c", side: THREE.BackSide })),
    floor,
  );
  const ring = (r: number, y: number) => Array.from({ length: SPIRE_SIDES }, (_, k) => new THREE.Vector3(Math.cos((k / SPIRE_SIDES) * Math.PI * 2) * r, y, Math.sin((k / SPIRE_SIDES) * Math.PI * 2) * r));
  return { group, hull: convex([...ring(top - 0.1, -LIP), ...ring(SPIRE.base - 0.1, -LIP - height)]) };
}

export function beacon(color: string, height = 16) {
  const g = new THREE.Group();
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.28, height, 10, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  column.position.y = height / 2;
  const light = new THREE.PointLight(color, 6, 7, 1.2);
  light.position.y = -0.6;
  g.add(column, light);
  return g;
}

function flight() {
  const { blocks } = stairs();
  const out = new THREE.Vector3(...around(GAP.angle, 1));
  const turn = new THREE.Quaternion().setFromAxisAngle(UP, -GAP.angle);
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: "#4a5596", flatShading: true }), blocks.length);
  const edge = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: "#2dd4bf" }), blocks.length);
  const m = new THREE.Matrix4();
  const solids = blocks.map((b, i) => {
    const size = new THREE.Vector3(STAIRS.width, b.top - b.bottom, b.r1 - b.r0);
    const at = out.clone().multiplyScalar((b.r0 + b.r1) / 2).setY((b.top + b.bottom) / 2);
    mesh.setMatrixAt(i, m.compose(at, turn, size));
    edge.setMatrixAt(i, m.compose(out.clone().multiplyScalar(b.r1 - 0.02).setY(b.top - 0.012), turn, new THREE.Vector3(STAIRS.width, 0.024, 0.04)));
    return { size, at };
  });
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(turn).multiplyScalar(STAIRS.width / 2 - 0.08);
  const bulbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ color: palette.gold }), blocks.length * 2);
  blocks.forEach((b, i) => {
    const at = out.clone().multiplyScalar(b.r1 - 0.06).setY(b.top + 0.07);
    bulbs.setMatrixAt(i * 2, m.makeTranslation(at.clone().add(side)));
    bulbs.setMatrixAt(i * 2 + 1, m.makeTranslation(at.clone().sub(side)));
  });
  const foot = blocks[blocks.length - 1];
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 6), new THREE.MeshLambertMaterial({ color: "#4a5596", flatShading: true }));
  const base = out.clone().multiplyScalar(foot.r1 + 0.5).add(side.clone().setLength(STAIRS.width / 2 + 0.4)).setY(foot.bottom + 0.4);
  post.position.copy(base).setY(base.y + 1.6);
  const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), new THREE.MeshBasicMaterial({ color: palette.gold }));
  lamp.position.copy(base).setY(base.y + 3.35);
  const mark = beacon(palette.gold);
  mark.position.copy(base).setY(base.y + 3.35);
  const across = new THREE.Vector3(1, 0, 0).applyQuaternion(turn).multiplyScalar(STAIRS.width / 2 + RAIL.w / 2);
  const mid = (b: (typeof blocks)[number]) => out.clone().multiplyScalar((b.r0 + b.r1) / 2);
  const rails: THREE.BufferGeometry[] = [];
  const fence: { size: THREE.Vector3; at: THREE.Vector3 }[] = [];
  for (const sign of [1, -1]) {
    const off = across.clone().multiplyScalar(sign);
    const hand = (b: (typeof blocks)[number]) => mid(b).add(off).setY(b.top + RAIL.h);
    const from = hand(blocks[0]);
    const to = hand(foot);
    rails.push(part(beam(from, to, RAIL.w, RAIL.w), rgb("#141a3d")), part(beam(from.clone().setY(from.y + 0.04), to.clone().setY(to.y + 0.04), RAIL.w * 0.7, 0.02), rgb("gold")));
    blocks.forEach((b, i) => {
      if (i % RAIL.every === 0 || i === blocks.length - 1) rails.push(part(strut(mid(b).add(off).setY(b.top), hand(b), RAIL.w / 2), rgb("#141a3d")));
      fence.push({ size: new THREE.Vector3(RAIL.w, RAIL.h, b.r1 - b.r0), at: mid(b).add(off).setY(b.top + RAIL.h / 2) });
    });
  }
  const railing = new THREE.Mesh(assemble(rails), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  const group = new THREE.Group();
  group.add(mesh, edge, bulbs, post, lamp, mark, railing);
  return { group, solids: [...solids, ...fence], turn };
}

const STONES = [
  [0.4, 9, 0.9],
  [1.1, 12, 0.6],
  [2.6, 10.5, 1.1],
  [3.3, 15, 0.7],
  [4.4, 8.5, 0.8],
  [5.2, 18, 1.4],
  [5.9, 11, 0.5],
  [1.8, 22, 1.2],
  [3.9, 26, 1.6],
];

function stones() {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: palette[berryPlanet.deep], flatShading: true });
  const shard = new THREE.MeshLambertMaterial({ color: palette[berryPlanet.shard], flatShading: true });
  const solids = STONES.filter(([a]) => Math.abs(Math.atan2(Math.sin(a - GAP.angle), Math.cos(a - GAP.angle))) > 0.5).flatMap(([a, r, size], i) => {
    const ground = new THREE.Vector3(...around(a, r)).sub(new THREE.Vector3(...planetCenter())).setLength(PLANET.radius).add(new THREE.Vector3(...planetCenter()));
    const out = ground.clone().sub(new THREE.Vector3(...planetCenter())).normalize();
    if (i % 2) {
      const tall = size * 2.6;
      const mesh = new THREE.Mesh(lowPoly(new THREE.CylinderGeometry(0, size * 0.5, tall, 5), size * 0.08, 41 + i), shard);
      mesh.quaternion.setFromUnitVectors(UP, out).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0.4).normalize(), 0.35));
      mesh.position.copy(ground).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(mesh.quaternion), tall * 0.4);
      group.add(mesh);
      const along = new THREE.Vector3(0, 1, 0).applyQuaternion(mesh.quaternion);
      return [0.05, 0.35, 0.62].map((t, k) => ({ at: ground.clone().addScaledVector(along, tall * t), r: size * (0.5 - k * 0.14) }));
    }
    const mesh = new THREE.Mesh(lowPoly(new THREE.IcosahedronGeometry(size, 0), size * 0.3, 21 + i), mat);
    mesh.position.copy(ground).addScaledVector(UP, size * 0.35);
    group.add(mesh);
    return [{ at: mesh.position.clone(), r: size * 0.8 }];
  });
  return { group, solids };
}

const BELT = { half: 5 * (Math.PI / 180), lift: 0.08, lamps: 24, chase: 3, rate: 6 };
const LAMP_R = 1.4;

function belt() {
  const R = PLANET.radius + BELT.lift;
  const steps = 4;
  const profile = Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const t = Math.PI / 2 + BELT.half - (2 * BELT.half * i) / steps;
    return [R * Math.sin(t), R * Math.cos(t)];
  });
  const band = new THREE.Mesh(part(lathe(profile, 72), rgb(berryPlanet.belt), { jitter: 0.05, seed: 9 }), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  band.position.set(...planetCenter());
  const dome = lathe([[0, 0], [LAMP_R, 0], [LAMP_R, 0.02], [LAMP_R * 0.7, 0.04], [0, 0.05]], 10);
  const lamps = new THREE.InstancedMesh(dome, new THREE.MeshBasicMaterial(), BELT.lamps);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < BELT.lamps; i++) {
    const a = (i / BELT.lamps) * Math.PI * 2;
    const n = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    lamps.setMatrixAt(i, m.compose(n.clone().multiplyScalar(R), q.setFromUnitVectors(UP, n), one));
  }
  lamps.position.set(...planetCenter());
  const lit = new THREE.Color(palette[berryPlanet.lit]);
  const dark = new THREE.Color(palette[berryPlanet.bulb]);
  let phase = -1;
  const light = (k: number) => {
    if (k === phase) return;
    phase = k;
    for (let i = 0; i < BELT.lamps; i++) lamps.setColorAt(i, i % BELT.chase === k ? lit : dark);
    lamps.instanceColor!.needsUpdate = true;
  };
  light(0);
  const group = new THREE.Group();
  group.add(band, lamps);
  return { group, update: (t: number, calm: boolean) => light(calm ? 0 : Math.floor(t * BELT.rate) % BELT.chase) };
}

const MOONLET = { r: PLANET.radius * 0.22, orbit: PLANET.radius * 1.6, rise: PLANET.radius * 0.45, speed: 0.05 };

function moonlet() {
  const mesh = new THREE.Mesh(lowPoly(new THREE.IcosahedronGeometry(MOONLET.r, 0), MOONLET.r * 0.3, 31), new THREE.MeshLambertMaterial({ color: palette[berryPlanet.moonlet], flatShading: true }));
  const c = new THREE.Vector3(...planetCenter());
  return {
    mesh,
    update(t: number) {
      const o = 1.2 + t * MOONLET.speed;
      mesh.position.set(c.x + Math.cos(o) * MOONLET.orbit, c.y + Math.sin(o) * MOONLET.rise, c.z + Math.sin(o) * MOONLET.orbit);
      mesh.rotation.set(o * 1.7, o * 2.1, 0);
    },
  };
}

export function buildPlanet(physics: World) {
  const group = new THREE.Group();
  const s = spire();
  const f = flight();
  const r = stones();
  const b = belt();
  const moon = moonlet();
  moon.update(0);
  group.add(surface(), s.group, f.group, r.group, b.group, moon.mesh);
  physics.add({ shape: sphere(PLANET.radius), kind: "static", position: new THREE.Vector3(...planetCenter()), friction: 0.9 });
  physics.add({ shape: s.hull.shape, kind: "static", position: s.hull.center, friction: 0.7 });
  for (const b of f.solids) physics.add({ shape: box(b.size.x, b.size.y, b.size.z), kind: "static", position: b.at, quaternion: f.turn, friction: 0.8 });
  for (const b of r.solids) physics.add({ shape: sphere(b.r), kind: "static", position: b.at, friction: 0.8 });
  return {
    group,
    update(t: number, calm: boolean) {
      b.update(t, calm);
      if (!calm) moon.update(t);
    },
  };
}
