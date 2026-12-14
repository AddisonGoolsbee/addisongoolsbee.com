import { BoxGeometry, Color, CylinderGeometry, Group, IcosahedronGeometry, Matrix4, Mesh, Quaternion, TorusGeometry, Vector3 } from "three";
import { TriMesh, box, sphere, type World } from "../../engine/physics3d";
import { faceted, hash, paint, rock, toon, withOutline } from "../../engine/style";
import { assemble, box as slab, chamferBox, lathe, part, rgb, rod } from "../../engine/style/shapes";

export const ROCK = 7.5;
export const BED = 10.5;
export const FLOOR = BED + 0.35;
export const DECK = FLOOR + 0.2;
export const PLATFORM = 6.4;
export const STATIONS = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
const HILL_LAT = (15 * Math.PI) / 180;
const PLATFORM_LAT = (10 * Math.PI) / 180;

export const dirAt = (lon: number, lat: number, out = new Vector3()) => out.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
export const tangentAt = (lon: number, out = new Vector3()) => out.set(-Math.sin(lon), 0, Math.cos(lon));
export const SPAWN_UP = dirAt(0, PLATFORM_LAT);
export const SPAWN = SPAWN_UP.clone().multiplyScalar(DECK + 0.02).add(new Vector3(0, 0, 1.6));

export function frame(up: Vector3, forward: Vector3, out = new Quaternion()) {
  const z = forward.clone().projectOnPlane(up).normalize();
  const x = new Vector3().crossVectors(up, z).normalize();
  return out.setFromRotationMatrix(new Matrix4().makeBasis(x, up, z));
}

function surface(dir: Vector3) {
  let r = ROCK + (hash(Math.round(dir.x * 9), Math.round(dir.y * 9), Math.round(dir.z * 9)) - 0.5) * 0.5;
  for (const lon of STATIONS) {
    const a = dir.angleTo(dirAt(lon, HILL_LAT));
    r += 3.2 * Math.exp(-((a / 0.33) ** 2));
  }
  return r;
}

export function buildAsteroid(world: World) {
  const g = new IcosahedronGeometry(1, 3);
  const pos = g.getAttribute("position");
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    v.multiplyScalar(surface(v));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const dust = new Color("#a493c4");
  const high = new Color("#cbbfe6");
  const crater = new Color("#77699e");
  const geometry = paint(faceted(g), "#a493c4", 0.08, (c) => {
    const r = c.length();
    return r > 9 ? high : r < ROCK - 0.12 ? crater : dust;
  });
  const mesh = withOutline(new Mesh(geometry, toon("#ffffff", { vertexColors: true })));
  world.addMesh(TriMesh.fromGeometry(geometry, new Matrix4()));
  return mesh;
}

export function buildScatter(world: World) {
  const group = new Group();
  const stone = toon("#8a7ab0");
  const glow = [toon("#7fe283", { emissive: "#2a7a3a" }), toon("#ff9ad0", { emissive: "#7a2a5a" }), toon("#a8f0dd", { emissive: "#2a6a6a" })];
  const dir = new Vector3();
  for (let i = 0; i < 46; i++) {
    const lon = hash(i, 3, 9) * Math.PI * 2;
    const lat = Math.asin(hash(i, 4, 9) * 2 - 1);
    dirAt(lon, lat, dir);
    if (Math.abs(lat) < 0.2) continue;
    const ground = surface(dir) - 0.08;
    const up = dir.clone();
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), up).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), hash(i, 5, 9) * 6));
    if (i % 3 === 0) {
      const k = glow[i % glow.length];
      const cluster = new Group();
      for (let j = 0; j < 4; j++) {
        const h = 0.3 + hash(i, j, 11) * 0.5;
        const c = withOutline(new Mesh(faceted(new CylinderGeometry(0, 0.08, h, 5)), k));
        c.position.set((hash(i, j, 12) - 0.5) * 0.3, h / 2, (hash(i, j, 13) - 0.5) * 0.3);
        c.rotation.set((hash(i, j, 14) - 0.5) * 0.8, 0, (hash(i, j, 15) - 0.5) * 0.8);
        cluster.add(c);
      }
      cluster.position.copy(up).multiplyScalar(ground);
      cluster.quaternion.copy(q);
      group.add(cluster);
      world.add({ shape: box(0.4, 0.6, 0.4), kind: "static", position: up.clone().multiplyScalar(ground + 0.3), quaternion: q });
    } else {
      const r = 0.25 + hash(i, 6, 9) * 0.45;
      const b = withOutline(new Mesh(rock(r, i, 1, 0.3, 0.75), stone));
      b.position.copy(up).multiplyScalar(ground + r * 0.4);
      b.quaternion.copy(q);
      group.add(b);
      world.add({ shape: sphere(r * 0.85), kind: "static", position: b.position.clone() });
    }
  }
  return group;
}

const solidAt = (world: World, size: [number, number, number], at: Vector3, q: Quaternion) => world.add({ shape: box(...size), kind: "static", position: at.clone(), quaternion: q.clone(), friction: 0.9 });

export function buildTrack(world: World) {
  const group = new Group();
  const N = 40;
  const bedMat = toon("#3a3550");
  const sleeper = toon("#8a6a4a");
  for (let i = 0; i < N; i++) {
    const lon = (i / N) * Math.PI * 2;
    const up = dirAt(lon, 0);
    const q = frame(up, tangentAt(lon));
    const len = (2 * Math.PI * BED) / N + 0.06;
    const at = up.clone().multiplyScalar(BED - 0.15);
    const seg = new Mesh(faceted(new BoxGeometry(1.5, 0.3, len)), bedMat);
    seg.position.copy(at);
    seg.quaternion.copy(q);
    group.add(seg);
    solidAt(world, [1.5, 0.3, len], at, q);
    for (const k of [0, 0.5]) {
      const sl = dirAt(lon + (k * 2 * Math.PI) / N, 0);
      const s = new Mesh(faceted(new BoxGeometry(1.7, 0.08, 0.22)), sleeper);
      s.position.copy(sl).multiplyScalar(BED + 0.04);
      s.quaternion.copy(frame(sl, tangentAt(lon + (k * 2 * Math.PI) / N)));
      group.add(s);
    }
    if (i % 4 === 2) {
      const down = surface(up);
      const h = BED - 0.3 - down + 0.4;
      const pylon = withOutline(new Mesh(faceted(new CylinderGeometry(0.18, 0.3, h, 6)), toon("#5a5478")));
      pylon.position.copy(up).multiplyScalar(down - 0.4 + h / 2);
      pylon.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), up);
      group.add(pylon);
      solidAt(world, [0.4, h, 0.4], pylon.position, pylon.quaternion);
    }
  }
  const rail = toon("#c9cbe0");
  for (const y of [-0.5, 0.5]) {
    const r = new Mesh(new TorusGeometry(Math.sqrt(BED * BED - y * y) + 0.1, 0.05, 4, 160), rail);
    r.rotation.x = Math.PI / 2;
    r.position.y = y;
    group.add(r);
  }
  return group;
}

export interface Station {
  index: number;
  lon: number;
  up: Vector3;
  center: Vector3;
  q: Quaternion;
  local(x: number, y: number, z: number, out?: Vector3): Vector3;
}

export function buildStations(world: World, scene: Group) {
  const DECK_RGB = rgb("#c7b8a0");
  const TRIM = rgb("berry");
  const INK = rgb("ink");
  const dressed = toon("#ffffff", { vertexColors: true });
  return STATIONS.map((lon, index) => {
    const up = dirAt(lon, PLATFORM_LAT);
    const q = frame(up, tangentAt(lon));
    const center = up.clone().multiplyScalar(DECK - 0.15);
    const station: Station = { index, lon, up, center, q, local: (x, y, z, out = new Vector3()) => out.set(x, y, z).applyQuaternion(q).add(center) };
    const solid = (size: [number, number, number], x: number, y: number, z: number, tilt = 0) => {
      const quat = q.clone();
      if (tilt) quat.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), tilt));
      solidAt(world, size, station.local(x, y, z), quat);
    };
    solid([2.3, 0.3, PLATFORM], 0, 0, 0);
    solid([1.4, 0.3, 2.2], -1.7, -0.22, 0);
    for (const z of [-3, 3]) solid([0.14, 2.4, 0.14], -0.8, 1.35, z);
    solid([1.9, 0.12, PLATFORM - 0.4], -0.4, 2.6, 0, 0.12);
    const hull = [
      part(chamferBox(2.3, 0.3, PLATFORM, 0.05), DECK_RGB),
      part(chamferBox(1.4, 0.3, 2.2, 0.05), DECK_RGB, { at: [-1.7, -0.22, 0] }),
      part(chamferBox(1.9, 0.12, PLATFORM - 0.4, 0.03), rgb("dusk"), { at: [-0.4, 2.6, 0], rot: [0, 0, 0.12] }),
    ];
    const trim = [
      part(slab(0.12, 0.04, PLATFORM), rgb("gold"), { at: [1.08, 0.17, 0] }),
      part(slab(0.04, 0.22, PLATFORM), INK, { at: [1.165, 0.02, 0] }),
      part(chamferBox(0.06, 0.24, PLATFORM - 0.36, 0.02), TRIM, { at: [0.57, 2.66, 0] }),
      part(chamferBox(0.08, 0.5, 1.2, 0.02), rgb("moonlit"), { at: [-0.8, 2.1, 0] }),
      part(slab(0.1, 0.04, 1.28), INK, { at: [-0.8, 2.37, 0] }),
      part(slab(0.1, 0.04, 1.28), INK, { at: [-0.8, 1.83, 0] }),
    ];
    for (let k = -3; k <= 3; k++) trim.push(part(slab(2.2, 0.006, 0.03), INK, { at: [0, 0.152, k * 0.8] }));
    for (const z of [-0.62, 0.62]) trim.push(part(slab(0.1, 0.58, 0.04), INK, { at: [-0.8, 2.1, z] }), part(rod(0.015, 0.16, 4, 0), INK, { at: [-0.8, 2.45, z * 0.75] }));
    for (const z of [-3, 3]) {
      hull.push(part(rod(0.075, 2.4, 8, 0.02), TRIM, { at: [-0.8, 1.35, z] }));
      trim.push(
        part(lathe([[0, 0], [0.14, 0], [0.14, 0.07], [0.09, 0.13], [0, 0.13]], 8, Math.PI / 8), INK, { at: [-0.8, 0.15, z] }),
        part(lathe([[0, 0], [0.09, 0], [0.14, 0.06], [0.14, 0.11], [0, 0.11]], 8, Math.PI / 8), INK, { at: [-0.8, 2.4, z] }),
      );
    }
    for (let k = 0; k <= index; k++) trim.push(part(rod(0.07, 0.1, 10, 0), INK, { at: [-0.8, 2.1, (k - index / 2) * 0.24], rot: [0, 0, Math.PI / 2] }));
    for (const m of [withOutline(new Mesh(assemble(hull), dressed)), new Mesh(assemble(trim), dressed)]) {
      m.position.copy(center);
      m.quaternion.copy(q);
      scene.add(m);
    }
    return station;
  });
}
