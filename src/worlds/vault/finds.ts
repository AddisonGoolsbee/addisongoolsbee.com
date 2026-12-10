import * as THREE from "three";
import { palette } from "../../palette";
import { Builder, canvasTexture, color, litMaterial } from "./geo";
import { ARCHIVE, aroundArchive } from "./layout";

function hammer() {
  const b = new Builder();
  b.box([-0.375, -0.02, -0.02], [0.375, 0.02, 0.02], color("#b07a45"), { jitter: 0.06 });
  const steel = color("#9aa3b5");
  b.box([0.33, -0.045, -0.06], [0.42, 0.045, 0.07], steel);
  b.cylinder([0.375, 0, 0.07], 0.04, 0.01, 0.2, 4, steel.clone().multiplyScalar(0.85), { axis: "z", caps: true, spin: Math.PI / 4 });
  b.box([0.33, -0.05, -0.12], [0.42, 0.05, -0.06], steel.clone().multiplyScalar(1.1));
  const mesh = new THREE.Mesh(b.geometry(), litMaterial());
  const spot = aroundArchive(-81, 7.0);
  mesh.position.set(spot.x, 0.05, spot.z);
  mesh.rotation.order = "YXZ";
  mesh.rotation.set(0, spot.facing + 0.5, 0.06);
  return { mesh, spot: { x: spot.x, z: spot.z, facing: spot.facing + 0.5 }, at: new THREE.Vector3(spot.x, 0.1, spot.z) };
}

function chartTexture() {
  return canvasTexture(256, 336, (g) => {
    g.fillStyle = "#3b4f8f";
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(226, 0);
    for (let y = 0; y <= 336; y += 24) g.lineTo(226 + ((y / 24) % 2 ? 18 : -6) + ((y * 7) % 11), y);
    g.lineTo(0, 336);
    g.closePath();
    g.fill();
    const stars: [number, number][] = [
      [40, 70],
      [96, 120],
      [70, 190],
      [150, 230],
      [200, 160],
    ];
    g.strokeStyle = palette.gold;
    g.lineWidth = 4;
    g.beginPath();
    stars.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    g.fillStyle = palette.gold;
    for (const [x, y] of stars) {
      g.beginPath();
      g.arc(x, y, 9, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "rgba(255,245,220,0.85)";
    for (const [x, y, r] of [
      [18, 14, -0.6],
      [20, 318, 0.6],
    ]) {
      g.save();
      g.translate(x, y);
      g.rotate(r);
      g.fillRect(-26, -9, 52, 18);
      g.restore();
    }
  });
}

function chart() {
  const a = Math.PI / 4;
  const out = 0.417;
  const x = ARCHIVE.x + Math.cos(a) * out;
  const z = ARCHIVE.z + Math.sin(a) * out;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.42),
    new THREE.MeshLambertMaterial({ map: chartTexture(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }),
  );
  mesh.position.set(x, 0.52, z);
  mesh.rotation.order = "YXZ";
  mesh.rotation.set(-0.07, a, 0.03);
  return { mesh, at: new THREE.Vector3(x, 0.52, z), front: { x: ARCHIVE.x + Math.cos(a) * 1.3, z: ARCHIVE.z + Math.sin(a) * 1.3 } };
}

export function buildFinds() {
  const h = hammer();
  const c = chart();
  const group = new THREE.Group();
  group.add(h.mesh, c.mesh);
  return { group, hammer: h, chart: c };
}
