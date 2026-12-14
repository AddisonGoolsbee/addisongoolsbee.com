import * as THREE from "three";
import { GRAVITY, surfaceRadius } from "../terrain";
import { addScaled, anyPerpendicular, length, normalize, rotateAround, scale, type V3 } from "../vec";
import { mix, toon } from "./look";

const DUST_VERT = `
attribute float aAlpha;
attribute float aSize;
uniform float uScale;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale / max(0.5, -mv.z);
  vAlpha = aAlpha;
}`;

const DUST_FRAG = `
uniform vec3 uColor;
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  if (abs(p.x) + abs(p.y) > 0.5) discard;
  gl_FragColor = vec4(uColor, vAlpha);
}`;

export function createDust(max: number) {
  const pos = new Float32Array(max * 3);
  const vel = new Float32Array(max * 3);
  const life = new Float32Array(max);
  const ttl = new Float32Array(max);
  const base = new Float32Array(max);
  const alpha = new Float32Array(max);
  const size = new Float32Array(max);
  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const alphaAttr = new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage);
  const sizeAttr = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", posAttr);
  geometry.setAttribute("aAlpha", alphaAttr);
  geometry.setAttribute("aSize", sizeAttr);
  const material = new THREE.ShaderMaterial({
    vertexShader: DUST_VERT,
    fragmentShader: DUST_FRAG,
    uniforms: { uScale: { value: 300 }, uColor: { value: new THREE.Vector3(...mix("moon", "moonlit", 0.5)) } },
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  let next = 0;
  let live = 0;

  return {
    points,
    material,
    get live() {
      return live;
    },
    emit(at: V3, up: V3, count: number, speed: number, lift: number, sizeRange: [number, number] = [0.05, 0.12]) {
      const side = anyPerpendicular(up);
      for (let n = 0; n < count; n++) {
        const i = next;
        next = (next + 1) % max;
        const a = Math.random() * Math.PI * 2;
        const dir = rotateAround(side, up, a);
        const s = speed * (0.4 + Math.random() * 0.8);
        const v = addScaled(scale(dir, s), up, lift * (0.4 + Math.random()));
        pos.set(addScaled(at, up, 0.05), i * 3);
        vel.set(v, i * 3);
        ttl[i] = life[i] = 0.9 + Math.random() * 1.1;
        base[i] = sizeRange[0] + Math.random() * (sizeRange[1] - sizeRange[0]);
      }
    },
    update(dt: number) {
      live = 0;
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) {
          alpha[i] = 0;
          size[i] = 0;
          continue;
        }
        live++;
        life[i] -= dt;
        const o = i * 3;
        const p: V3 = [pos[o], pos[o + 1], pos[o + 2]];
        const r = length(p);
        const up = scale(p, 1 / r);
        const floor = surfaceRadius(up);
        if (r > floor + 0.02) {
          vel[o] -= up[0] * GRAVITY * dt;
          vel[o + 1] -= up[1] * GRAVITY * dt;
          vel[o + 2] -= up[2] * GRAVITY * dt;
          pos[o] += vel[o] * dt;
          pos[o + 1] += vel[o + 1] * dt;
          pos[o + 2] += vel[o + 2] * dt;
        } else {
          vel.fill(0, o, o + 3);
          pos.set(scale(up, floor + 0.02), o);
          life[i] = Math.min(life[i], 0.5);
        }
        const k = life[i] / ttl[i];
        alpha[i] = Math.min(1, k * 2) * 0.85;
        size[i] = base[i] * (0.6 + 0.4 * k);
      }
      posAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

const PRINT_RINGS: [number, number][] = [
  [0, 0.74],
  [0.55, 0.78],
  [0.88, 0.9],
  [1, 1],
];

function printTemplate() {
  const xy: [number, number][] = [];
  const shade: number[] = [];
  const index: number[] = [];
  const ellipse = (cz: number, rx: number, rz: number, segments: number) => {
    const first = xy.length;
    xy.push([0, cz]);
    shade.push(PRINT_RINGS[0][1]);
    for (let k = 1; k < PRINT_RINGS.length; k++)
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const [r, d] = PRINT_RINGS[k];
        xy.push([Math.cos(a) * rx * r, cz + Math.sin(a) * rz * r]);
        shade.push(d);
      }
    const ring = (k: number, i: number) => first + 1 + (k - 1) * segments + (i % segments);
    for (let i = 0; i < segments; i++) index.push(first, ring(1, i + 1), ring(1, i));
    for (let k = 1; k < PRINT_RINGS.length - 1; k++)
      for (let i = 0; i < segments; i++) index.push(ring(k, i), ring(k, i + 1), ring(k + 1, i + 1), ring(k, i), ring(k + 1, i + 1), ring(k + 1, i));
  };
  ellipse(-0.07, 0.094, 0.15, 12);
  ellipse(0.12, 0.081, 0.088, 10);
  return { xy, shade, index };
}

export interface Print {
  pos: V3;
  fwd: V3;
}

export interface Ground {
  raycast(origin: THREE.Vector3, dir: THREE.Vector3, max: number): { point: THREE.Vector3; normal: THREE.Vector3; triangle: number } | null;
}

const LIFT = 0.006;

export function createPrints(max: number, depth: number, ground: Ground, tones: THREE.BufferAttribute) {
  const t = printTemplate();
  const per = t.xy.length;
  const position = new THREE.BufferAttribute(new Float32Array(max * per * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const normal = new THREE.BufferAttribute(new Float32Array(max * per * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.BufferAttribute(new Float32Array(max * per * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const index: number[] = [];
  for (let p = 0; p < max; p++) for (const i of t.index) index.push(p * per + i);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", position);
  geometry.setAttribute("normal", normal);
  geometry.setAttribute("color", color);
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  const material = toon({ vertexColors: true, radial: true });
  material.polygonOffset = true;
  material.polygonOffsetFactor = -1;
  material.polygonOffsetUnits = -4;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const list: Print[] = [];
  let next = 0;
  let count = 0;
  const up = new THREE.Vector3();
  const f = new THREE.Vector3();
  const r = new THREE.Vector3();
  const from = new THREE.Vector3();
  const down = new THREE.Vector3();
  const hits: { point: THREE.Vector3; normal: THREE.Vector3; triangle: number }[] = [];

  return {
    mesh,
    list,
    get count() {
      return count;
    },
    add(pos: V3, fwd: V3) {
      up.set(...normalize(pos));
      f.set(...fwd).projectOnPlane(up).normalize();
      r.crossVectors(f, up);
      const base = scale(normalize(pos), surfaceRadius(normalize(pos)));
      hits.length = 0;
      for (const [x, z] of t.xy) {
        from.set(...base).addScaledVector(r, x).addScaledVector(f, -z);
        const out = from.clone().normalize();
        from.addScaledVector(out, 1.2);
        const hit = ground.raycast(from, down.copy(out).negate(), 2.6);
        if (!hit) return false;
        hits.push(hit);
      }
      const o = next * per;
      hits.forEach((h, i) => {
        position.setXYZ(o + i, h.point.x + h.normal.x * LIFT, h.point.y + h.normal.y * LIFT, h.point.z + h.normal.z * LIFT);
        normal.setXYZ(o + i, h.normal.x, h.normal.y, h.normal.z);
        const k = h.triangle * 3;
        const d = 1 - (1 - t.shade[i]) * depth;
        color.setXYZ(o + i, tones.getX(k) * d, tones.getY(k) * d, tones.getZ(k) * d);
      });
      for (const a of [position, normal, color]) {
        a.addUpdateRange(o * 3, per * 3);
        a.needsUpdate = true;
      }
      list[next] = { pos, fwd };
      next = (next + 1) % max;
      count = Math.max(count, next === 0 ? max : next);
      geometry.setDrawRange(0, count * t.index.length);
      return true;
    },
    ordered() {
      return list.length < max ? list.slice() : [...list.slice(next), ...list.slice(0, next)];
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

export function createShade(ground: Ground, spokes = 16) {
  const rings = [0, 0.55, 1];
  const count = 1 + (rings.length - 1) * spokes;
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
  const ink = new THREE.Color().setRGB(0.02, 0.027, 0.06);
  const fade = [1, 0.75, 0];
  for (let i = 0; i < count; i++) {
    const k = i === 0 ? 0 : 1 + Math.floor((i - 1) / spokes);
    color.setXYZW(i, ink.r, ink.g, ink.b, fade[k]);
  }
  const index: number[] = [];
  const at = (k: number, i: number) => 1 + (k - 1) * spokes + (i % spokes);
  for (let i = 0; i < spokes; i++) index.push(0, at(1, i), at(1, i + 1));
  for (let k = 1; k < rings.length - 1; k++) for (let i = 0; i < spokes; i++) index.push(at(k, i), at(k + 1, i), at(k + 1, i + 1), at(k, i), at(k + 1, i + 1), at(k, i + 1));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", position);
  geometry.setAttribute("color", color);
  geometry.setIndex(index);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const up = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const from = new THREE.Vector3();
  const down = new THREE.Vector3();
  return {
    mesh,
    place(center: THREE.Vector3, radius: number, strength: number) {
      mesh.visible = strength > 0.01;
      if (!mesh.visible) return;
      up.copy(center).normalize();
      e1.set(...anyPerpendicular([up.x, up.y, up.z]));
      e2.crossVectors(up, e1);
      for (let i = 0; i < count; i++) {
        const k = i === 0 ? 0 : 1 + Math.floor((i - 1) / spokes);
        const a = ((i - 1) / spokes) * Math.PI * 2;
        from.copy(up).multiplyScalar(surfaceRadius([up.x, up.y, up.z]) + 2.5);
        if (k) from.addScaledVector(e1, Math.cos(a) * radius * rings[k]).addScaledVector(e2, Math.sin(a) * radius * rings[k]);
        const hit = ground.raycast(from, down.copy(from).normalize().negate(), 6);
        if (!hit) {
          mesh.visible = false;
          return;
        }
        position.setXYZ(i, hit.point.x + hit.normal.x * 0.02, hit.point.y + hit.normal.y * 0.02, hit.point.z + hit.normal.z * 0.02);
      }
      position.needsUpdate = true;
      material.opacity = strength;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

export function createFurrow(ground: Ground, track: V3[], width: number, tone: [number, number, number]) {
  const across = [-1, -0.45, 0.45, 1];
  const depth = [0, 1, 1, 0];
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const from = new THREE.Vector3();
  const down = new THREE.Vector3();
  let rows = 0;
  for (let i = 0; i < track.length; i++) {
    const up = normalize(track[i]);
    const ahead = normalize(track[Math.min(track.length - 1, i + 1)].map((c, k) => c - track[Math.max(0, i - 1)][k]) as V3);
    const side = normalize([up[1] * ahead[2] - up[2] * ahead[1], up[2] * ahead[0] - up[0] * ahead[2], up[0] * ahead[1] - up[1] * ahead[0]]);
    const end = Math.min(1, Math.min(i, track.length - 1 - i) / (track.length * 0.3));
    const row: number[] = [];
    for (let k = 0; k < across.length; k++) {
      from.set(...scale(up, surfaceRadius(up) + 2)).addScaledVector(new THREE.Vector3(...side), (across[k] * width) / 2);
      const hit = ground.raycast(from, down.copy(from).normalize().negate(), 5);
      if (!hit) break;
      row.push(hit.point.x + hit.normal.x * 0.012, hit.point.y + hit.normal.y * 0.012, hit.point.z + hit.normal.z * 0.012);
    }
    if (row.length < across.length * 3) continue;
    position.push(...row);
    for (let k = 0; k < across.length; k++) color.push(...tone, depth[k] * end * end * (3 - 2 * end));
    if (rows) for (let k = 0; k < across.length - 1; k++) {
      const a = (rows - 1) * across.length + k;
      const b = rows * across.length + k;
      index.push(a, b, b + 1, a, b + 1, a + 1);
    }
    rows++;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 4));
  geometry.setIndex(index);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 1;
  return mesh;
}
