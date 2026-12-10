import * as THREE from "three";
import { Builder, color } from "./geo";
import { glowMaterial, labelPlate, meshOf } from "./parts";
import type { Collider } from "./shell";
import type { Cue } from "./sound";
import type { Target } from "./targets";

export const GROW_TIME = 14;

export interface GrowHooks {
  play(cue: Cue, strength?: number): void;
  harvest(): void;
}

const leafGeometry = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0.05, 0.02, 0.07, 0.2, 0, 0, 0, 0, 0, 0.2, 0, 0, 0.05, 0.02, -0.07], 3));
  g.computeVertexNormals();
  return g;
};

export function createGrowView(scene: THREE.Scene, harvested: boolean, hooks: GrowHooks) {
  const a = (225 * Math.PI) / 180;
  const root = new THREE.Group();
  root.position.set(Math.cos(a) * 5.98, 0, -20 + Math.sin(a) * 5.98);
  root.rotation.y = Math.PI / 4;
  scene.add(root);

  const b = new Builder();
  b.box([-0.55, 0, -0.02], [0.55, 0.62, 0.5], color("#5d6680"));
  b.box([-0.55, 0.62, -0.02], [-0.47, 2.1, 0.5], color("#5d6680"));
  b.box([0.47, 0.62, -0.02], [0.55, 2.1, 0.5], color("#5d6680"));
  b.box([-0.55, 2.0, -0.02], [0.55, 2.1, 0.5], color("#5d6680"));
  b.box([-0.47, 0.62, -0.02], [0.47, 2.0, 0.04], color("#14261f"));
  b.box([-0.36, 0.62, 0.05], [0.36, 0.66, 0.42], color("#2b3347"));
  for (let i = 0; i < 4; i++) b.box([-0.4 + i * 0.25, 0.08, 0.5], [-0.25 + i * 0.25, 0.5, 0.52], color("#363d52"));
  root.add(meshOf(b));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 1.38), new THREE.MeshBasicMaterial({ color: "#a8f0dd", transparent: true, opacity: 0.12, depthWrite: false }));
  glass.position.set(0, 1.31, 0.49);
  root.add(glass);
  const plate = labelPlate("GROW-2 · HYDROPONICS", 0.9, 0.12, { bg: "#7fe283", fg: "#1a2138", size: 0.55 });
  plate.position.set(0, 0.56, 0.525);
  root.add(plate);
  const note = labelPlate("UV only. pick when it glows", 0.5, 0.12, { bg: "#fff5dc", fg: "#1a2138", size: 0.4 });
  note.position.set(0.18, 1.86, 0.5);
  note.rotation.z = -0.07;
  root.add(note);

  const lampMat = glowMaterial("#3a2a4a");
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.08), lampMat);
  lamp.position.set(0, 1.96, 0.25);
  root.add(lamp);
  const lampDark = new THREE.Color("#3a2a4a");
  const lampOn = new THREE.Color("#d96bff");

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.2, 8), new THREE.MeshLambertMaterial({ color: "#c8754a", flatShading: true }));
  pot.position.set(0, 0.76, 0.24);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.02, 8), new THREE.MeshLambertMaterial({ color: "#3d2a1e", flatShading: true }));
  soil.position.y = 0.09;
  pot.add(soil);
  root.add(pot);

  const plant = new THREE.Group();
  plant.position.set(0, 0.86, 0.24);
  root.add(plant);
  const green = new THREE.MeshLambertMaterial({ color: "#58c26a", flatShading: true, side: THREE.DoubleSide });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 1, 5), green);
  plant.add(stem);
  const leafGeo = leafGeometry();
  const leaves = Array.from({ length: 8 }, (_, i) => {
    const pivot = new THREE.Group();
    pivot.rotation.y = i * 2.4;
    const leaf = new THREE.Mesh(leafGeo, green);
    pivot.add(leaf);
    plant.add(pivot);
    return { pivot, leaf, at: 0.18 + (i / 7) * 0.78 };
  });
  const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 1), glowMaterial("#7fffd0"));
  plant.add(bulb);

  let growth = harvested ? 1 : 0.12;
  let picked = harvested;
  const open = { value: 1, vel: 0 };

  const targets: Target[] = [
    { id: "grow-plant", label: () => (growth >= 1 ? "Plant" : "Sprout"), meshes: [plant], reach: 2.4 },
    {
      id: "glowbulb",
      label: () => "Bulb",
      meshes: [bulb],
      reach: 2.4,
      press: () => {
        picked = true;
        bulb.visible = false;
        hooks.play("pickup");
        hooks.harvest();
      },
    },
  ];

  const yaw = Math.PI / 4;
  const colliders: Collider[] = [{ center: [root.position.x + Math.sin(yaw) * 0.24, 1.05, root.position.z + Math.cos(yaw) * 0.24], half: [0.55, 1.05, 0.26], yaw }];

  return {
    targets,
    colliders,
    get growth() {
      return growth;
    },
    get picked() {
      return picked;
    },
    update(dt: number, time: number, lit: number, uv: number, calm: boolean) {
      lampMat.color.copy(lampDark).lerp(lampOn, uv);
      const want = Math.max(lit, uv);
      open.vel += (40 * (want - open.value) - 9 * open.vel) * dt;
      open.value = Math.max(-0.3, Math.min(1.2, open.value + open.vel * dt));
      if (calm) open.value = want;
      if (uv > 0.5 && growth < 1) {
        growth = Math.min(1, growth + dt / GROW_TIME);
        if (growth >= 1) {
          hooks.play("spin");
        }
      }
      const h = 0.25 + growth * 0.6;
      stem.scale.y = h;
      stem.position.y = h / 2;
      for (const l of leaves) {
        l.pivot.position.y = l.at * h;
        l.pivot.scale.setScalar(0.5 + growth * 0.9);
        l.leaf.rotation.z = 0.15 + (1 - open.value) * 1.1;
      }
      bulb.visible = growth >= 1 && !picked;
      bulb.position.y = h + 0.04;
      bulb.scale.setScalar(1 + 0.15 * Math.sin(time * 3));
      plant.rotation.z = calm ? 0 : Math.sin(time * 0.7) * 0.03;
    },
  };
}
