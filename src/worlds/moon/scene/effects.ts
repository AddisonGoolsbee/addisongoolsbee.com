import * as THREE from "three";
import { PHYSICS } from "../walker";
import { isCraterFloor, surfaceRadius } from "../terrain";
import { addScaled, anyPerpendicular, cross, length, normalize, rotateAround, scale, type V3 } from "../vec";
import { mix, shade, toon } from "./look";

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
          vel[o] -= up[0] * PHYSICS.gravity * dt;
          vel[o + 1] -= up[1] * PHYSICS.gravity * dt;
          vel[o + 2] -= up[2] * PHYSICS.gravity * dt;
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

function printGeometry() {
  const sole = new THREE.Shape();
  sole.absellipse(0, -0.07, 0.075, 0.12, 0, Math.PI * 2, false, 0);
  const heel = new THREE.Shape();
  heel.absellipse(0, 0.12, 0.065, 0.07, 0, Math.PI * 2, false, 0);
  const g = new THREE.ShapeGeometry([sole, heel], 6);
  g.rotateX(-Math.PI / 2);
  return g;
}

export interface Print {
  pos: V3;
  fwd: V3;
}

export function groundNormal(dir: V3, fwd: V3) {
  const up = normalize(dir);
  const right = cross(fwd, up);
  const e = 0.25 / surfaceRadius(up);
  const at = (d: V3) => scale(d, surfaceRadius(d));
  const p = at(up);
  const f = at(rotateAround(up, right, e));
  const r = at(rotateAround(up, fwd, -e));
  return normalize(cross(addScaled(r, p, -1), addScaled(f, p, -1)));
}

export function createPrints(max: number, darkness: number) {
  const geometry = printGeometry();
  const material = toon({ color: [1, 1, 1] });
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.polygonOffsetUnits = -2;
  const mesh = new THREE.InstancedMesh(geometry, material, max);
  mesh.count = 0;
  mesh.frustumCulled = false;
  const ground = mix("moon", "moonlit", 0.1);
  const floor = shade("paper-dim", 0.9);
  const color = new THREE.Color();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1.25, 1, 1.25);
  const list: Print[] = [];
  let next = 0;

  return {
    mesh,
    list,
    add(pos: V3, fwd: V3) {
      const up = normalize(pos);
      const n = groundNormal(up, fwd);
      const f = normalize(addScaled(fwd, n, -(fwd[0] * n[0] + fwd[1] * n[1] + fwd[2] * n[2])));
      const r = cross(f, n);
      m.makeBasis(new THREE.Vector3(...r), new THREE.Vector3(...n), new THREE.Vector3(-f[0], -f[1], -f[2]));
      q.setFromRotationMatrix(m);
      const at = scale(up, surfaceRadius(up) + 0.03);
      m.compose(new THREE.Vector3(...at), q, s);
      mesh.setMatrixAt(next, m);
      const tone = isCraterFloor(up) ? floor : ground;
      mesh.setColorAt(next, color.setRGB(tone[0] * darkness, tone[1] * darkness, tone[2] * darkness));
      list[next] = { pos, fwd };
      next = (next + 1) % max;
      mesh.count = Math.max(mesh.count, next === 0 ? max : next);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    },
    ordered() {
      return list.length < max ? list.slice() : [...list.slice(next), ...list.slice(0, next)];
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
