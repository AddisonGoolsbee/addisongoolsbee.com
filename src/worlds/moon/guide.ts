import * as THREE from "three";
import { lathe } from "../../engine/style/shapes";
import { HENGE, RADIUS, SPAWN, SPAWN_HEADING, surfaceRadius } from "./terrain";
import { anyPerpendicular, angleBetween, cross, dot, headingTowards, normalize, rotateAround, scale, surfacePoint, type V3 } from "./vec";
import { radialTexture } from "./scene/look";

export const GUIDE = {
  color: "#b98cff",
  height: 0.9,
  spacing: 3,
  loop: { radius: 5, wide: 8, from: -14, grow: [75, 155], spacing: 2.4 },
  gate: 7,
  end: 0.3,
  core: 0.75,
  pulse: { gain: 1.4, speed: 6, wave: 12, sharp: 6 },
  halo: 1.3,
  towers: { count: 7, radius: 4.4 },
};

const slerp = (a: V3, b: V3, t: number): V3 => {
  const w = angleBetween(a, b);
  if (w < 1e-6) return a;
  const s = Math.sin(w);
  const p = Math.sin((1 - t) * w) / s;
  const q = Math.sin(t * w) / s;
  return normalize([a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q]);
};

const heading = (from: V3, degrees: number) => rotateAround(SPAWN_HEADING, normalize(from), (-degrees * Math.PI) / 180);

function corners(): V3[] {
  const up = normalize(SPAWN);
  const toHenge = headingTowards(up, HENGE);
  const side = cross(SPAWN_HEADING, up);
  const end = (Math.atan2(dot(toHenge, side), dot(toHenge, SPAWN_HEADING)) * 180) / Math.PI;
  const { radius, wide, from, grow, spacing } = GUIDE.loop;
  const span = (((end - from) % 360) + 360) % 360;
  const fine: V3[] = [];
  for (let d = 0; d <= span; d += 1) fine.push(surfacePoint(up, heading(up, from + d), (radius + (wide - radius) * THREE.MathUtils.clamp((from + d - grow[0]) / (grow[1] - grow[0]), 0, 1)) / RADIUS));
  const loop: V3[] = [fine[0]];
  let run = 0;
  for (let i = 1; i < fine.length; i++) {
    run += angleBetween(fine[i - 1], fine[i]) * RADIUS;
    if (run >= spacing) {
      loop.push(fine[i]);
      run = 0;
    }
  }
  if (run > spacing / 2) loop.push(fine.at(-1)!);
  else loop[loop.length - 1] = fine.at(-1)!;
  const hengeUp = normalize(HENGE);
  const fwd = anyPerpendicular(hengeUp);
  const back = headingTowards(hengeUp, SPAWN);
  let gap = fwd;
  let best = -Infinity;
  for (let i = 0; i < GUIDE.towers.count; i++) {
    const d = rotateAround(fwd, hengeUp, ((i + 0.5) / GUIDE.towers.count) * Math.PI * 2);
    if (dot(d, back) > best) [best, gap] = [dot(d, back), d];
  }
  return [...loop, surfacePoint(hengeUp, gap, GUIDE.gate / RADIUS), surfacePoint(hengeUp, gap, GUIDE.towers.radius / RADIUS), surfacePoint(hengeUp, gap, GUIDE.end / RADIUS)];
}

export function guideDirs(): V3[] {
  const c = corners();
  const loopEnd = c.length - 4;
  const out: V3[] = c.slice(0, loopEnd + 1);
  for (let k = loopEnd; k < c.length - 1; k++) {
    const len = angleBetween(c[k], c[k + 1]) * RADIUS;
    const n = Math.max(1, Math.round(len / GUIDE.spacing));
    for (let i = 1; i <= n; i++) out.push(slerp(c[k], c[k + 1], i / n));
  }
  return out;
}

export const guidePoint = (dir: V3): V3 => scale(dir, surfaceRadius(dir) + GUIDE.height);

export function buildGuide(scene: THREE.Scene) {
  const dirs = guideDirs();
  const points = dirs.map(guidePoint);
  const group = new THREE.Group();
  group.name = "guide";
  const gem = lathe([[0, -0.16], [0.11, 0], [0, 0.16]], 6);
  const cores = new THREE.InstancedMesh(gem, new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }), points.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const Y = new THREE.Vector3(0, 1, 0);
  points.forEach((p, i) => {
    q.setFromUnitVectors(Y, new THREE.Vector3(...dirs[i]));
    cores.setMatrixAt(i, m.compose(new THREE.Vector3(...p), q, one));
  });
  const base = new THREE.Color(GUIDE.color);
  for (let i = 0; i < points.length; i++) cores.setColorAt(i, base);
  const haloGeometry = new THREE.BufferGeometry();
  haloGeometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
  haloGeometry.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(points.length * 3), 3));
  const halos = new THREE.Points(
    haloGeometry,
    new THREE.PointsMaterial({
      size: GUIDE.halo,
      map: radialTexture([
        [0, "rgba(255,255,255,1)"],
        [0.3, "rgba(255,255,255,0.45)"],
        [1, "rgba(255,255,255,0)"],
      ]),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  cores.frustumCulled = halos.frustumCulled = false;
  group.add(cores, halos);
  scene.add(group);
  const along = [0];
  for (let i = 1; i < points.length; i++) along[i] = along[i - 1] + Math.hypot(...points[i].map((c, k) => c - points[i - 1][k]));
  const c = new THREE.Color();
  const haloColor = haloGeometry.getAttribute("color") as THREE.BufferAttribute;
  const update = (time: number, still: boolean, strength: number) => {
    const { gain, speed, wave, sharp } = GUIDE.pulse;
    for (let i = 0; i < points.length; i++) {
      const phase = still ? 0 : Math.max(0, Math.cos(((along[i] - time * speed) / wave) * Math.PI * 2)) ** sharp;
      const glow = (GUIDE.core + gain * phase) * strength;
      c.copy(base).multiplyScalar(0.6 + 0.4 * glow);
      cores.setColorAt(i, c);
      c.copy(base).multiplyScalar(glow * 0.6);
      haloColor.setXYZ(i, c.r, c.g, c.b);
    }
    cores.instanceColor!.needsUpdate = true;
    haloColor.needsUpdate = true;
  };
  return { group, points, update };
}
