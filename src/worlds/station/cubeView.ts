import * as THREE from "three";
import { canvasTexture, color } from "./geo";
import { DOWN, FACES, type Face } from "./gravity";
import { CUBE, CUBE_CENTER } from "./layout";
import { glowMaterial, labelPlate } from "./parts";
import type { Target } from "./targets";

const HALF = 4;
const PLATE = 0.9;

function plateTexture() {
  return canvasTexture(256, 256, (g) => {
    g.translate(128, 128);
    g.fillStyle = "#1a2138";
    g.beginPath();
    g.arc(0, 0, 124, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#ffffff";
    g.lineWidth = 14;
    g.beginPath();
    g.arc(0, 0, 100, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.moveTo(0, 62);
    g.lineTo(-44, 4);
    g.lineTo(-16, 4);
    g.lineTo(-16, -58);
    g.lineTo(16, -58);
    g.lineTo(16, 4);
    g.lineTo(44, 4);
    g.closePath();
    g.fill();
  });
}

function stencil(text: string) {
  return canvasTexture(512, 256, (g) => {
    g.fillStyle = "#9d8ad1";
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = "#1a2138";
    g.font = "700 190px Fredoka, Nunito, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 256, 140);
  });
}

const faceFrame = (f: Face) => {
  const n = new THREE.Vector3(...DOWN[f]);
  const center = new THREE.Vector3(...CUBE_CENTER).addScaledVector(n, HALF - 0.025);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.clone().negate());
  return { n, center, q };
};

export interface CubeHooks {
  calm: boolean;
  cradle(): void;
}

export function createCubeView(scene: THREE.Scene, code: number[], hooks: CubeHooks) {
  const group = new THREE.Group();
  scene.add(group);
  const tex = plateTexture();
  const plates = FACES.map((face) => {
    const { center, q } = faceFrame(face);
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: "#4f556e" });
    const m = new THREE.Mesh(new THREE.CircleGeometry(PLATE, 20), mat);
    m.position.copy(center);
    m.quaternion.copy(q);
    group.add(m);
    return { face, mesh: m, mat, pulse: 0 };
  });

  const { center: ceiling } = faceFrame("+y");
  const codePlate = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), new THREE.MeshBasicMaterial({ map: stencil(code.join(" ")) }));
  codePlate.position.copy(ceiling).add(new THREE.Vector3(2.2, -0.005, 2.2));
  codePlate.rotation.set(Math.PI / 2, 0, Math.PI);
  group.add(codePlate);
  const hatchPivot = new THREE.Group();
  hatchPivot.position.copy(ceiling).add(new THREE.Vector3(1.55, -0.02, 2.2));
  group.add(hatchPivot);
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.8), new THREE.MeshLambertMaterial({ color: "#7d6cb3", flatShading: true }));
  hatch.position.set(0.65, -0.01, 0);
  hatchPivot.add(hatch);
  const hatchHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.4), glowMaterial("#ffcf3f"));
  hatchHandle.position.set(1.15, -0.05, 0);
  hatchPivot.add(hatchHandle);
  const faint = labelPlate("NOTHING TO SEE UP HERE", 2.6, 0.26, { bg: "#9d8ad1", fg: "#7d6cb3", size: 0.6 });
  faint.position.copy(ceiling).add(new THREE.Vector3(0, -0.015, -1.6));
  faint.rotation.x = Math.PI / 2;
  group.add(faint);
  const swing = { value: 0, vel: 0, target: 0 };
  const hinge = { axis: new THREE.Vector3(), center: new THREE.Vector3() };

  const doorMat = new THREE.MeshLambertMaterial({ color: "#8e97ad", flatShading: true });
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 2.4), doorMat);
  door.position.set(CUBE.max[0] + 0.05, 1.3, -20);
  group.add(door);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 2.4), glowMaterial("#ffcf3f"));
  stripe.position.set(-0.07, 0.6, 0);
  door.add(stripe);
  let doorOpen = 1;

  const cradle = new THREE.Group();
  cradle.position.set(CUBE.max[0] - 0.7, 0, -22.8);
  group.add(cradle);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 0.9, 8), new THREE.MeshLambertMaterial({ color: "#5d6680", flatShading: true }));
  stand.position.y = 0.45;
  cradle.add(stand);
  const cup = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 12), glowMaterial("#ffcf3f"));
  cup.rotation.x = Math.PI / 2;
  cup.position.y = 0.92;
  cradle.add(cup);

  const moonMat = new THREE.MeshLambertMaterial({ color: "#fff1c9", flatShading: true, emissive: "#4a4230" });
  const moon = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), moonMat);
  moon.position.set(...CUBE_CENTER);
  moon.visible = false;
  moon.scale.setScalar(0.01);
  group.add(moon);
  const moonSize = { value: 0, vel: 0 };

  const targets: Target[] = [
    ...plates.map(
      (p): Target => ({
        id: `plate-${p.face}`,
        label: () => "Plate",
        meshes: [p.mesh],
        reach: 9,
      }),
    ),
    {
      id: "cube-hatch",
      label: () => "Hatch",
      meshes: [hatch, hatchHandle],
      reach: 2.6,
      grip: {
        motion: { kind: "turn", axis: hinge.axis, center: hinge.center },
        start: () => {
          hatchPivot.updateWorldMatrix(true, false);
          hatchPivot.getWorldPosition(hinge.center);
          hinge.axis.set(0, 0, 1).applyQuaternion(hatchPivot.getWorldQuaternion(new THREE.Quaternion()));
        },
        move: (angle) => {
          const next = Math.min(2.3, Math.max(0, swing.target - angle));
          const applied = swing.target - next;
          swing.target = swing.value = next;
          swing.vel = 0;
          return applied;
        },
      },
    },
    {
      id: "cube-cradle",
      label: () => "Cradle",
      meshes: [stand, cup],
      press: () => hooks.cradle(),
    },
  ];

  return {
    targets,
    plates,
    moon,
    moonRadius: 1.5,
    flash(face: Face) {
      const p = plates.find((x) => x.face === face);
      if (p) p.pulse = 1;
    },
    update(dt: number, floor: Face | null, powered: boolean, moonOn: boolean) {
      for (const p of plates) {
        p.pulse = Math.max(0, p.pulse - dt * 1.5);
        const c = !powered ? color("#3a3f52") : p.face === floor ? color("#7fe283") : color("#a26bff");
        p.mat.color.copy(c).lerp(color("#ffffff"), p.pulse);
      }
      swing.vel += (50 * (swing.target - swing.value) - (hooks.calm ? 40 : 5) * swing.vel) * dt;
      swing.value += swing.vel * dt;
      hatchPivot.rotation.z = -swing.value;
      const shut = floor !== null && floor !== "-y" && !moonOn;
      doorOpen += ((shut ? 0 : 1) - doorOpen) * (1 - Math.exp(-5 * dt));
      door.position.y = 1.3 + doorOpen * 2.55;
      moonSize.vel += (60 * ((moonOn ? 1 : 0) - moonSize.value) - (hooks.calm ? 30 : 6) * moonSize.vel) * dt;
      moonSize.value += moonSize.vel * dt;
      moon.visible = moonSize.value > 0.02;
      moon.scale.setScalar(Math.max(0.01, moonSize.value) * 1.5);
      moon.rotation.y += dt * 0.2;
    },
    get doorShut() {
      return doorOpen < 0.5;
    },
    door,
  };
}

export type CubeView = ReturnType<typeof createCubeView>;
