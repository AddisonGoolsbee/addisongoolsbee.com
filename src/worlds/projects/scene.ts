import * as THREE from "three";
import { createRenderer, hash, stars } from "../../engine/style";
import { direction, GAP_LAT, GAP_LON, R, type Grid } from "./sphere";

export const GAP = direction(GAP_LON, GAP_LAT).map((x) => x * R);

export type Box = [number, number, number, number];

export interface View {
  yaw: number;
  pitch: number;
  fov: number;
  offsetX: number;
  offsetY: number;
}

export interface TileLook {
  scale: number;
  lift: number;
  glow: number;
  dim: number;
}

export interface Scene {
  readonly count: number;
  render(view: View): void;
  resize(width: number, height: number, dpr: number): void;
  pick(x: number, y: number): number;
  box(index: number): Box | null;
  onScreen(index: number, out: { x: number; y: number; size: number; front: boolean }): void;
  project(point: number[], out: { x: number; y: number; front: boolean }): void;
  style(index: number, look: TileLook): void;
  setPicture(index: number, texture: THREE.Texture | null, aspect: number): void;
  setFrame(index: number, color: string): void;
  dispose(): void;
}

const BORDER = 0.07;
const RELEASE_MS = 1200;
const SPACE = new THREE.Color("#05070f");

function patch(w: number, h: number, radius: number) {
  const g = new THREE.PlaneGeometry(1, 1, 10, 6);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const p = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    direction(pos.getX(i) * w, pos.getY(i) * h, p);
    pos.setXYZ(i, p[0] * radius, p[1] * radius, p[2] * radius);
  }
  g.computeBoundingSphere();
  return g;
}

function shell() {
  const g = new THREE.IcosahedronGeometry(R * 1.3, 3);
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const a = new THREE.Color("#0a0e1f");
  const b = new THREE.Color("#18204a");
  const c = new THREE.Color();
  for (let f = 0; f < pos.count; f += 3) {
    const t = hash(Math.round(pos.getX(f) * 10), Math.round(pos.getY(f) * 10), Math.round(pos.getZ(f) * 10));
    c.copy(a).lerp(b, t * t);
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (f + k) * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
}

function mark() {
  const around = (angle: number, radius: number) =>
    direction(GAP_LON + (Math.cos(angle) * radius) / Math.cos(GAP_LAT), GAP_LAT + Math.sin(angle) * radius).map((x) => x * R * 1.1);
  const group = new THREE.Group();
  const dots = new THREE.BufferGeometry();
  dots.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        [0.15, 0.04],
        [1.75, 0.046],
        [3.05, 0.036],
        [4.6, 0.043],
      ].flatMap(([a, r]) => around(a, r)),
      3,
    ),
  );
  group.add(new THREE.Points(dots, new THREE.PointsMaterial({ color: "#e8edff", size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.7 })));
  const ring = new THREE.BufferGeometry();
  ring.setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: 48 }, (_, i) => around((i / 48) * Math.PI * 2, 0.025)).flat(), 3));
  group.add(new THREE.LineLoop(ring, new THREE.LineBasicMaterial({ color: "#e8edff", transparent: true, opacity: 0.12 })));
  return group;
}

export function createScene(canvas: HTMLCanvasElement, grid: Grid): Scene {
  const renderer = createRenderer(canvas);
  renderer.setClearColor(SPACE, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 1, R * 4);
  camera.rotation.order = "YXZ";
  const backdrop = shell();
  const sky = stars(900, R * 1.22, 7);
  scene.add(backdrop, sky, mark());

  const pictureGeo = patch(grid.w, grid.h, R);
  const frameGeo = patch(grid.w + grid.h * BORDER * 2, grid.h * (1 + BORDER * 2), R * 1.004);
  const blank = new THREE.Color("#121838");
  const tiles = grid.slots.map((slot) => {
    const group = new THREE.Group();
    group.rotation.set(slot.lat, -slot.lon, 0, "YXZ");
    const frameMat = new THREE.MeshBasicMaterial({ color: "#303f6f" });
    const pictureMat = new THREE.MeshBasicMaterial({ color: blank });
    group.add(new THREE.Mesh(frameGeo, frameMat), new THREE.Mesh(pictureGeo, pictureMat));
    group.updateMatrixWorld(true);
    scene.add(group);
    const inverse = group.quaternion.clone().invert();
    return { group, frameMat, pictureMat, inverse, base: new THREE.Color("#303f6f"), texture: null as THREE.Texture | null, light: 1 };
  });

  const ray = new THREE.Vector3();
  const v = new THREE.Vector3();
  const gold = new THREE.Color("#ffcf3f");
  const white = new THREE.Color(1, 1, 1);
  let width = 1;
  let height = 1;

  const toScreen = (x: number, y: number, z: number, out: { x: number; y: number; front: boolean }) => {
    v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    out.front = v.z < 0;
    v.applyMatrix4(camera.projectionMatrix);
    out.x = ((v.x + 1) / 2) * width;
    out.y = ((1 - v.y) / 2) * height;
  };

  const corner = [0, 0, 0];
  const cornerView = { x: 0, y: 0, front: false };

  return {
    count: tiles.length,
    render(view) {
      camera.rotation.set(view.pitch, -view.yaw, 0, "YXZ");
      if (camera.fov !== view.fov) {
        camera.fov = view.fov;
        camera.updateProjectionMatrix();
      }
      if (view.offsetX || view.offsetY) camera.setViewOffset(width, height, -view.offsetX, -view.offsetY, width, height);
      else camera.clearViewOffset();
      camera.updateMatrixWorld();
      renderer.render(scene, camera);
    },
    resize(w, h, dpr) {
      width = w;
      height = h;
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    pick(x, y) {
      ray.set((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(camera).normalize();
      let best = -1;
      let lift = -Infinity;
      tiles.forEach((t, i) => {
        v.copy(ray).applyQuaternion(t.inverse);
        if (v.z >= 0) return;
        const s = t.group.scale;
        const lon = Math.atan2(v.x, -v.z);
        const lat = Math.asin(v.y);
        if (Math.abs(lon) < (grid.w / 2 + grid.h * BORDER) * s.x && Math.abs(lat) < grid.h * (0.5 + BORDER) * s.y && -s.z > lift) {
          best = i;
          lift = -s.z;
        }
      });
      return best;
    },
    box(index) {
      const t = tiles[index];
      if (!t) return null;
      const s = t.group.scale;
      const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
      for (const [cx, cy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
        [0, 1],
        [0, -1],
      ]) {
        direction(((cx * grid.w) / 2) * s.x, ((cy * grid.h) / 2) * s.y, corner);
        v.set(corner[0] * R * s.z, corner[1] * R * s.z, corner[2] * R * s.z).applyQuaternion(t.group.quaternion);
        toScreen(v.x, v.y, v.z, cornerView);
        if (!cornerView.front) return null;
        b[0] = Math.min(b[0], cornerView.x);
        b[1] = Math.min(b[1], cornerView.y);
        b[2] = Math.max(b[2], cornerView.x);
        b[3] = Math.max(b[3], cornerView.y);
      }
      return b;
    },
    onScreen(index, out) {
      const slot = grid.slots[index];
      direction(slot.lon, slot.lat, corner);
      toScreen(corner[0] * R, corner[1] * R, corner[2] * R, out);
      out.size = (grid.w / ((camera.fov * Math.PI) / 180)) * height * tiles[index].group.scale.x;
    },
    project(point, out) {
      toScreen(point[0], point[1], point[2], out);
    },
    style(index, look) {
      const t = tiles[index];
      t.group.scale.set(look.scale, look.scale, 1 - look.lift * 0.04);
      const light = 1 - 0.68 * look.dim;
      t.frameMat.color.copy(t.base).lerp(gold, look.glow).multiplyScalar(light);
      t.pictureMat.color.copy(t.texture ? white : blank).multiplyScalar(light);
      t.light = light;
      t.group.visible = look.scale > 0.002;
    },
    setPicture(index, texture, aspect) {
      const t = tiles[index];
      if (texture) {
        const tileAspect = grid.w / grid.h;
        texture.repeat.set(Math.min(1, tileAspect / aspect), Math.min(1, aspect / tileAspect));
        texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2);
      }
      t.pictureMat.map = texture;
      t.pictureMat.color.copy(texture ? white : blank).multiplyScalar(t.light);
      t.pictureMat.needsUpdate = true;
      t.texture = texture;
    },
    setFrame(index, color) {
      tiles[index].base.set(color);
      tiles[index].frameMat.color.set(color);
    },
    dispose() {
      for (const t of tiles) {
        t.frameMat.dispose();
        t.pictureMat.dispose();
      }
      pictureGeo.dispose();
      frameGeo.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry && m.geometry !== pictureGeo && m.geometry !== frameGeo) m.geometry.dispose();
        if (m.material && !Array.isArray(m.material) && !tiles.some((t) => t.frameMat === m.material || t.pictureMat === m.material)) m.material.dispose();
      });
      renderer.dispose();
      setTimeout(() => renderer.forceContextLoss(), RELEASE_MS);
    },
  };
}
