import * as THREE from "three";
import { assemble, chamferBox, part, type RGB } from "../../engine/style/shapes";
import { Builder, canvasTexture, color, hash } from "./geo";
import type { V3 } from "./layout";
import { glowMaterial, labelPlate, meshOf } from "./parts";

export interface CrateSpec {
  n: number;
  size: V3;
  pos: V3;
  color: string;
}

const TONES = ["#ffcf3f", "#2fc6b3", "#ff4d6d", "#f3f2ee", "#303f6f", "#a26bff"];

export const CELL_CRATE = 7;

export const CRATES: CrateSpec[] = Array.from({ length: 9 }, (_, i) => {
  const n = i + 1;
  const s = n === CELL_CRATE ? 1.1 : 0.7 + hash(n, 3) * 0.5;
  const col = n === CELL_CRATE ? "#ffcf3f" : TONES[Math.floor(hash(n, 4) * TONES.length)];
  return {
    n,
    size: [s * (1 + hash(n, 5) * 0.3), s, s * (1 + hash(n, 6) * 0.2)],
    pos: [12.5 + (i % 3) * 3.4 + hash(n, 7) * 0.8, 1.2 + Math.floor(i / 3) * 2.1 + hash(n, 8) * 0.6, -24 + (i % 3) * 2.3 + Math.floor(i / 3) * 1.6],
    color: col,
  };
});

function stencil(n: number) {
  return canvasTexture(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = "rgba(26,33,56,0.85)";
    g.font = "700 92px Fredoka, Nunito, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(n), 64, 70);
  });
}

export function crateMesh(spec: CrateSpec) {
  const [x, y, z] = spec.size.map((v) => v / 2);
  const b = new Builder();
  const base = color(spec.color);
  const edge = base.clone().multiplyScalar(0.62);
  const tone = (c: THREE.Color): RGB => [c.r, c.g, c.b];
  const t = 0.05;
  const parts = [part(chamferBox(2 * x, 2 * y, 2 * z, 0.03), tone(base), { jitter: 0.04 })];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(part(chamferBox(2 * t, 2 * y + 0.01, 2 * t, 0.015), tone(edge), { at: [sx * x, 0, sz * z] }));
  for (const sy of [-1, 1])
    for (const s of [-1, 1]) {
      parts.push(part(chamferBox(2 * x - 2 * t, 2 * t, 2 * t, 0), tone(edge), { at: [0, sy * y, s * z] }));
      parts.push(part(chamferBox(2 * t, 2 * t, 2 * z - 2 * t, 0), tone(edge), { at: [s * x, sy * y, 0] }));
    }
  for (const sx of [-1, 1]) for (const k of [-1, 1]) parts.push(part(chamferBox(0.03, 2 * y - 2 * t, 0.07, 0), tone(edge), { at: [sx * (x + 0.012), 0, (k * z) / 3] }));
  b.add(assemble(parts));
  const mesh = meshOf(b);
  const tex = stencil(spec.n);
  for (const side of [1, -1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(x, y) * 1.3, Math.min(x, y) * 1.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    p.position.z = side * (z + 0.008);
    if (side < 0) p.rotation.y = Math.PI;
    mesh.add(p);
  }
  if (spec.n === CELL_CRATE) {
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.06), glowMaterial("#ff4d6d"));
    latch.name = "latch";
    latch.position.set(0, y * 0.4, z + 0.03);
    mesh.add(latch);
  }
  return mesh;
}

export function cellMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 10), glowMaterial("#2fc6b3"));
  const ends = [0.27, -0.27].map((y) => {
    const e = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 10), new THREE.MeshLambertMaterial({ color: "#363d52", flatShading: true }));
    e.position.y = y;
    return e;
  });
  g.add(body, ...ends);
  return g;
}

export function bayDoor() {
  const b = new Builder();
  b.box([-0.08, 0, -1.4], [0.08, 2.6, 1.4], color("#5d6680"));
  for (let i = 0; i < 6; i++) b.box([-0.1, 0.2 + i * 0.4, -1.4], [0.1, 0.36 + i * 0.4, 1.4], color(i % 2 ? "#ffcf3f" : "#1a2138"));
  const m = meshOf(b);
  m.position.set(9.45, 0, -20);
  const sign = labelPlate("CARGO · ZERO G", 1.4, 0.18, { bg: "#ffcf3f", fg: "#1a2138", size: 0.62 });
  sign.position.set(-0.11, 2.35, 0);
  sign.rotation.y = -Math.PI / 2;
  m.add(sign);
  return m;
}
