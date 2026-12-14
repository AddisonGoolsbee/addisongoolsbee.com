import * as THREE from "three";
import { box, type World } from "../../engine/physics3d";
import type { Target } from "../../engine/interact";
import { palette } from "../../palette";
import { pocket } from "../../pocket";
import { CLAP_RING_LOOKS, CLAP_RINGS } from "../../secrets/spots/upgrades";
import { Builder, canvasTexture, color, litMaterial } from "./geo";
import { aroundArchive } from "./layout";

const SPOT = aroundArchive(27, 7.55);
const BOARD = { w: 1.44, y0: 0.45, y1: 1.15, depth: 0.06 };
const LEDGE = 1.19;
const RING = { r: 0.11, tube: 0.03, x: 0.3 };

function signTexture() {
  return canvasTexture(1024, 500, (g) => {
    g.fillStyle = palette.gold;
    g.fillRect(0, 0, 1024, 500);
    g.save();
    g.beginPath();
    g.rect(0, 0, 1024, 44);
    g.rect(0, 456, 1024, 44);
    g.clip();
    g.fillStyle = palette.ink;
    for (let x = -60; x < 1100; x += 80) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 40, 0);
      g.lineTo(x - 60, 500);
      g.lineTo(x - 100, 500);
      g.closePath();
      g.fill();
    }
    g.restore();
    g.fillStyle = palette.ink;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "900 180px Nunito, sans-serif";
    g.fillText("TODO:", 512, 175);
    g.font = "800 104px Nunito, sans-serif";
    g.fillText("move these rings", 512, 345);
  });
}

function signboard() {
  const b = new Builder();
  const wood = color("#8c6338");
  const half = BOARD.w / 2;
  for (const x of [-half + 0.1, half - 0.1]) b.box([x - 0.04, 0, -0.08], [x + 0.04, LEDGE, -0.02], wood.clone().multiplyScalar(0.8), { jitter: 0.03 });
  b.box([-half, BOARD.y0, -0.02], [half, BOARD.y1, BOARD.depth - 0.02], wood);
  b.box([-half - 0.03, BOARD.y1, -0.06], [half + 0.03, LEDGE, 0.12], wood.clone().multiplyScalar(1.1));
  const frame = new THREE.Mesh(b.geometry(), litMaterial());
  const face = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w - 0.06, BOARD.y1 - BOARD.y0 - 0.06), new THREE.MeshLambertMaterial({ map: signTexture() }));
  face.position.set(0, (BOARD.y0 + BOARD.y1) / 2, BOARD.depth - 0.015);
  return [frame, face];
}

function ringOn(id: (typeof CLAP_RINGS)[number], x: number) {
  const tint = color(CLAP_RING_LOOKS[id].color);
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(RING.r, RING.tube, 6, 14),
    new THREE.MeshLambertMaterial({ color: tint, emissive: tint.clone().multiplyScalar(0.35), flatShading: true }),
  );
  const pick = new THREE.Mesh(new THREE.BoxGeometry(RING.r * 2.6, RING.r * 2.6, 0.14), new THREE.MeshBasicMaterial({ visible: false }));
  const group = new THREE.Group();
  group.name = id;
  group.add(mesh, pick);
  group.position.set(x, LEDGE + RING.r + RING.tube, 0.03);
  group.rotation.set(-0.12, 0, x < 0 ? 0.08 : -0.08);
  return group;
}

export function buildClapRings(world: World) {
  const group = new THREE.Group();
  group.name = "clap-rings";
  group.position.set(SPOT.x, 0, SPOT.z);
  group.rotation.y = SPOT.facing;
  group.add(...signboard());
  const rings = CLAP_RINGS.map((id, i) => ({ id, object: ringOn(id, i ? RING.x : -RING.x) }));
  group.add(...rings.map((r) => r.object));
  group.updateMatrixWorld(true);
  world.add({
    shape: box(BOARD.w + 0.06, LEDGE, 0.2),
    kind: "static",
    position: new THREE.Vector3(0, LEDGE / 2, 0.02).applyMatrix4(group.matrixWorld),
    quaternion: group.quaternion.clone(),
    name: "clap-ring-sign",
  });

  const targets: Target[] = rings.map(({ id, object }) => ({
    id,
    label: CLAP_RING_LOOKS[id].name,
    object,
    enabled: () => !pocket.has(id),
    act: () => void pocket.give(id),
  }));
  const points = Object.fromEntries(rings.map(({ id, object }) => [id, () => object.getWorldPosition(new THREE.Vector3())]));
  const update = () => rings.forEach(({ id, object }) => (object.visible = !pocket.has(id)));
  return { group, targets, points, update };
}
