import { BackSide, BufferAttribute, BufferGeometry, Color, FrontSide, Group, Matrix3, Matrix4, Mesh, ShaderMaterial, SRGBColorSpace, Vector3, type Material, type Object3D } from "three";
import { rgb } from "../../palette";
import type { Mesh as RockMesh } from "../moon/mesh";

const VERT = `
attribute vec3 hull;
uniform float u_hull;
varying vec3 v_normal;
varying vec3 v_color;
void main() {
  v_normal = normalize(normalMatrix * normal);
  #ifdef USE_COLOR
  v_color = color;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position + hull * u_hull, 1.0);
}`;

const FILL = `
uniform vec3 u_tint;
uniform float u_useTint;
varying vec3 v_normal;
varying vec3 v_color;
void main() {
  vec3 l = normalize(vec3(-0.55, 0.6, 0.6));
  float u = dot(normalize(v_normal), l) * 0.5 + 0.5;
  float tone = u < 0.5 ? 0.12 : u < 0.625 ? 0.5 : u < 0.75 ? 0.78 : 1.0;
  vec3 light = vec3(1.0, 0.953, 0.863) * tone * 0.7 + vec3(0.706, 0.753, 1.0) * 0.42;
  vec3 base = u_useTint > 0.5 ? u_tint : v_color;
  gl_FragColor = vec4(min(base * light, vec3(1.0)), 1.0);
}`;

const INK = `
uniform vec3 u_ink;
void main() { gl_FragColor = vec4(u_ink, 1.0); }`;

export const OUTLINE_PX = 3;

export function rockGeometry(mesh: RockMesh) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(mesh.positions, 3));
  g.setAttribute("normal", new BufferAttribute(mesh.normals, 3));
  g.setAttribute("color", new BufferAttribute(mesh.colors, 3));
  g.setAttribute("hull", new BufferAttribute(mesh.hull, 3));
  return g;
}

export function mitredHull(g: BufferGeometry) {
  const geo = g.index ? g.toNonIndexed() : g;
  if (!geo.getAttribute("normal")) geo.computeVertexNormals();
  const pos = geo.getAttribute("position");
  const nor = geo.getAttribute("normal");
  const key = (i: number) => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
  const groups = new Map<string, number[][]>();
  for (let i = 0; i < pos.count; i++) {
    const n = [nor.getX(i), nor.getY(i), nor.getZ(i)];
    const list = groups.get(key(i)) ?? [];
    if (!list.some((m) => m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.999)) list.push(n);
    groups.set(key(i), list);
  }
  const dirs = new Map<string, number[]>();
  for (const [k, ns] of groups) {
    const s = ns.reduce((a, n) => [a[0] + n[0], a[1] + n[1], a[2] + n[2]], [0, 0, 0]);
    const len = Math.hypot(s[0], s[1], s[2]) || 1;
    const avg = s.map((c) => c / len);
    const lean = Math.min(...ns.map((n) => n[0] * avg[0] + n[1] * avg[1] + n[2] * avg[2]));
    const k2 = Math.min(3.5, 1 / Math.max(lean, 1 / 3.5));
    dirs.set(k, avg.map((c) => c * k2));
  }
  const hull = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) hull.set(dirs.get(key(i))!, i * 3);
  geo.setAttribute("hull", new BufferAttribute(hull, 3));
  return geo;
}

function place(geo: BufferGeometry, matrix: Matrix4) {
  geo.applyMatrix4(matrix);
  const turn = new Matrix3().getNormalMatrix(matrix);
  const hull = geo.getAttribute("hull") as BufferAttribute;
  const v = new Vector3();
  for (let i = 0; i < hull.count; i++) {
    v.fromBufferAttribute(hull, i);
    const len = v.length();
    v.applyMatrix3(turn).setLength(len);
    hull.setXYZ(i, v.x, v.y, v.z);
  }
}

const tintOf = (m: Material | Material[]) => {
  const c = (Array.isArray(m) ? m[0] : m) as Material & { color?: Color };
  if (!c.color) throw new Error("juggle skin mesh has neither a color attribute nor a material colour");
  const out = { r: 0, g: 0, b: 0 };
  c.color.getRGB(out, SRGBColorSpace);
  return [out.r, out.g, out.b] as const;
};

export interface Look {
  root: Group;
  setScale(px: number): void;
  dispose(): void;
}

export function dress(object: Object3D): Look {
  const meshes: Mesh[] = [];
  object.updateMatrixWorld(true);
  object.traverse((o) => {
    if ((o as Mesh).isMesh) meshes.push(o as Mesh);
  });
  const root = new Group();
  const inks: ShaderMaterial[] = [];
  const owned: { dispose(): void }[] = [];
  const ink = rgb("ink");
  for (const m of meshes) {
    const copy = m.geometry.clone();
    const geo = copy.getAttribute("hull") && !copy.index ? copy : mitredHull(copy);
    place(geo, m.matrixWorld);
    const colored = !!geo.getAttribute("color");
    const tint = colored ? [1, 1, 1] : tintOf(m.material);
    const fill = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FILL,
      vertexColors: colored,
      side: FrontSide,
      uniforms: { u_hull: { value: 0 }, u_tint: { value: tint }, u_useTint: { value: colored ? 0 : 1 } },
    });
    const line = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: INK,
      side: BackSide,
      uniforms: { u_hull: { value: 0 }, u_ink: { value: ink } },
    });
    inks.push(line);
    root.add(new Mesh(geo, line), new Mesh(geo, fill));
    owned.push(geo, fill, line);
  }
  for (const m of meshes) {
    m.geometry.dispose();
    for (const mat of [m.material].flat()) mat.dispose();
  }
  return {
    root,
    setScale(px) {
      root.scale.setScalar(px);
      for (const l of inks) l.uniforms.u_hull.value = OUTLINE_PX / px;
    },
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
