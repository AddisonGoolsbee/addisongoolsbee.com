import * as THREE from "three";
import { languageColor, rgbOf } from "./colors";
import type { Projects } from "./data";
import { angles, direction, hashString, lonOf, mulberry32, SEAM, type Layout } from "./layout";
import type { Rig } from "./rig";
import * as glsl from "./shaders";
import type { Timeline } from "./timeline";

export const R = 100;
const DUST_CAP = 420;

export interface View {
  x: number;
  y: number;
  depth: number;
  front: boolean;
}

export interface Scene {
  commitAt(x: number, y: number, radius: number, time: number): number;
  hitShell(x: number, y: number): { lon: number; lat: number };
  project(x: number, y: number, z: number, out: View): View;
  render(rig: Rig, frame: Frame): void;
  resize(width: number, height: number, dpr: number): void;
  vfov(): number;
  dispose(): void;
  positions: Float32Array;
  commitRefs: { repo: number; index: number; time: number }[];
}

export interface Frame {
  time: number;
  flare: number;
  clock: number;
  front: number;
  frontAlpha: number;
  emphasis: Float32Array;
  offsetX: number;
  offsetY: number;
}

function densityTexture(projects: Projects, timeline: Timeline) {
  const W = 256;
  const data = new Float32Array(W);
  for (const c of projects.commits) {
    const p = timeline.warp(timeline.toU(c.time));
    data[Math.min(W - 1, Math.floor(p * W))] += 1 + Math.log2(1 + c.files) * 0.3;
  }
  const blurred = new Float32Array(W);
  for (let i = 0; i < W; i++) {
    let s = 0;
    for (let k = -5; k <= 5; k++) s += (data[Math.min(W - 1, Math.max(0, i + k))] ?? 0) * Math.exp(-(k * k) / 8);
    blurred[i] = s;
  }
  const max = Math.max(...blurred);
  const bytes = new Uint8Array(W * 4);
  blurred.forEach((v, i) => {
    bytes[i * 4] = Math.round(Math.sqrt(v / max) * 255);
    bytes[i * 4 + 3] = 255;
  });
  const tex = new THREE.DataTexture(bytes, W, 1, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

const material = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, number>) =>
  new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    defines,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });

export function createScene(canvas: HTMLCanvasElement, projects: Projects, timeline: Timeline, layout: Layout): Scene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
  renderer.setClearColor(0x05070f, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.5, R * 3);
  const repoCount = projects.repos.length;
  const defines = { REPOS: repoCount };

  const shared = {
    uTime: { value: 1 },
    uFlare: { value: 0 },
    uClock: { value: 0 },
    uScale: { value: 1 },
    uEmph: { value: new Float32Array(repoCount).fill(1) },
  };

  const commitRefs = projects.commits.map((c) => ({ repo: c.repo, index: c.index, time: timeline.toU(c.time) }));
  const n = commitRefs.length;
  const positions = new Float32Array(n * 3);
  const cTime = new Float32Array(n);
  const cSize = new Float32Array(n);
  const cColor = new Float32Array(n * 3);
  const cRepo = new Float32Array(n);
  const cSeed = new Float32Array(n);
  const globalIndex = projects.repos.map((r) => new Int32Array(r.commits.length));
  const v = [0, 0, 0];
  projects.commits.forEach((c, i) => {
    const place = layout.placed[c.repo][c.index];
    direction(place.lon, place.lat, v);
    positions.set([v[0] * R * place.depth, v[1] * R * place.depth, v[2] * R * place.depth], i * 3);
    cTime[i] = commitRefs[i].time;
    cSize[i] = 0.42 + 0.24 * Math.log2(1 + c.files);
    cColor.set(rgbOf(languageColor(c.language || projects.repos[c.repo].language)), i * 3);
    cRepo[i] = c.repo;
    cSeed[i] = (hashString(c.subject + i) % 1000) / 1000;
    globalIndex[c.repo][c.index] = i;
  });

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.ShaderMaterial[] = [];
  const add = (geo: THREE.BufferGeometry, mat: THREE.ShaderMaterial, kind: "points" | "lines" | "mesh", order: number) => {
    geometries.push(geo);
    materials.push(mat);
    const obj = kind === "points" ? new THREE.Points(geo, mat) : kind === "lines" ? new THREE.LineSegments(geo, mat) : new THREE.Mesh(geo, mat);
    obj.frustumCulled = false;
    obj.renderOrder = order;
    scene.add(obj);
  };

  const attr = (geo: THREE.BufferGeometry, name: string, data: Float32Array, size: number) =>
    geo.setAttribute(name, new THREE.BufferAttribute(data, size));

  const commitGeo = new THREE.BufferGeometry();
  attr(commitGeo, "position", positions, 3);
  attr(commitGeo, "aTime", cTime, 1);
  attr(commitGeo, "aSize", cSize, 1);
  attr(commitGeo, "aColor", cColor, 3);
  attr(commitGeo, "aRepo", cRepo, 1);
  attr(commitGeo, "aSeed", cSeed, 1);

  const rand = mulberry32(0x9e3779b9);
  const dust: number[][] = [[], [], [], [], [], []];
  projects.commits.forEach((c, i) => {
    const place = layout.placed[c.repo][c.index];
    const count = Math.min(c.files, DUST_CAP);
    const spread = 0.004 + 0.0026 * Math.sqrt(count);
    for (let k = 0; k < count; k++) {
      const a = rand() * Math.PI * 2;
      const r = spread * Math.sqrt(rand());
      direction(place.lon + (Math.cos(a) * r) / Math.cos(place.lat), place.lat + Math.sin(a) * r, v);
      const depth = place.depth - rand() * 0.012 * (1 + r * 30);
      dust[0].push(v[0] * R * depth, v[1] * R * depth, v[2] * R * depth);
      dust[1].push(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      dust[2].push(cTime[i] + rand() * 0.0008);
      dust[3].push(cColor[i * 3], cColor[i * 3 + 1], cColor[i * 3 + 2]);
      dust[4].push(c.repo);
      dust[5].push(rand());
    }
  });
  const dustGeo = new THREE.BufferGeometry();
  attr(dustGeo, "position", new Float32Array(dust[0]), 3);
  attr(dustGeo, "aOrigin", new Float32Array(dust[1]), 3);
  attr(dustGeo, "aTime", new Float32Array(dust[2]), 1);
  attr(dustGeo, "aColor", new Float32Array(dust[3]), 3);
  attr(dustGeo, "aRepo", new Float32Array(dust[4]), 1);
  attr(dustGeo, "aSeed", new Float32Array(dust[5]), 1);

  const line: number[][] = [[], [], [], [], [], [], []];
  projects.repos.forEach((repo) => {
    const ids = globalIndex[repo.index];
    const color = rgbOf(languageColor(repo.language));
    const links = layout.links[repo.index];
    for (let k = 1; k < ids.length; k++) {
      const a = ids[links[k]];
      const b = ids[k];
      const pa = [positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2]];
      const pb = [positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2]];
      const length = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]) / R;
      const fade = Math.min(1, Math.max(0, (0.2 - length) / 0.12));
      if (fade <= 0) continue;
      line[0].push(...pa, ...pb);
      line[1].push(...pa, ...pa);
      line[2].push(cTime[b], cTime[b]);
      line[3].push(0, 1);
      line[4].push(fade, fade);
      line[5].push(repo.index, repo.index);
      line[6].push(...color, ...color);
    }
  });
  const lineGeo = new THREE.BufferGeometry();
  attr(lineGeo, "position", new Float32Array(line[0]), 3);
  attr(lineGeo, "aFrom", new Float32Array(line[1]), 3);
  attr(lineGeo, "aTime", new Float32Array(line[2]), 1);
  attr(lineGeo, "aEnd", new Float32Array(line[3]), 1);
  attr(lineGeo, "aFade", new Float32Array(line[4]), 1);
  attr(lineGeo, "aRepo", new Float32Array(line[5]), 1);
  attr(lineGeo, "aColor", new Float32Array(line[6]), 3);

  const blobGeo = new THREE.InstancedBufferGeometry();
  blobGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  blobGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const blobs = layout.blobs;
  const inst = (name: string, data: number[], size: number) =>
    blobGeo.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(data), size));
  inst("aCenter", blobs.flatMap((b) => direction(b.lon, b.lat).map((x) => x * R * 0.985)), 3);
  inst("aSize", blobs.map((b) => b.size * R), 1);
  inst("aColor", blobs.flatMap((b) => rgbOf(languageColor(projects.repos[b.repo].language))), 3);
  inst("aRepo", blobs.map((b) => b.repo), 1);
  inst("aSpan", blobs.flatMap((b) => [b.u0, b.u1, b.weight]), 3);
  blobGeo.instanceCount = blobs.length;

  const starCount = 2600;
  const starPos = new Float32Array(starCount * 3);
  const starSize = new Float32Array(starCount);
  const starSeed = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    const y = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - y * y);
    starPos.set([Math.cos(a) * s * R * 0.995, y * R * 0.995, Math.sin(a) * s * R * 0.995], i * 3);
    starSize[i] = 0.12 + rand() ** 5 * 0.35;
    starSeed[i] = rand();
  }
  const starGeo = new THREE.BufferGeometry();
  attr(starGeo, "position", starPos, 3);
  attr(starGeo, "aSize", starSize, 1);
  attr(starGeo, "aSeed", starSeed, 1);

  const shellUniforms = {
    uYears: { value: timeline.years.map((y) => lonOf(timeline.warp(y.u))) },
    uFront: { value: 0 },
    uFrontAlpha: { value: 0 },
    uReveal: { value: 1 },
    uDensity: { value: densityTexture(projects, timeline) },
    uSeam: { value: SEAM },
  };
  const shellMat = new THREE.ShaderMaterial({
    vertexShader: glsl.shellVertex,
    fragmentShader: glsl.shellFragment,
    uniforms: shellUniforms,
    defines: { YEARS: timeline.years.length },
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
  });
  add(new THREE.SphereGeometry(R, 96, 64), shellMat, "mesh", 0);
  add(starGeo, material(glsl.starVertex, glsl.starFragment, { uClock: shared.uClock, uScale: shared.uScale }, {}), "points", 1);
  add(blobGeo, material(glsl.blobVertex, glsl.blobFragment, shared, defines), "mesh", 2);
  add(lineGeo, material(glsl.lineVertex, glsl.lineFragment, shared, defines), "lines", 3);
  add(dustGeo, material(glsl.dustVertex, glsl.dustFragment, shared, defines), "points", 4);
  add(commitGeo, material(glsl.commitVertex, glsl.commitFragment, shared, defines), "points", 5);

  let width = 1;
  let height = 1;
  let dpr = 1;
  const forward = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const origin = new THREE.Vector3();

  const place = (rig: Rig) => {
    direction(rig.yaw, rig.pitch, v);
    forward.set(v[0], v[1], v[2]);
    camera.position.copy(forward).multiplyScalar(rig.dist * R);
    camera.up.set(0, 1, 0);
    camera.lookAt(tmp.copy(camera.position).add(forward));
    camera.updateMatrixWorld();
  };

  const vfov = () => {
    const aspect = width / height;
    const h = (60 * Math.PI) / 180;
    return Math.min((100 * Math.PI) / 180, Math.max((58 * Math.PI) / 180, 2 * Math.atan(Math.tan(h / 2) / Math.min(1, aspect * 1.15))));
  };

  const ray = (x: number, y: number) => {
    tmp.set((x / width) * 2 - 1, -(y / height) * 2 + 1, 0.5).unproject(camera);
    origin.copy(camera.position);
    return tmp.sub(origin).normalize();
  };

  return {
    positions,
    commitRefs,
    vfov,
    resize(w, h, ratio) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      dpr = ratio;
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = (vfov() * 180) / Math.PI;
      camera.updateProjectionMatrix();
      shared.uScale.value = (height * dpr) / (2 * Math.tan(vfov() / 2));
    },
    render(rig, frame) {
      shared.uTime.value = frame.time;
      shared.uFlare.value = frame.flare;
      shared.uClock.value = frame.clock;
      shared.uEmph.value.set(frame.emphasis);
      shellUniforms.uFront.value = frame.front;
      shellUniforms.uFrontAlpha.value = frame.frontAlpha;
      shellUniforms.uReveal.value = timeline.warp(frame.time) + (frame.time >= 1 ? 1 : 0);
      if (frame.offsetX || frame.offsetY) camera.setViewOffset(width, height, frame.offsetX, frame.offsetY, width, height);
      else camera.clearViewOffset();
      place(rig);
      renderer.render(scene, camera);
    },
    project(x, y, z, out) {
      tmp.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
      out.depth = -tmp.z;
      out.front = tmp.z < 0;
      tmp.applyMatrix4(camera.projectionMatrix);
      out.x = (tmp.x * 0.5 + 0.5) * width;
      out.y = (-tmp.y * 0.5 + 0.5) * height;
      return out;
    },
    hitShell(x, y) {
      const d = ray(x, y);
      const b = origin.dot(d);
      const c = origin.lengthSq() - (R * 0.97) ** 2;
      const t = -b + Math.sqrt(b * b - c);
      return angles(origin.x + d.x * t, origin.y + d.y * t, origin.z + d.z * t);
    },
    commitAt(x, y, radius, time) {
      const view: View = { x: 0, y: 0, depth: 0, front: false };
      let best = -1;
      let bestD = radius * radius;
      for (let i = 0; i < n; i++) {
        if (commitRefs[i].time > time) continue;
        this.project(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2], view);
        if (!view.front) continue;
        const d = (view.x - x) ** 2 + (view.y - y) ** 2;
        if (d < bestD) [best, bestD] = [i, d];
      }
      return best;
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      shellUniforms.uDensity.value.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
