import * as THREE from "three";
import { canvasTexture, hash } from "./geo";

const NOTES: { text: string; pos: [number, number, number]; yaw: number; w: number }[] = [
  { text: "↓ loose ↓", pos: [-1.27, 1.45, -7], yaw: Math.PI / 2, w: 1.1 },
  { text: "it likes the dark", pos: [4.9, 3.1, -16.2], yaw: -Math.PI * 0.75, w: 1.8 },
  { text: "crate 7 ↗", pos: [7.7, 1.9, -18.65], yaw: Math.PI, w: 1.2 },
  { text: "find the gap", pos: [4.5, 2.6, -36.95], yaw: 0, w: 1.6 },
  { text: "throw, don't jump", pos: [-9.45, 3.6, -20], yaw: -Math.PI / 2, w: 2.2 },
  { text: "hi :)", pos: [-3.02, 1.6, -10.5], yaw: -Math.PI / 2, w: 0.7 },
];

function note(text: string, w: number) {
  const h = 0.32;
  const tex = canvasTexture(Math.round(w * 160), Math.round(h * 160), (g) => {
    g.shadowColor = "#d96bff";
    g.shadowBlur = 12;
    g.fillStyle = "#f3d8ff";
    g.font = `700 ${Math.round(h * 160 * 0.66)}px Fredoka, Nunito, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, g.canvas.width / 2, g.canvas.height / 2);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
}

export function createUvView(scene: THREE.Scene) {
  const group = new THREE.Group();
  scene.add(group);
  const notes = NOTES.map((n) => {
    const m = note(n.text, n.w);
    m.position.set(...n.pos);
    m.rotation.y = n.yaw;
    group.add(m);
    return m;
  });
  const count = 240;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = hash(i, 21) * Math.PI * 2;
    const r = Math.sqrt(hash(i, 22)) * 5.6;
    positions.set([Math.cos(a) * r, 4.42 - (r / 5.6) ** 3 * 0.8, Math.sin(a) * r], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const starMat = new THREE.PointsMaterial({ color: "#f3d8ff", size: 0.07, transparent: true, opacity: 0, depthWrite: false });
  const dome = new THREE.Points(g, starMat);
  dome.position.z = -20;
  group.add(dome);
  const shape = [
    [-1.6, -18.6],
    [-0.6, -19.4],
    [0.5, -19.0],
    [1.5, -19.9],
    [0.9, -21.2],
    [-0.3, -21.6],
  ];
  const line: number[] = [];
  for (let i = 0; i < shape.length - 1; i++) line.push(shape[i][0], 4.4, shape[i][1], shape[i + 1][0], 4.4, shape[i + 1][1]);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute("position", new THREE.Float32BufferAttribute(line, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: "#d96bff", transparent: true, opacity: 0 });
  group.add(new THREE.LineSegments(lg, lineMat));
  const gap = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 16), new THREE.MeshBasicMaterial({ color: "#ffcf3f", transparent: true, opacity: 0, side: THREE.DoubleSide }));
  gap.rotation.x = Math.PI / 2;
  gap.position.set(2.3, 4.41, -19.1);
  group.add(gap);
  return {
    update(uv: number, time: number) {
      group.visible = uv > 0.01;
      for (const m of notes) (m.material as THREE.MeshBasicMaterial).opacity = uv * (0.85 + 0.15 * Math.sin(time * 3));
      starMat.opacity = uv * 0.9;
      lineMat.opacity = uv * 0.6;
      (gap.material as THREE.MeshBasicMaterial).opacity = uv * (0.5 + 0.5 * Math.sin(time * 4));
      dome.rotation.y = time * 0.02;
    },
  };
}
