import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  RedFormat,
  SRGBColorSpace,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
  type Material,
  type Scene,
} from "three";
import { palette, type PaletteName } from "../../palette";
import { viewFov, widenFov } from "../view";

export const color = (name: PaletteName | string) => new Color(name in palette ? palette[name as PaletteName] : name);

export const SUN = new Vector3(-0.75, 0.5, 0.45).normalize();

let ramp: DataTexture | null = null;

function toonRamp() {
  if (ramp) return ramp;
  ramp = new DataTexture(new Uint8Array([31, 128, 199, 255]), 4, 1, RedFormat);
  ramp.minFilter = ramp.magFilter = NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}

export function toon(tint: PaletteName | string | Color = "#ffffff", o: { vertexColors?: boolean; emissive?: string; transparent?: boolean } = {}) {
  return new MeshToonMaterial({
    color: tint instanceof Color ? tint : color(tint),
    gradientMap: toonRamp(),
    vertexColors: !!o.vertexColors,
    ...(o.emissive && { emissive: color(o.emissive) }),
    transparent: !!o.transparent,
  });
}

export function faceted(geometry: BufferGeometry) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  flat.computeVertexNormals();
  return flat;
}

export function hash(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

export function paint(geometry: BufferGeometry, tint: PaletteName | string | Color, jitter = 0.06, shade?: (center: Vector3) => Color | null) {
  const steps = painting(geometry, tint, jitter, shade, Infinity);
  for (let r = steps.next(); ; r = steps.next()) if (r.done) return r.value;
}

export function* painting(geometry: BufferGeometry, tint: PaletteName | string | Color, jitter = 0.06, shade?: (center: Vector3) => Color | null, faces = 1500) {
  const pos = geometry.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const base = tint instanceof Color ? tint : color(tint);
  const c = new Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    if (i && (i / 3) % faces === 0) yield;
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(new Vector3(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)));
    c.divideScalar(3);
    const face = shade?.(c) ?? base;
    const j = 1 - jitter + 2 * jitter * hash(c.x * 7.1, c.y * 7.3, c.z * 7.7);
    for (let k = 0; k < 3 && i + k < pos.count; k++) colors.set([face.r * j, face.g * j, face.b * j], (i + k) * 3);
  }
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  return geometry;
}

export function rock(radius: number, seed: number, detail = 1, bumps = 0.22, squash = 0.82) {
  const g = new IcosahedronGeometry(1, detail);
  const pos = g.getAttribute("position");
  const v = new Vector3();
  const cache = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    const key = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
    let r = cache.get(key);
    if (r === undefined) {
      r = radius * (1 + bumps * (hash(v.x + seed, v.y * 1.3 + seed, v.z - seed) - 0.5));
      cache.set(key, r);
    }
    v.setLength(r);
    pos.setXYZ(i, v.x, v.y * squash, v.z);
  }
  return faceted(g);
}

const OUTLINE_VERT = `
uniform float uWidth;
attribute vec3 hullNormal;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * hullNormal);
  vec4 view = viewMatrix * world;
  float px = uWidth * max(1.0, -view.z * 0.14);
  world.xyz += n * px;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const OUTLINE_FRAG = `
uniform vec3 uColor;
uniform float uOpacity;
void main() {
  gl_FragColor = vec4(uColor, uOpacity);
  #include <colorspace_fragment>
}`;

let inkMaterial: Material | null = null;

function outlineMaterial() {
  inkMaterial ??= new ShaderMaterial({
    uniforms: { uWidth: { value: 0.012 }, uColor: { value: color("ink") }, uOpacity: { value: 1 } },
    vertexShader: OUTLINE_VERT,
    fragmentShader: OUTLINE_FRAG,
    side: BackSide,
  });
  return inkMaterial;
}

export function withOutline(mesh: Mesh) {
  const geometry = mesh.geometry;
  if (!geometry.getAttribute("hullNormal")) {
    const pos = geometry.getAttribute("position");
    const nor = geometry.getAttribute("normal");
    const sums = new Map<string, Vector3>();
    const key = (i: number) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
    for (let i = 0; i < pos.count; i++) {
      const k = key(i);
      const s = sums.get(k) ?? new Vector3();
      s.add(new Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)));
      sums.set(k, s);
    }
    const hull = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const s = sums.get(key(i))!.clone().normalize();
      hull.set([s.x, s.y, s.z], i * 3);
    }
    geometry.setAttribute("hullNormal", new BufferAttribute(hull, 3));
  }
  const ink = new Mesh(geometry, outlineMaterial());
  ink.raycast = () => {};
  ink.name = "outline";
  mesh.add(ink);
  return mesh;
}

export function moonlight(scene: Scene, o: { sun?: number; sky?: number } = {}) {
  const group = new Group();
  const sun = new DirectionalLight(new Color(1, 0.953, 0.863), o.sun ?? 2.3);
  sun.position.copy(SUN).multiplyScalar(30);
  const sky = new HemisphereLight(new Color(0.62, 0.68, 1), color("night"), o.sky ?? 1.5);
  group.add(sun, sky);
  scene.add(group);
  return group;
}

export function stars(count: number, radius: number, seed = 1) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = hash(i, seed, 1) * 2 - 1;
    const t = hash(seed, i, 2) * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    pos.set([Math.cos(t) * r * radius, u * radius, Math.sin(t) * r * radius], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  return new Points(g, new PointsMaterial({ color: color("starlight"), size: 1.6, sizeAttenuation: false }));
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(color("space"), 1);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  return renderer;
}

export function fit(renderer: WebGLRenderer, camera: PerspectiveCamera, el: HTMLElement, fov?: number) {
  const w = Math.max(1, el.clientWidth);
  const h = Math.max(1, el.clientHeight);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = fov === undefined ? viewFov(camera.aspect) : widenFov(fov, camera.aspect);
  camera.updateProjectionMatrix();
}

export function fader(root: Object3D) {
  const own = new Map<Material, Material>();
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.material || Array.isArray(m.material)) return;
    let mine = own.get(m.material);
    if (!mine) own.set(m.material, (mine = m.material.clone()));
    m.material = mine;
  });
  const parts = [...own.values()].map((m) => ({ m, opacity: m.opacity, transparent: m.transparent, uniform: (m as ShaderMaterial).uniforms?.uOpacity }));
  let level = 1;
  return {
    get opacity() {
      return level;
    },
    set(opacity: number) {
      if (opacity === level) return;
      level = opacity;
      for (const p of parts) {
        const transparent = p.transparent || opacity < 1;
        if (p.m.transparent !== transparent) {
          p.m.transparent = transparent;
          p.m.needsUpdate = true;
        }
        if (p.uniform) p.uniform.value = opacity;
        else p.m.opacity = p.opacity * opacity;
      }
    },
  };
}

export function disposeTree(root: Object3D) {
  root.traverse((o) => {
    const m = o as Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      if (mat === inkMaterial) continue;
      for (const v of Object.values(mat)) if (v && typeof v === "object" && "isTexture" in v && v !== ramp) (v as DataTexture).dispose();
      mat.dispose();
    }
  });
}

export function disposeShared() {
  inkMaterial?.dispose();
  inkMaterial = null;
  ramp?.dispose();
  ramp = null;
}
