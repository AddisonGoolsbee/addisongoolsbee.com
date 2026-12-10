import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type Material,
} from "three";
import type { Forest, Log } from "./forest";
import { lathe, Mesher, mix, shade, type Ring, type V3 } from "./mesher";
import { leaf } from "./mushroom";
import { fbm, mulberry, range, type Rng } from "./rng";

export const heightAt = (seed: number) => (x: number, z: number) => (fbm(x * 0.07, z * 0.07, seed + 101) - 0.5) * 0.36;

const SOIL = new Color("#2a1d14");
const LITTER = [new Color("#5e3b21"), new Color("#6f4a2a"), new Color("#4e3320")];
const MOSS = [new Color("#3d6e2c"), new Color("#558a34"), new Color("#2e5624")];
const LEAF_TONES = ["#b4602a", "#c98a2f", "#8c4a26", "#a33f24", "#d2a446", "#6e4a2a", "#9a6b2c"].map((h) => new Color(h));

export interface Floor {
  group: Group;
  trunkMaterial: MeshLambertMaterial;
  trunks: InstancedMesh;
  dispose(): void;
}

function ground(seed: number, height: (x: number, z: number) => number) {
  const plane = new PlaneGeometry(130, 130, 150, 150);
  plane.rotateX(-Math.PI / 2);
  const flat = plane.toNonIndexed();
  plane.dispose();
  const pos = flat.getAttribute("position");
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  const colors = new Float32Array(pos.count * 3);
  const rng = mulberry(seed + 5);
  const c = new Color();
  const tint = new Color();
  for (let i = 0; i < pos.count; i += 3) {
    const jitter = 0.94 + rng() * 0.12;
    for (let k = 0; k < 3; k++) {
      const x = pos.getX(i + k);
      const z = pos.getZ(i + k);
      const moss = fbm(x * 0.11, z * 0.11, seed + 1);
      const litter = fbm(x * 0.17 + 40, z * 0.17, seed + 2);
      const mossK = Math.min(1, Math.max(0, (moss - 0.48) * 6));
      const litterK = Math.min(1, Math.max(0, (litter - 0.42) * 4)) * (1 - mossK);
      c.copy(SOIL);
      c.lerp(tint.copy(LITTER[0]).lerp(LITTER[1], fbm(x * 0.6, z * 0.6, seed + 9)), litterK * 0.8);
      c.lerp(tint.copy(MOSS[2]).lerp(MOSS[1], fbm(x * 0.5, z * 0.5, seed + 3)), mossK);
      c.multiplyScalar(jitter);
      colors.set([c.r, c.g, c.b], (i + k) * 3);
    }
  }
  flat.setAttribute("color", new Float32BufferAttribute(colors, 3));
  flat.computeVertexNormals();
  return flat;
}

function leafGeometry() {
  const m = new Mesher();
  leaf(m, mulberry(3), 0, 0, 0, 1, 0, new Color("#ffffff"), 0);
  return m.build();
}

function fernGeometry() {
  const m = new Mesher();
  const green = new Color("#ffffff");
  const dark = new Color("#b8c8b0");
  const steps = 7;
  const spine: V3[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    spine.push([u * 1.1, Math.sin(u * 2.2) * 0.55, 0]);
  }
  for (let i = 0; i < steps; i++) {
    const [x0, y0] = spine[i];
    const [x1, y1] = spine[i + 1];
    const w = 0.22 * (1 - i / steps) + 0.04;
    for (const side of [-1, 1]) {
      m.tri([x0, y0, 0], [x1, y1, 0], [(x0 + x1) / 2 + 0.06, (y0 + y1) / 2 - 0.08, side * w], dark, green, green);
    }
  }
  return m.build();
}

function trunkGeometry() {
  const m = new Mesher();
  const bark = new Color("#ffffff");
  const rings: Ring[] = [
    { r: 1.5, y: -0.05, color: shade(bark, 0.7) },
    { r: 1.15, y: 0.025, color: shade(bark, 0.8) },
    { r: 1, y: 0.07, color: shade(bark, 0.9) },
    { r: 0.92, y: 0.25, color: bark },
    { r: 0.85, y: 0.6, color: bark },
    { r: 0.78, y: 1, color: shade(bark, 1.05) },
  ];
  const rng = mulberry(9);
  lathe(m, rings, 9, 0, (t, r) => (r > 1.1 ? 0.75 + 0.45 * Math.abs(Math.sin(t * 2.5)) : 1 + 0.04 * Math.sin(t * 7)));
  m.facets(rng, 0.25);
  return m.build();
}

function mossyLogs(logs: Log[], forest: Forest, height: (x: number, z: number) => number) {
  const m = new Mesher();
  const rng = mulberry(forest.seed + 21);
  const bark = new Color("#4a301f");
  const heart = new Color("#c79a63");
  const mossC = new Color("#5b8f35");
  for (const log of logs) {
    const segs = 12;
    const rows = Math.ceil(log.length / 0.5);
    const dx = Math.cos(log.angle);
    const dz = Math.sin(log.angle);
    const y0 = height(log.x, log.z);
    const point = (along: number, a: number, k: number): V3 => {
      const r = log.r * k;
      const side = Math.cos(a) * r;
      return [log.x + dx * along - dz * side, y0 + log.r + Math.sin(a) * r, log.z + dz * along + dx * side];
    };
    const grid: V3[][] = [];
    const tones: Color[][] = [];
    for (let j = 0; j <= rows; j++) {
      const along = -log.length / 2 + (log.length * j) / rows;
      grid.push(Array.from({ length: segs }, (_, i) => point(along, (i / segs) * Math.PI * 2, 1 + (i % 2 ? 0.05 : -0.03) + range(rng, -0.03, 0.03))));
      tones.push(
        Array.from({ length: segs }, (_, i) => {
          const up = Math.sin((i / segs) * Math.PI * 2);
          const growth = Math.min(1, Math.max(0, (up + 0.1) * 1.4)) * fbm(j * 0.3 + log.x, i * 0.45 + log.z, forest.seed);
          return mix(shade(bark, i % 2 ? 0.86 : 1.06), mossC, Math.min(1, Math.max(0, (growth - 0.3) * 3.2)));
        }),
      );
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < segs; i++) {
        const k = (i + 1) % segs;
        m.quad(grid[j][i], grid[j + 1][i], grid[j + 1][k], grid[j][k], tones[j][i], tones[j + 1][i], tones[j + 1][k], tones[j][k]);
      }
    }
    for (const j of [0, rows]) {
      const along = -log.length / 2 + (log.length * j) / rows;
      const centre = point(along, 0, 0);
      for (let i = 0; i < segs; i++) {
        const k = (i + 1) % segs;
        const inner = (n: number) => point(along, (n / segs) * Math.PI * 2, 0.7);
        m.quad(grid[j][i], grid[j][k], inner(k), inner(i), shade(heart, 0.8), shade(heart, 0.8), heart, heart);
        m.tri(centre, inner(i), inner(k), shade(heart, 1.1), heart, heart);
      }
    }
  }
  for (const stump of forest.stumps) {
    const y0 = height(stump.x, stump.z);
    const rings: Ring[] = [
      { r: stump.r * 1.45, y: -0.05, color: shade(bark, 0.7) },
      { r: stump.r * 1.05, y: 0.06, color: bark },
      { r: stump.r, y: stump.h, color: shade(bark, 1.1) },
      { r: stump.r * 0.85, y: stump.h + 0.01, color: shade(heart, 0.8) },
      { r: 0, y: stump.h + 0.02, color: heart },
    ];
    lathe(m, rings, 10, 0, (t, r) => (r > stump.r * 1.2 ? 0.8 + 0.3 * Math.abs(Math.sin(t * 2)) : 1), (p) => [p[0] + stump.x, p[1] + y0, p[2] + stump.z]);
  }
  for (const rock of forest.rocks) {
    const geo = new DodecahedronGeometry(1, 0);
    const pos = geo.getAttribute("position");
    const stone = new Color("#6c6f68");
    const y0 = height(rock.x, rock.z);
    for (let i = 0; i < pos.count; i += 3) {
      const tri: V3[] = [];
      for (let k = 0; k < 3; k++) {
        const vx = pos.getX(i + k);
        const vy = pos.getY(i + k);
        const vz = pos.getZ(i + k);
        const wob = 1 + 0.18 * Math.sin(vx * 3 + rock.yaw) * Math.cos(vz * 2);
        const sx = vx * rock.r * wob;
        const sz = vz * rock.r * wob;
        tri.push([rock.x + sx * Math.cos(rock.yaw) - sz * Math.sin(rock.yaw), y0 + Math.max(-0.1, vy * rock.r * 0.62), rock.z + sx * Math.sin(rock.yaw) + sz * Math.cos(rock.yaw)]);
      }
      const ny = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const c = ny > 0.45 ? mix(stone, mossC, 0.65) : shade(stone, range(rng, 0.75, 1.1));
      m.tri(tri[0], tri[1], tri[2], c);
    }
    geo.dispose();
  }
  m.facets(rng, 0.08);
  return m.build();
}

function scatter(rng: Rng, count: number, radius: number, accept: (x: number, z: number) => boolean) {
  const out: [number, number][] = [];
  for (let i = 0; i < count * 6 && out.length < count; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * radius;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (accept(x, z)) out.push([x, z]);
  }
  return out;
}

export function buildFloor(forest: Forest): Floor {
  const seed = forest.seed;
  const height = heightAt(seed);
  const rng = mulberry(seed + 77);
  const group = new Group();
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const lambert = (opts: ConstructorParameters<typeof MeshLambertMaterial>[0]) => {
    const material = new MeshLambertMaterial({ flatShading: true, ...opts });
    materials.push(material);
    return material;
  };
  const track = <T extends BufferGeometry>(g: T) => {
    geometries.push(g);
    return g;
  };

  const occupied = (x: number, z: number, pad: number) =>
    forest.trees.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + pad) ||
    forest.logs.some((l) => {
      const dx = Math.cos(l.angle);
      const dz = Math.sin(l.angle);
      const along = Math.max(-l.length / 2, Math.min(l.length / 2, (x - l.x) * dx + (z - l.z) * dz));
      return Math.hypot(x - l.x - dx * along, z - l.z - dz * along) < l.r + pad;
    }) ||
    forest.rocks.some((r) => Math.hypot(r.x - x, r.z - z) < r.r + pad) ||
    forest.stumps.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + pad);
  const nearSpawn = (x: number, z: number, d: number) => forest.spawns.some((s) => Math.hypot(s.x - x, s.z - z) < d);

  group.add(new Mesh(track(ground(seed, height)), lambert({ vertexColors: true })));

  const dummy = new Object3D();
  const color = new Color();

  const leafSpots = scatter(rng, 5200, 44, (x, z) => fbm(x * 0.17 + 40, z * 0.17, seed + 2) > 0.4 || rng() < 0.3);
  const leaves = new InstancedMesh(track(leafGeometry()), lambert({ vertexColors: true }), leafSpots.length);
  leafSpots.forEach(([x, z], i) => {
    dummy.position.set(x, height(x, z) + 0.012 + rng() * 0.02, z);
    dummy.rotation.set(range(rng, -0.12, 0.12), rng() * Math.PI * 2, range(rng, -0.12, 0.12));
    dummy.scale.setScalar(range(rng, 0.3, 0.58));
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    leaves.setColorAt(i, color.copy(LEAF_TONES[Math.floor(rng() * LEAF_TONES.length)]).multiplyScalar(range(rng, 0.7, 1.05)));
  });
  group.add(leaves);

  const mossSpots = scatter(rng, 420, 42, (x, z) => fbm(x * 0.11, z * 0.11, seed + 1) > 0.5 && !occupied(x, z, 0.4) && !nearSpawn(x, z, 0.5));
  const moss = new InstancedMesh(track(new IcosahedronGeometry(1, 1)), lambert({}), mossSpots.length);
  mossSpots.forEach(([x, z], i) => {
    const s = range(rng, 0.22, 0.7);
    dummy.position.set(x, height(x, z) - s * 0.05, z);
    dummy.rotation.set(0, rng() * Math.PI, 0);
    dummy.scale.set(s * range(rng, 0.9, 1.5), s * range(rng, 0.22, 0.38), s);
    dummy.updateMatrix();
    moss.setMatrixAt(i, dummy.matrix);
    moss.setColorAt(i, color.copy(MOSS[Math.floor(rng() * 3)]).multiplyScalar(range(rng, 1.05, 1.5)));
  });
  group.add(moss);

  const fernSpots = scatter(rng, 70, 40, (x, z) => !occupied(x, z, 0.8) && !nearSpawn(x, z, 1.4) && Math.hypot(x, z) > 3);
  const fronds = fernSpots.length * 7;
  const ferns = new InstancedMesh(track(fernGeometry()), lambert({ vertexColors: true }), fronds);
  let f = 0;
  for (const [x, z] of fernSpots) {
    const size = range(rng, 0.6, 1.2);
    const tone = range(rng, 0.8, 1.1);
    for (let k = 0; k < 7; k++) {
      dummy.position.set(x, height(x, z), z);
      dummy.rotation.set(0, (k / 7) * Math.PI * 2 + rng() * 0.5, range(rng, -0.1, 0.25), "YZX");
      dummy.scale.setScalar(size * range(rng, 0.75, 1.1));
      dummy.updateMatrix();
      ferns.setMatrixAt(f, dummy.matrix);
      ferns.setColorAt(f, color.set("#4f8a36").multiplyScalar(tone * range(rng, 0.85, 1.1)));
      f++;
    }
  }
  group.add(ferns);

  const twigSpots = scatter(rng, 260, 40, (x, z) => !occupied(x, z, 0.3));
  const twigs = new InstancedMesh(track(new CylinderGeometry(0.02, 0.03, 1, 4)), lambert({ color: "#4a3322" }), twigSpots.length);
  twigSpots.forEach(([x, z], i) => {
    dummy.position.set(x, height(x, z) + 0.03, z);
    dummy.rotation.set(Math.PI / 2, 0, rng() * Math.PI * 2, "ZXY");
    dummy.scale.set(1, range(rng, 0.4, 1.3), 1);
    dummy.updateMatrix();
    twigs.setMatrixAt(i, dummy.matrix);
  });
  group.add(twigs);

  const trunkMaterial = lambert({ vertexColors: true });
  const trunks = new InstancedMesh(track(trunkGeometry()), trunkMaterial, forest.trees.length);
  const up = new Vector3(0, 1, 0);
  forest.trees.forEach((t, i) => {
    const m4 = new Matrix4().compose(
      new Vector3(t.x, height(t.x, t.z), t.z),
      new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), t.lean).multiply(new Quaternion().setFromAxisAngle(up, t.tone * 6)),
      new Vector3(t.r, t.height, t.r),
    );
    trunks.setMatrixAt(i, m4);
    trunks.setColorAt(i, color.set("#3b2a1f").lerp(new Color("#5a4636"), t.tone).multiplyScalar(0.85));
  });
  group.add(trunks);

  group.add(new Mesh(track(mossyLogs(forest.logs, forest, height)), lambert({ vertexColors: true })));

  for (const mesh of [leaves, moss, ferns, twigs, trunks]) mesh.computeBoundingSphere();

  return {
    group,
    trunkMaterial,
    trunks,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      for (const mesh of [leaves, moss, ferns, twigs, trunks]) mesh.dispose();
    },
  };
}
