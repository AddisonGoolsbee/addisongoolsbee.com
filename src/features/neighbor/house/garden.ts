import { BufferAttribute, BufferGeometry, DoubleSide, Euler, Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type MeshToonMaterial } from "three";
import { box, sphere, type World } from "../../../engine/physics3d";
import { hash, rock, toon, withOutline } from "../../../engine/style";
import { assemble, beam, lathe, part, ring, rod, tube, type RGB } from "../../../engine/style/shapes";
import { ramps } from "../../../palette";
import { surface, type Calm } from "./calm";
import { CAIRN, POND, TREE } from "./layout";
import { mix } from "./tint";

const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  const lin = (c: number) => ((c / 255) <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  return [lin(n >> 16), lin((n >> 8) & 255), lin(n & 255)];
};
const teal = (i: number) => hex(ramps.teal[i]);

function swaying(g: BufferGeometry, base: number, height: number, amount = 1) {
  const pos = g.getAttribute("position");
  const w = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) w[i] = amount * Math.min(1, Math.max(0, (pos.getY(i) - base) / height)) ** 2;
  g.setAttribute("aSway", new BufferAttribute(w, 1));
  return g;
}

export const swayUniforms = () => ({ uTime: { value: 0 }, uShake: { value: 0 } });
type Sway = ReturnType<typeof swayUniforms>;

export function swayMaterial(u: Sway) {
  const m: MeshToonMaterial = toon("#ffffff", { vertexColors: true });
  m.side = DoubleSide;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = u.uTime;
    shader.uniforms.uShake = u.uShake;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uShake;\nattribute float aSway;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
transformed.x += aSway * (0.035 * sin(uTime * 0.7 + position.x * 0.8 + position.z * 0.5) + uShake * 0.05 * sin(uTime * 15.0 + position.y * 6.0));
transformed.z += aSway * (0.03 * sin(uTime * 0.55 + position.z * 0.9 + 1.3) + uShake * 0.04 * cos(uTime * 13.0 + position.x * 5.0));`,
      );
  };
  return m;
}

const CLUSTERS: [number, number, number, number][] = [
  [0.15, 2.3, 0.05, 0.72],
  [-0.6, 1.98, 0.35, 0.5],
  [0.65, 1.9, -0.35, 0.52],
  [-0.15, 2.72, -0.3, 0.46],
  [0.1, 1.78, 0.62, 0.4],
];

function tree() {
  const t = new Vector3(TREE.x, 0.16, TREE.z);
  const p = (x: number, y: number, z: number) => new Vector3(t.x + x, y, t.z + z);
  const bark = mix("dusk", "ink", 0.15);
  const trunk = [
    part(tube([p(0, 0.05, 0), p(0.12, 0.7, 0.04), p(-0.08, 1.35, 0.12), p(0.12, 2.05, 0)], 0.12, 10, 6), bark, { jitter: 0.07 }),
    part(lathe([[0, 0], [0.3, 0], [0.16, 0.16], [0.12, 0.34]], 7), bark, { at: [t.x, t.y, t.z], jitter: 0.06 }),
    part(tube([p(-0.04, 1.3, 0.1), p(-0.35, 1.7, 0.25), p(-0.6, 1.98, 0.35)], 0.05, 6, 5), bark, { jitter: 0.05 }),
    part(tube([p(0.1, 1.15, 0.04), p(0.45, 1.55, -0.2), p(0.65, 1.9, -0.35)], 0.05, 6, 5), bark, { jitter: 0.05 }),
    part(tube([p(0.04, 1.5, 0.1), p(0.08, 1.65, 0.45), p(0.1, 1.78, 0.62)], 0.04, 6, 5), bark, { jitter: 0.05 }),
  ];
  const foliage = CLUSTERS.map(([x, y, z, r], i) => swaying(part(rock(r, i * 3.7 + 1, 1, 0.34, 0.72), teal([4, 6, 7, 3, 8][i]), { at: p(x, y, z), jitter: 0.1, seed: i }), 1.2, 2.4, 0.5));
  return { trunk: assemble(trunk), foliage: assemble(foliage) };
}

export function fern(at: Vector3, seed: number, fronds = 7, size = 0.7) {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + seed;
    const len = size * (0.8 + 0.3 * hash(i, seed, 1));
    const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
    const mid = at.clone().addScaledVector(dir, len * 0.45).setY(at.y + len * 0.55);
    const tip = at.clone().addScaledVector(dir, len * 0.95).setY(at.y + len * 0.35);
    const tint = teal(i % 2 ? 6 : 8);
    parts.push(swaying(part(beam(at, mid, 0.12, 0.018, 0.006), tint, { jitter: 0.08, seed: i }), at.y, len * 0.6));
    parts.push(swaying(part(beam(mid, tip, 0.09, 0.016, 0.005), teal(i % 2 ? 5 : 7), { jitter: 0.08, seed: i + 9 }), at.y, len * 0.6));
  }
  return parts;
}

function reeds(cx: number, cz: number) {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 11; i++) {
    const a = hash(i, 4, 2) * Math.PI * 2;
    const r = 0.28 * Math.sqrt(hash(i, 5, 3));
    const h = 0.9 + 0.6 * hash(i, 6, 4);
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    const lean = (hash(i, 7, 5) - 0.5) * 0.25;
    parts.push(swaying(part(rod(0.018, h, 4, 0.004, 0.004), teal(i % 3 === 0 ? 9 : 7), { at: [x, POND.water - 0.05 + h / 2, z], rot: [lean, 0, lean * 0.7], jitter: 0.08, seed: i }), POND.water, h));
    if (i % 4 === 0) parts.push(swaying(part(rod(0.034, 0.16, 6, 0.012), hex(ramps.leather[4]), { at: [x + Math.sin(lean * 0.7) * h * -1 * 0.0, POND.water - 0.05 + h * 0.86, z + Math.sin(lean) * h * 0.36], rot: [lean, 0, lean * 0.7], jitter: 0.06 }), POND.water, h));
  }
  return parts;
}

const LEAVES = 30;
const LEAF_FALL = 5;

function leafGeometry() {
  const g = new BufferGeometry();
  const v = [0, 0, 0, 0.05, -0.07, 0.008, 0, -0.16, 0, 0, 0, 0, 0, -0.16, 0, -0.05, -0.07, 0.008];
  g.setAttribute("position", new BufferAttribute(new Float32Array(v), 3));
  g.computeVertexNormals();
  return g;
}

interface Leaf {
  home: Vector3;
  rot: Euler;
  state: "on" | "fall" | "rest" | "gone" | "grow";
  pos: Vector3;
  vel: Vector3;
  spin: number;
  t: number;
  floating: boolean;
}

const FERNS: [number, number, number][] = [
  [-2.65, -3.15, 0.14],
  [4.2, -4.1, 0],
  [-1.7, 4.85, 0],
  [-5.3, 0.4, 0],
];

export function* growGarden(world: World, calm: Calm, o: { onLeafLand(at: Vector3, water: boolean): void; bare?: boolean }) {
  const bare = !!o.bare;
  const group = new Group();
  const sway = swayUniforms();
  const plantMat = swayMaterial(sway);
  const stoneMat = toon("#ffffff", { vertexColors: true });

  const stoneGrey = mix("moonlit-lo", "dusk", 0.4);
  const statics: BufferGeometry[] = [];
  const plants: BufferGeometry[] = [];
  if (bare) {
    const soil = hex(ramps.leather[5]);
    statics.push(part(lathe([[0, 0.14], [0.42, 0.14], [0.36, 0.06], [0, 0.04]], 9), mix("ink", "dusk", 0.2), { at: [TREE.x, 0.012, TREE.z], jitter: 0.1 }));
    for (const [x, z, y] of FERNS) statics.push(part(lathe([[0, 0], [0.34, 0], [0.3, 0.02], [0, 0.025]], 8), soil, { at: [x, y + 0.002, z], jitter: 0.1 }));
  } else {
    const { trunk, foliage } = tree();
    statics.push(trunk);
    plants.push(foliage);
  }
  yield;

  const bed = new Vector3(TREE.x, 0, TREE.z);
  statics.push(part(lathe([[0, 0], [1.25, 0], [1.25, 0.1], [1.1, 0.14], [0, 0.14]], 16), hex(ramps.leather[5]), { at: bed, jitter: 0.08 }));
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    statics.push(part(rock(0.17 + 0.05 * hash(i, 1, 1), i + 20, 0, 0.3, 0.6), mix("moonlit-lo", "dusk", 0.3 + 0.2 * hash(i, 2, 2)), { at: [bed.x + Math.cos(a) * 1.25, 0.08, bed.z + Math.sin(a) * 1.25], jitter: 0.08, seed: i }));
  }
  for (let i = 0; i < 6; i++) {
    const a = hash(i, 3, 9) * Math.PI * 2;
    const r = 0.35 + 0.6 * hash(i, 4, 9);
    statics.push(part(rock(0.22 + 0.12 * hash(i, 5, 9), i + 40, 1, 0.25, 0.32), i % 2 ? teal(8) : mix("lagoon-deep", "go", 0.3), { at: [bed.x + Math.cos(a) * r, 0.14, bed.z + Math.sin(a) * r], jitter: 0.1, seed: i }));
  }

  yield;
  statics.push(part(lathe([[POND.radius - 0.05, 0], [POND.radius + 0.18, 0], [POND.radius + 0.16, POND.rim - 0.06], [POND.radius - 0.05, POND.rim - 0.08]], 32), mix("moonlit-lo", "dusk", 0.62), { at: [POND.x, 0, POND.z], jitter: 0.05 }));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + 0.1 * hash(i, 8, 8);
    const s = 0.2 + 0.08 * hash(i, 9, 9);
    statics.push(part(rock(s, i * 1.3 + 7, 1, 0.28, 0.58), mix("moonlit-lo", "dusk", 0.25 + 0.3 * hash(i, 1, 4)), { at: [POND.x + Math.cos(a) * (POND.radius + 0.05), POND.rim - s * 0.45, POND.z + Math.sin(a) * (POND.radius + 0.05)], rot: [0, a, 0], jitter: 0.08, seed: i }));
  }
  for (let i = 0; i < 9; i++) {
    const a = -0.8 + i * 0.36 + 0.2 * hash(i, 3, 3);
    const r = POND.radius + 0.42 + 0.2 * hash(i, 2, 7);
    statics.push(part(rock(0.2 + 0.1 * hash(i, 5, 5), i + 60, 1, 0.25, 0.3), i % 3 ? teal(8) : mix("lagoon-deep", "go", 0.25), { at: [POND.x + Math.cos(a) * r, 0.02, POND.z + Math.sin(a) * r], jitter: 0.1, seed: i }));
  }

  [
    [0.05, 4.55, 0.34],
    [-0.22, 3.8, 0.3],
    [0.12, 3.05, 0.33],
    [-0.1, 2.32, 0.28],
  ].forEach(([x, z, r], i) => statics.push(part(lathe([[0, 0], [r, 0], [r * 0.92, 0.035], [0, 0.04]], 7, i), mix("moonlit-lo", "dusk", 0.18), { at: [x, 0, z], rot: [0, i, 0], jitter: 0.07, seed: i })));

  yield;
  const gravel = new Vector3(CAIRN.x, 0, CAIRN.z);
  statics.push(part(lathe([[0, 0], [1.35, 0], [1.3, 0.03], [0, 0.03]], 20), mix("moonlit-lo", "paper-dim", 0.4), { at: gravel, jitter: 0.06 }));
  for (const r of [0.48, 0.72, 0.96, 1.18]) statics.push(part(ring(r, 0.018, 3, 28), mix("moonlit-lo", "dusk", 0.2), { at: [gravel.x, 0.034, gravel.z], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.5], jitter: 0.03 }));
  const cairnStones: [number, number][] = [
    [0.3, 0.13],
    [0.24, 0.11],
    [0.19, 0.09],
  ];
  let y = 0.03;
  cairnStones.forEach(([r, h], i) => {
    statics.push(part(rock(r, i + 80, 1, 0.12, h / r), mix("moonlit-lo", "dusk", 0.35 + i * 0.08), { at: [gravel.x + 0.02 * i, y + h / 2, gravel.z - 0.015 * i], jitter: 0.07, seed: i }));
    y += h * 0.92;
  });
  const top = withOutline(new Mesh(part(rock(0.13, 99, 1, 0.12, 0.55), mix("moonlit-lo", "dusk", 0.5), { jitter: 0.07 }), stoneMat));
  const topRest = new Vector3(gravel.x + 0.05, y + 0.036, gravel.z - 0.04);
  top.position.copy(topRest);
  group.add(top);

  for (const [x, z, r, seed] of [
    [-4.6, 2.9, 0.5, 1],
    [-3.95, 2.25, 0.28, 2],
    [2.1, 4.35, 0.32, 3],
  ]) {
    statics.push(part(rock(r, seed * 11, 1, 0.3, 0.7), stoneGrey, { at: [x, r * 0.5, z], jitter: 0.08, seed }));
    world.add({ shape: sphere(r * 0.8), kind: "static", position: new Vector3(x, r * 0.4, z) });
  }

  yield;
  if (!bare) {
    plants.push(...fern(new Vector3(FERNS[0][0], FERNS[0][2], FERNS[0][1]), 0.4));
    plants.push(...fern(new Vector3(FERNS[1][0], FERNS[1][2], FERNS[1][1]), 1.3, 8, 0.8));
    plants.push(...fern(new Vector3(FERNS[2][0], FERNS[2][2], FERNS[2][1]), 2.2, 6, 0.6));
    plants.push(...fern(new Vector3(FERNS[3][0], FERNS[3][2], FERNS[3][1]), 0.9, 7, 0.75));
    plants.push(...reeds(POND.x + Math.cos(-0.7) * 1.45, POND.z + Math.sin(-0.7) * 1.45));
    plants.push(...reeds(POND.x + Math.cos(2.5) * 1.5, POND.z + Math.sin(2.5) * 1.5));
  }

  yield;
  const staticMesh = new Mesh(assemble(statics), stoneMat);
  staticMesh.name = "garden";
  group.add(staticMesh);
  if (!bare) {
    const plantMesh = new Mesh(assemble(plants), plantMat);
    plantMesh.name = "plants";
    group.add(plantMesh);
    world.add({ shape: box(0.32, 2.1, 0.32), kind: "static", position: new Vector3(TREE.x + 0.04, 1.05, TREE.z + 0.06) });
    for (const [x, y, z, r] of CLUSTERS) world.add({ shape: sphere(r * 0.85), kind: "static", position: new Vector3(TREE.x + x, y, TREE.z + z) });
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    world.add({
      shape: box(0.85, POND.rim, 0.36),
      kind: "static",
      position: new Vector3(POND.x + Math.cos(a) * (POND.radius + 0.08), POND.rim / 2, POND.z + Math.sin(a) * (POND.radius + 0.08)),
      quaternion: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -a + Math.PI / 2),
    });
  }
  world.add({ shape: box(0.6, 0.3, 0.6), kind: "static", position: new Vector3(gravel.x, 0.15, gravel.z) });

  yield;
  const leafMat = toon("#ffffff");
  leafMat.side = DoubleSide;
  const count = bare ? 0 : LEAVES;
  const leafMesh = new InstancedMesh(leafGeometry(), leafMat, Math.max(count, 1));
  leafMesh.count = count;
  leafMesh.name = "leaves";
  leafMesh.frustumCulled = false;
  const leaves: Leaf[] = [];
  for (let i = 0; i < count; i++) {
    const [cx, cy, cz, r] = CLUSTERS[i % CLUSTERS.length];
    const a = hash(i, 1, 3) * Math.PI * 2;
    const dy = -0.75 + 0.7 * hash(i, 2, 3);
    const flat = Math.sqrt(1 - dy * dy);
    const home = new Vector3(TREE.x + cx + Math.cos(a) * flat * r * 0.92, cy + dy * r * 0.62, TREE.z + cz + Math.sin(a) * flat * r * 0.92);
    leaves.push({ home, rot: new Euler(0.2 * Math.cos(a), a, 0.3 * Math.sin(a)), state: "on", pos: home.clone(), vel: new Vector3(), spin: 0, t: 0, floating: false });
    leafMesh.setColorAt(i, (i % 3 ? teal(5 + (i % 4)) : mix("lagoon-deep", "go", 0.4)).reduce((c, v, k) => (c.setComponent(k, v), c), new Vector3()) as never);
  }
  group.add(leafMesh);

  const m = new Matrix4();
  const q = new Quaternion();
  const e = new Euler();
  const one = new Vector3(1, 1, 1);
  const s = new Vector3();
  let quietFor = 0;
  let wobble = 0;
  let wobbleT = 0;

  const fallen = () => leaves.filter((l) => l.state === "fall" || l.state === "rest").length;

  const restY = (l: Leaf, now: number) => {
    const dp = Math.hypot(l.pos.x - POND.x, l.pos.z - POND.z);
    if (dp < POND.radius * 0.95) return { y: POND.water + surface(calm.ripples, l.pos.x, l.pos.z, now, calm.level) + 0.006, water: true };
    if (Math.hypot(l.pos.x - TREE.x, l.pos.z - TREE.z) < 1.15) return { y: 0.15, water: false };
    return { y: 0.012, water: false };
  };

  return {
    group,
    get fallen() {
      return fallen();
    },
    disturb(now: number) {
      wobble = Math.min(1, wobble + 0.5);
      wobbleT = now;
      quietFor = 0;
      if (fallen() >= LEAF_FALL || hash(now, 3, 1) > 0.6) return false;
      const on = leaves.filter((l) => l.state === "on");
      const l = on[Math.floor(hash(now, 7, 2) * on.length)];
      if (!l) return false;
      l.state = "fall";
      l.pos.copy(l.home);
      l.vel.set((hash(now, 1, 9) - 0.5) * 0.3, 0, (hash(now, 2, 9) - 0.5) * 0.3);
      l.spin = hash(now, 5, 5) * 6;
      l.t = now;
      return true;
    },
    frame(now: number, dt: number) {
      sway.uTime.value = now;
      sway.uShake.value = calm.level;
      quietFor = calm.calm ? quietFor + dt : 0;
      wobble *= Math.exp(-dt / 0.6);
      const w = wobble * 0.12 * Math.sin((now - wobbleT) * 17);
      top.rotation.set(w, 0, w * 0.6);
      top.position.set(topRest.x + w * 0.02, topRest.y, topRest.z);

      let regrew = false;
      leaves.forEach((l, i) => {
        let scale = 1;
        if (l.state === "on") {
          const k = 0.04 * Math.sin(now * 0.8 + i) + calm.level * 0.25 * Math.sin(now * 17 + i * 2);
          e.set(l.rot.x + k, l.rot.y, l.rot.z + k * 0.5);
          l.pos.copy(l.home);
        } else if (l.state === "fall") {
          const age = now - l.t;
          l.vel.y = -0.55;
          l.pos.x += (l.vel.x + Math.sin(age * 3.1 + i) * 0.35) * dt;
          l.pos.z += (l.vel.z + Math.cos(age * 2.7 + i) * 0.3) * dt;
          l.pos.y += l.vel.y * dt;
          e.set(Math.sin(age * 4) * 0.9, l.spin + age * 2.2, Math.cos(age * 3.4) * 0.7);
          const rest = restY(l, now);
          if (l.pos.y <= rest.y) {
            l.pos.y = rest.y;
            l.state = "rest";
            l.floating = rest.water;
            l.t = now;
            o.onLeafLand(l.pos, rest.water);
          }
        } else if (l.state === "rest") {
          if (l.floating) l.pos.y = restY(l, now).y;
          e.set(Math.PI / 2, l.spin, 0);
          if (quietFor > 10 && !regrew && now - l.t > 8) {
            regrew = true;
            l.state = "gone";
            l.t = now;
          }
        } else if (l.state === "gone") {
          const k = Math.min(1, (now - l.t) / 1.2);
          scale = 1 - k;
          e.set(Math.PI / 2, l.spin, 0);
          if (k >= 1) {
            l.state = "grow";
            l.t = now;
            l.pos.copy(l.home);
          }
        } else {
          const k = Math.min(1, (now - l.t) / 2.5);
          scale = k;
          e.copy(l.rot);
          l.pos.copy(l.home);
          if (k >= 1) l.state = "on";
        }
        q.setFromEuler(e);
        m.compose(l.pos, q, s.copy(one).multiplyScalar(Math.max(scale, 0.0001)));
        leafMesh.setMatrixAt(i, m);
      });
      leafMesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export type Garden = ReturnType<typeof growGarden> extends Generator<unknown, infer G> ? G : never;
