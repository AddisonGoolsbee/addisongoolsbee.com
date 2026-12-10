import * as THREE from "three";
import { Builder, color } from "./geo";
import { emberTexture, labelPlate, meshOf } from "./parts";
import { SCOPE_LAYER } from "./space";
import type { Cue } from "./sound";
import type { Target } from "./targets";

export const MISSING_STAR = new THREE.Vector3(0.32, 0.2, -1).normalize();
export const SCOPE_EYE = new THREE.Vector3(2.6, 1.55, -35.6);

export interface DeckHooks {
  play(cue: Cue, strength?: number): void;
  calm: boolean;
  scope(): void;
  launch(): void;
}

const HANDLE_TRAVEL = 0.55;
const DOWN = new THREE.Vector3(0, -1, 0);

export function createDeckView(scene: THREE.Scene, hooks: DeckHooks) {
  const group = new THREE.Group();
  scene.add(group);
  const slatMat = new THREE.MeshLambertMaterial({ color: "#8e97ad", flatShading: true });
  const floorSlats = Array.from({ length: 6 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(6, 0.05, 0.68), slatMat);
    m.position.set(0, 0.03, -34.67 + i * 0.667);
    group.add(m);
    return m;
  });
  const windowSlats = Array.from({ length: 4 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(9, 0.62, 0.05), slatMat);
    m.position.set(0, 1.1 + i * 0.6, -36.9);
    group.add(m);
    return m;
  });
  const glassMat = new THREE.MeshBasicMaterial({ color: "#6fe9ff", transparent: true, opacity: 0.06, depthWrite: false });
  const floorGlass = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), glassMat);
  floorGlass.rotation.x = -Math.PI / 2;
  floorGlass.position.set(0, 0.002, -33);
  group.add(floorGlass);
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.4), glassMat);
  frontGlass.position.set(0, 2.0, -36.98);
  group.add(frontGlass);
  const open = { value: 0, vel: 0 };

  const scope = new THREE.Group();
  scope.position.set(2.6, 0, -35.3);
  group.add(scope);
  const legs = new Builder();
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    legs.tube([Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45], [0, 1.15, 0], 0.03, 5, color("#4b5270"));
  }
  scope.add(meshOf(legs));
  const tubeB = new Builder();
  tubeB.tube([0, 0, 0.5], [0, 0, -0.75], 0.11, 10, color("#f3f2ee"));
  tubeB.tube([0, 0, -0.75], [0, 0, -0.95], 0.15, 10, color("#ffcf3f"));
  tubeB.tube([0, 0, 0.5], [0, 0, 0.62], 0.06, 8, color("#1a2138"));
  const tube = meshOf(tubeB);
  tube.position.y = 1.3;
  tube.lookAt(new THREE.Vector3(0, 1.3, 0).add(MISSING_STAR.clone().multiplyScalar(-1).add(new THREE.Vector3(0.25, -0.12, 0))));
  scope.add(tube);

  const pod = new THREE.Group();
  group.add(pod);
  const seatB = new Builder();
  seatB.box([-8.3, 0, -33.5], [-7.4, 0.5, -32.5], color("#ff4d6d"));
  seatB.box([-8.55, 0.5, -33.5], [-8.3, 1.5, -32.5], color("#ff4d6d"));
  pod.add(meshOf(seatB));
  const handleB = new Builder();
  handleB.box([-0.04, -0.4, -0.04], [0.04, 0, 0.04], color("#b9bcc6"));
  handleB.box([-0.06, -0.48, -0.22], [0.06, -0.4, 0.22], color("#ff4d6d"));
  const handle = meshOf(handleB);
  handle.position.set(-7.0, 2.35, -33);
  pod.add(handle);
  const podSign = labelPlate("ESCAPE POD · MOON", 1.3, 0.16, { bg: "#ff4d6d", fg: "#fff5dc", size: 0.62 });
  podSign.position.set(-5.97, 2.4, -33);
  podSign.rotation.y = Math.PI / 2;
  group.add(podSign);
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.2, 1.6), new THREE.MeshLambertMaterial({ color: "#b9bcc6", flatShading: true }));
  hatch.position.set(-6.05, 1.1 + 2.3, -33);
  group.add(hatch);
  const hatchState = { value: 1 };
  let pulled = 0;
  let pulling = false;
  let yank = 0;
  let launching = false;
  const podGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: emberTexture(), color: "#ff4d6d", transparent: true, depthWrite: false, opacity: 0.5 }));
  podGlow.position.set(-7.0, 1.95, -33);
  podGlow.scale.setScalar(0.9);
  pod.add(podGlow);

  const goldStar = new THREE.Sprite(new THREE.SpriteMaterial({ map: emberTexture(), color: "#ffcf3f", transparent: true, depthWrite: false, fog: false }));
  goldStar.position.copy(SCOPE_EYE).addScaledVector(MISSING_STAR, 900);
  goldStar.scale.setScalar(5);
  goldStar.visible = false;
  goldStar.renderOrder = -1;
  goldStar.layers.set(SCOPE_LAYER);
  scene.add(goldStar);

  const targets: Target[] = [
    {
      id: "telescope",
      label: () => "Telescope",
      meshes: [tube],
      press: () => hooks.scope(),
    },
    {
      id: "pod-handle",
      label: () => "Handle",
      meshes: [handle],
      enabled: () => !launching,
      grip: {
        motion: { kind: "slide", axis: DOWN },
        start: () => {
          pulling = true;
          yank = pulled;
        },
        move: (d) => {
          const next = Math.min(1, Math.max(0, yank + d / HANDLE_TRAVEL));
          const applied = (next - yank) * HANDLE_TRAVEL;
          yank = next;
          return applied;
        },
        end: () => (pulling = false),
      },
    },
    {
      id: "pod-hatch",
      label: () => "Sign",
      meshes: [podSign],
    },
  ];

  return {
    targets,
    goldStar,
    get launching() {
      return launching;
    },
    get shutters() {
      return open.value;
    },
    update(dt: number, time: number, powered: boolean) {
      const target = powered ? 1 : 0;
      open.vel += (30 * (target - open.value) - (hooks.calm ? 30 : 5) * open.vel) * dt;
      open.value += open.vel * dt;
      floorSlats.forEach((s, i) => (s.rotation.x = Math.min(1, Math.max(0, open.value * 1.4 - i * 0.07)) * (Math.PI / 2)));
      windowSlats.forEach((s, i) => (s.rotation.x = Math.min(1, Math.max(0, open.value * 1.4 - i * 0.1)) * (Math.PI / 2)));
      if (pulling) pulled += (yank - pulled) * Math.min(1, dt * 14);
      else if (!launching) pulled += (0 - pulled) * Math.min(1, dt * 5);
      handle.position.y = 2.35 - pulled * HANDLE_TRAVEL;
      if (pulled >= 0.95 && !launching) {
        launching = true;
        hooks.play("clunk", 1.3);
        hooks.launch();
      }
      hatchState.value += ((launching ? 0 : 1) - hatchState.value) * (1 - Math.exp(-4 * dt));
      hatch.position.y = 1.1 + hatchState.value * 2.3;
      podGlow.material.opacity = launching ? 0.4 + 0.4 * Math.sin(time * 14) : 0.35 + 0.1 * Math.sin(time * 2);
    },
    hatch,
    hatchClosed: () => hatchState.value < 0.3,
  };
}

export type DeckView = ReturnType<typeof createDeckView>;
