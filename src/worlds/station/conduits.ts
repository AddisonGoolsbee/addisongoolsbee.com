import * as THREE from "three";
import type { V3 } from "./layout";
import type { Load } from "./power";

export const CONDUIT_COLOR: Record<Load, string> = {
  lights: "#fff4e2",
  gravity: "#a26bff",
  bay: "#ffcf3f",
  shutters: "#6fe9ff",
  uv: "#d96bff",
};

const PANEL_TOP: V3 = [-4.0, 2.5, -16.0];
const ceiling = (x: number, z: number, y = 4.3): V3 => [x, y, z];

export const ROUTES: Record<Load, V3[]> = {
  lights: [PANEL_TOP, ceiling(-3.7, -15.7), ceiling(-0.5, -14.6), [-0.5, 2.5, -14.2], [-0.95, 2.5, -13.6], [-0.95, 2.5, -0.4]],
  gravity: [[-4.15, 2.5, -16.15], ceiling(-4.2, -16.2, 4.15), ceiling(-5.5, -19.4, 4.15), [-5.6, 2.45, -19.4], [-9.6, 2.45, -19.4]],
  bay: [[-3.85, 2.5, -15.85], ceiling(-3.4, -15.5, 4.0), ceiling(3.6, -15.5, 4.0), ceiling(5.6, -19.6, 4.0), [5.7, 2.45, -19.6], [9.6, 2.45, -19.6]],
  shutters: [[-4.3, 2.5, -16.3], ceiling(-4.6, -16.6, 3.85), ceiling(-4.6, -23.0, 3.85), ceiling(-0.6, -25.6, 3.85), [-0.6, 2.45, -25.7], [-0.6, 2.45, -29.2]],
  uv: [[-3.7, 2.5, -15.7], ceiling(-3.0, -15.2, 4.4), ceiling(3.0, -15.2, 4.4), ceiling(5.0, -17.4, 4.4), ceiling(5.0, -22.6, 4.4), ceiling(3.0, -24.8, 4.4), ceiling(-3.0, -24.8, 4.4), ceiling(-5.0, -22.6, 4.4), ceiling(-5.0, -17.4, 4.4), ceiling(-3.0, -15.2, 4.4)],
};

const VERT = `
attribute float along;
varying float vAlong;
varying vec3 vNormal;
void main() {
  vAlong = along;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = `
uniform vec3 uColor;
uniform float uLive;
uniform float uTime;
varying float vAlong;
varying vec3 vNormal;
void main() {
  float shade = 0.55 + 0.45 * max(0.0, vNormal.y * 0.6 + 0.4);
  vec3 dead = vec3(0.24, 0.26, 0.34) * shade;
  float pulse = pow(0.5 + 0.5 * sin(vAlong * 2.2 - uTime * 9.0), 6.0);
  vec3 live = uColor * (0.55 + 0.9 * pulse) * shade;
  gl_FragColor = vec4(mix(dead, live, uLive), 1.0);
}`;

export function conduit(load: Load, radius = 0.06) {
  const pts = ROUTES[load];
  const positions: number[] = [];
  const normals: number[] = [];
  const along: number[] = [];
  const sides = 6;
  let dist = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new THREE.Vector3(...pts[i]);
    const b = new THREE.Vector3(...pts[i + 1]);
    const d = b.clone().sub(a);
    const len = d.length();
    d.normalize();
    const ref = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const u = ref.clone().cross(d).normalize();
    const v = d.clone().cross(u).normalize();
    for (let s = 0; s < sides; s++) {
      const ang0 = (s / sides) * Math.PI * 2;
      const ang1 = ((s + 1) / sides) * Math.PI * 2;
      const n0 = u.clone().multiplyScalar(Math.cos(ang0)).addScaledVector(v, Math.sin(ang0));
      const n1 = u.clone().multiplyScalar(Math.cos(ang1)).addScaledVector(v, Math.sin(ang1));
      const p = [a.clone().addScaledVector(n0, radius), a.clone().addScaledVector(n1, radius), b.clone().addScaledVector(n1, radius), b.clone().addScaledVector(n0, radius)];
      const ds = [dist, dist, dist + len, dist + len];
      const nn = [n0, n1, n1, n0];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        positions.push(p[k].x, p[k].y, p[k].z);
        normals.push(nn[k].x, nn[k].y, nn[k].z);
        along.push(ds[k]);
      }
    }
    dist += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute("along", new THREE.Float32BufferAttribute(along, 1));
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uColor: { value: new THREE.Color(CONDUIT_COLOR[load]) }, uLive: { value: 0 }, uTime: { value: 0 } },
  });
  const mesh = new THREE.Mesh(g, material);
  return { mesh, uniforms: material.uniforms as { uLive: { value: number }; uTime: { value: number } } };
}
