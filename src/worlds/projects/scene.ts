import * as THREE from "three";
import { createRenderer, hash, stars } from "../../engine/style";
import { palette } from "../../palette";
import type { Cell } from "./captions";
import { BORDER, direction, R, type Layout, type Row } from "./sphere";

export type Box = [number, number, number, number];

export const PORT = 0.2;
export const NEST = 10;
const PORT_RIM = 0.045;

export const BAND = 0.2;
const SEAT = 1 - 1 / NEST;
const UP = new THREE.Vector3(0, 1, 0);

export type Seat = "home" | "gap";

export interface Pose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  fov: number;
  offsetX: number;
  offsetY: number;
}

export interface Nest {
  parent: Seat | null;
  child: Seat | null;
  grandchild: Seat | null;
  reveal: number;
}

export interface TileLook {
  scale: number;
  lift: number;
  glow: number;
  dim: number;
}

export interface Scene {
  readonly count: number;
  render(pose: Pose, nest: Nest): void;
  resize(width: number, height: number, dpr: number): void;
  pick(x: number, y: number): number;
  pickPort(x: number, y: number): boolean;
  box(index: number): Box | null;
  onScreen(index: number, out: { x: number; y: number; size: number; front: boolean }): void;
  project(point: number[], out: { x: number; y: number; front: boolean }): void;
  ball(which: Seat | null, out: { x: number; y: number; r: number; front: boolean }): void;
  quad(index: number, x0: number, x1: number, y0: number, y1: number, out: number[]): boolean;
  shine(lon: number | null): void;
  style(index: number, look: TileLook): void;
  setPicture(index: number, texture: THREE.Texture | null): void;
  upload(texture: THREE.Texture): void;
  setFrame(index: number, color: string): void;
  seat(which: Seat): { dir: THREE.Vector3; turn: THREE.Quaternion; lon: number; lat: number };
  dispose(): void;
}

function patch(w: number, h: number, radius: number, lat0 = -0.5, lat1 = 0.5) {
  const g = new THREE.PlaneGeometry(1, 1, 10, 4);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const p = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    const y = lat0 + (pos.getY(i) + 0.5) * (lat1 - lat0);
    direction(pos.getX(i) * w, y * h, p);
    pos.setXYZ(i, p[0] * radius, p[1] * radius, p[2] * radius);
  }
  g.computeBoundingSphere();
  return g;
}

function cap(from: number, to: number, radius: number, down = false) {
  const g = new THREE.RingGeometry(from, to, 48, 1);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const a = Math.hypot(x, y);
    const t = Math.atan2(y, x);
    const s = Math.sin(a) * radius;
    pos.setXYZ(i, Math.cos(t) * s, (down ? -1 : 1) * Math.cos(a) * radius, Math.sin(t) * s);
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function shell() {
  const src = new THREE.IcosahedronGeometry(R * 1.3, 3);
  const pos = src.getAttribute("position");
  const kept: number[] = [];
  const colors: number[] = [];
  const a = new THREE.Color(palette.abyss);
  const b = new THREE.Color(palette.night);
  const c = new THREE.Color();
  const v = new THREE.Vector3();
  for (let f = 0; f < pos.count; f += 3) {
    v.set(0, 0, 0);
    for (let k = 0; k < 3; k++) v.add(new THREE.Vector3(pos.getX(f + k), pos.getY(f + k), pos.getZ(f + k)));
    if (v.normalize().angleTo(UP) < PORT * 1.35) continue;
    const t = hash(Math.round(pos.getX(f) * 10), Math.round(pos.getY(f) * 10), Math.round(pos.getZ(f) * 10));
    c.copy(a).lerp(b, t * t);
    for (let k = 0; k < 3; k++) {
      kept.push(pos.getX(f + k), pos.getY(f + k), pos.getZ(f + k));
      colors.push(c.r, c.g, c.b);
    }
  }
  src.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(kept, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
}

function mark(lon: number, lat: number) {
  const around = (angle: number, radius: number) =>
    direction(lon + (Math.cos(angle) * radius) / Math.cos(lat), lat + Math.sin(angle) * radius).map((x) => x * R * 1.1);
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
  group.add(new THREE.Points(dots, new THREE.PointsMaterial({ color: palette.starlight, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.7 })));
  const ring = new THREE.BufferGeometry();
  ring.setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: 48 }, (_, i) => around((i / 48) * Math.PI * 2, 0.025)).flat(), 3));
  group.add(new THREE.LineLoop(ring, new THREE.LineBasicMaterial({ color: palette.starlight, transparent: true, opacity: 0.12 })));
  return group;
}

interface Shapes {
  picture: THREE.BufferGeometry;
  frame: THREE.BufferGeometry;
  band: THREE.BufferGeometry;
}

function shapes(row: Row): Shapes {
  return {
    picture: patch(row.w, row.h, R),
    frame: patch(row.w + row.h * BORDER * 2, row.h * (1 + BORDER * 2), R * 1.004),
    band: patch(row.w, row.h, R * 0.998, -0.5, -0.5 + BAND),
  };
}

function banded(band: THREE.BufferGeometry, cell: Cell) {
  const g = band.clone();
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, cell.u0 + uv.getX(i) * (cell.u1 - cell.u0), cell.v0 + uv.getY(i) * (cell.v1 - cell.v0));
  return g;
}

export function createScene(canvas: HTMLCanvasElement, layout: Layout, home: number, captions: { texture: THREE.Texture; cells: Cell[] }): Scene {
  const renderer = createRenderer(canvas);
  renderer.setClearColor(palette.space, 1);
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 1, R * 4);
  const backdrop = shell();
  const sky = stars(900, R * 1.22, 7);
  const gapMark = mark(layout.gap.lon, layout.gap.lat);
  const port = new THREE.Mesh(cap(PORT, PORT + PORT_RIM, R * 1.003), new THREE.MeshBasicMaterial({ color: palette.dusk, side: THREE.DoubleSide }));
  const hatch = new THREE.Group();
  hatch.add(
    new THREE.Mesh(cap(0.0001, PORT, R * 1.003, true), new THREE.MeshBasicMaterial({ color: palette.night, side: THREE.DoubleSide })),
    new THREE.Mesh(cap(PORT, PORT + PORT_RIM, R * 1.002, true), new THREE.MeshBasicMaterial({ color: palette.dusk, side: THREE.DoubleSide })),
  );
  const inner = [backdrop, sky, gapMark];
  scene.add(...inner, port, hatch);

  const rowShapes = layout.rows.map(shapes);
  const blank = new THREE.Color(palette.night);
  const bandMat = new THREE.MeshBasicMaterial({ map: captions.texture });
  const tiles = layout.slots.map((slot, i) => {
    const s = rowShapes[slot.row];
    const row = layout.rows[slot.row];
    const group = new THREE.Group();
    group.rotation.set(slot.lat, -slot.lon, 0, "YXZ");
    const frameMat = new THREE.MeshBasicMaterial({ color: palette.dusk, side: THREE.DoubleSide });
    const pictureMat = new THREE.MeshBasicMaterial({ color: blank });
    const band = new THREE.Mesh(banded(s.band, captions.cells[i]), bandMat);
    const picture = new THREE.Mesh(s.picture, pictureMat);
    group.add(new THREE.Mesh(s.frame, frameMat), picture, band);
    group.updateMatrixWorld(true);
    scene.add(group);
    const inverse = group.quaternion.clone().invert();
    const at = new THREE.Vector3(...direction(slot.lon, slot.lat));
    const from = (lon: number, lat: number) => at.angleTo(new THREE.Vector3(...direction(lon, lat))) / Math.PI;
    const far = { home: from(layout.slots[home].lon, layout.slots[home].lat), gap: from(layout.gap.lon, layout.gap.lat) };
    return { group, frameMat, pictureMat, picture, band, inverse, row, far, lon: slot.lon, shown: true, glow: 0, sheen: 0, base: new THREE.Color(palette.dusk), texture: null as THREE.Texture | null, light: 1 };
  });

  const seats = {} as Record<Seat, { dir: THREE.Vector3; turn: THREE.Quaternion; lon: number; lat: number }>;
  for (const [which, at] of [
    ["home", layout.slots[home]],
    ["gap", layout.gap],
  ] as const) {
    const dir = new THREE.Vector3(...direction(at.lon, at.lat));
    const up = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(at.lat, -at.lon, 0, "YXZ"));
    const basis = new THREE.Matrix4().makeBasis(dir.clone().cross(up), dir.clone().negate(), up.clone().negate());
    seats[which] = { dir, turn: new THREE.Quaternion().setFromRotationMatrix(basis), lon: at.lon, lat: at.lat };
  }

  const ray = new THREE.Vector3();
  const v = new THREE.Vector3();
  const gold = new THREE.Color(palette.gold);
  const cream = new THREE.Color(palette.cream);
  const white = new THREE.Color(1, 1, 1);
  const paint = (t: (typeof tiles)[number]) => {
    t.frameMat.color.copy(t.base).lerp(gold, t.glow).lerp(cream, t.sheen * 0.85).multiplyScalar(t.light);
    t.pictureMat.color.copy(t.texture ? white : blank).multiplyScalar(t.light * (1 + 0.35 * t.sheen));
  };
  let width = 1;
  let height = 1;
  let last: Pose | null = null;

  const toScreen = (x: number, y: number, z: number, out: { x: number; y: number; front: boolean }) => {
    v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    out.front = v.z < 0;
    v.applyMatrix4(camera.projectionMatrix);
    out.x = ((v.x + 1) / 2) * width;
    out.y = ((1 - v.y) / 2) * height;
  };

  const corner = [0, 0, 0];
  const cornerView = { x: 0, y: 0, front: false };
  const passPos = new THREE.Vector3();
  const passQuat = new THREE.Quaternion();
  const inv = new THREE.Quaternion();
  const forward = new THREE.Vector3();

  const place = (pose: Pose, pos: THREE.Vector3, quat: THREE.Quaternion) => {
    camera.position.copy(pos);
    camera.quaternion.copy(quat);
    const far = Math.max(R * 4, pos.length() + R * 2.2);
    const near = Math.max(0.5, pos.length() - R * 1.4);
    if (camera.fov !== pose.fov || camera.far !== far || camera.near !== near) {
      camera.fov = pose.fov;
      camera.far = far;
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    if (pose.offsetX || pose.offsetY) camera.setViewOffset(width, height, -pose.offsetX, -pose.offsetY, width, height);
    else camera.clearViewOffset();
    camera.updateMatrixWorld();
  };

  const hollow = new THREE.MeshBasicMaterial({ color: palette.space });
  const holding = (seat: Seat | null) => {
    tiles[home].picture.material = seat === "home" ? hollow : tiles[home].pictureMat;
  };

  const draw = (pose: Pose, pos: THREE.Vector3, quat: THREE.Quaternion, holds: Seat | null, veil: { seat: Seat; reveal: number } | null = null) => {
    place(pose, pos, quat);
    const inside = pos.length() < R * 0.995;
    for (const o of inner) o.visible = inside;
    holding(holds);
    if (veil) {
      backdrop.visible &&= veil.reveal > 0.45;
      port.visible = hatch.visible = veil.reveal > 0.9;
      for (const t of tiles) t.group.visible = t.shown && t.far[veil.seat] < veil.reveal * 1.1 - 0.04;
    }
    renderer.render(scene, camera);
    renderer.clearDepth();
    if (veil) {
      port.visible = hatch.visible = true;
      for (const t of tiles) t.group.visible = t.shown;
    }
  };

  const halfView = (pose: Pose) => ((Math.hypot(1, width / height) * pose.fov * Math.PI) / 180) / 2;

  return {
    count: tiles.length,
    render(pose, nest) {
      last = pose;
      renderer.clear();
      const inside = pose.position.length() < R * 0.995;
      forward.set(0, 0, -1).applyQuaternion(pose.quaternion);
      const portVisible = forward.angleTo(UP) < halfView(pose) + PORT;
      if (nest.parent && (!inside || portVisible)) {
        const s = seats[nest.parent];
        passPos.copy(pose.position).divideScalar(NEST).applyQuaternion(s.turn).addScaledVector(s.dir, R * SEAT);
        passQuat.copy(s.turn).multiply(pose.quaternion);
        draw(pose, passPos, passQuat, nest.parent, { seat: nest.parent, reveal: nest.reveal });
      }
      draw(pose, pose.position, pose.quaternion, nest.child);
      if (nest.child) {
        const s = seats[nest.child];
        inv.copy(s.turn).invert();
        passPos.copy(pose.position).addScaledVector(s.dir, -R * SEAT).applyQuaternion(inv).multiplyScalar(NEST);
        passQuat.copy(inv).multiply(pose.quaternion);
        v.copy(s.dir).multiplyScalar(R * SEAT).sub(pose.position);
        if (v.angleTo(forward) < halfView(pose) + 0.4) draw(pose, passPos, passQuat, nest.grandchild);
      }
      place(pose, pose.position, pose.quaternion);
      holding(nest.child);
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
      if (!last || last.position.lengthSq() > 1) return -1;
      ray.set((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(camera).normalize();
      let best = -1;
      let lift = -Infinity;
      tiles.forEach((t, i) => {
        if (!t.group.visible) return;
        v.copy(ray).applyQuaternion(t.inverse);
        if (v.z >= 0) return;
        const s = t.group.scale;
        const lon = Math.atan2(v.x, -v.z);
        const lat = Math.asin(v.y);
        if (Math.abs(lon) < (t.row.w / 2 + t.row.h * BORDER) * s.x && Math.abs(lat) < t.row.h * (0.5 + BORDER) * s.y && -s.z > lift) {
          best = i;
          lift = -s.z;
        }
      });
      return best;
    },
    pickPort(x, y) {
      if (!last || last.position.lengthSq() > 1) return false;
      ray.set((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(camera).normalize();
      return ray.angleTo(UP) < PORT + PORT_RIM;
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
        direction(((cx * t.row.w) / 2) * s.x, ((cy * t.row.h) / 2) * s.y, corner);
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
      const slot = layout.slots[index];
      direction(slot.lon, slot.lat, corner);
      toScreen(corner[0] * R, corner[1] * R, corner[2] * R, out);
      out.size = (tiles[index].row.w / ((camera.fov * Math.PI) / 180)) * height * tiles[index].group.scale.x;
    },
    project(point, out) {
      toScreen(point[0], point[1], point[2], out);
    },
    ball(which, out) {
      const c = which ? v.copy(seats[which].dir).multiplyScalar(R * SEAT) : v.set(0, 0, 0);
      const radius = which ? R / NEST : R;
      const dist = c.distanceTo(camera.position);
      toScreen(c.x, c.y, c.z, out);
      out.r = dist > radius ? (Math.tan(Math.asin(radius / dist)) / Math.tan((camera.fov * Math.PI) / 360)) * (height / 2) : 0;
    },
    quad(index, x0, x1, y0, y1, out) {
      const t = tiles[index];
      let front = true;
      [
        [x0, y1],
        [x1, y1],
        [x1, y0],
        [x0, y0],
      ].forEach(([x, y], i) => {
        direction(x, y, corner);
        v.set(corner[0] * R, corner[1] * R, corner[2] * R).multiply(t.group.scale).applyQuaternion(t.group.quaternion);
        toScreen(v.x, v.y, v.z, cornerView);
        front &&= cornerView.front;
        out[i * 2] = cornerView.x;
        out[i * 2 + 1] = cornerView.y;
      });
      return front;
    },
    style(index, look) {
      const t = tiles[index];
      t.group.scale.set(look.scale, look.scale, 1 - look.lift * 0.04);
      t.light = 1 - 0.68 * look.dim;
      t.glow = look.glow;
      paint(t);
      t.shown = look.scale > 0.002;
      t.group.visible = t.shown;
    },
    setPicture(index, texture) {
      const t = tiles[index];
      t.pictureMat.map = texture;
      t.texture = texture;
      paint(t);
      t.pictureMat.needsUpdate = true;
    },
    upload(texture) {
      renderer.initTexture(texture);
    },
    setFrame(index, color) {
      tiles[index].base.set(color);
      paint(tiles[index]);
    },
    shine(lon) {
      for (const t of tiles) {
        const d = lon === null ? Infinity : Math.abs(Math.atan2(Math.sin(t.lon - lon), Math.cos(t.lon - lon)));
        t.sheen = Math.max(0, 1 - d / 0.3);
        paint(t);
      }
    },
    seat: (which) => seats[which],
    dispose() {
      for (const t of tiles) {
        t.frameMat.dispose();
        t.pictureMat.dispose();
        t.band.geometry.dispose();
      }
      bandMat.dispose();
      hollow.dispose();
      const shared = new Set(rowShapes.flatMap((s) => [s.picture, s.frame, s.band]));
      shared.forEach((g) => g.dispose());
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry && !shared.has(m.geometry) && !tiles.some((t) => t.band.geometry === m.geometry)) m.geometry.dispose();
        if (m.material && !Array.isArray(m.material) && m.material !== bandMat && m.material !== hollow && !tiles.some((t) => t.frameMat === m.material || t.pictureMat === m.material)) m.material.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
