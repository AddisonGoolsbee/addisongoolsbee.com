import * as THREE from "three";
import { Builder, color } from "./geo";
import type { V3 } from "./layout";
import { glowMaterial, labelPlate, meshOf } from "./parts";
import type { Cue } from "./sound";
import type { Target } from "./targets";

export type Part = "arm" | "wheel" | "antenna";

export const ROBOT_HOME: V3 = [3.8, 0, -30.4];
export const SNAP = 0.35;
const ROAM = { min: [2.6, -31.8], max: [5.2, -29.7] };

export const PARTS: Record<Part, { spawn: V3; label: string; size: V3; mass: number; slot: V3 }> = {
  arm: { spawn: [-1.05, 0.15, 3.3], label: "Robot arm", size: [0.12, 0.46, 0.12], mass: 1.4, slot: [0.33, 0.62, 0] },
  wheel: { spawn: [14.8, 3.4, -14.6], label: "Wheel", size: [0.34, 0.34, 0.12], mass: 1.6, slot: [0, 0.17, 0] },
  antenna: { spawn: [-11.4, 0.1, -17.8], label: "Antenna", size: [0.06, 0.36, 0.06], mass: 0.3, slot: [0, 1.38, 0] },
};

const STEEL = "#c9ccd6";
const DARK = "#363d52";
const ORANGE = "#ff9f43";

export function partMesh(part: Part) {
  const b = new Builder();
  if (part === "arm") {
    b.box([-0.06, -0.23, -0.06], [0.06, 0.15, 0.06], color(STEEL));
    b.box([-0.07, 0.15, -0.07], [0.07, 0.23, 0.07], color(ORANGE));
    b.box([-0.08, -0.3, -0.03], [-0.02, -0.21, 0.03], color(DARK));
    b.box([0.02, -0.3, -0.03], [0.08, -0.21, 0.03], color(DARK));
  } else if (part === "wheel") {
    b.tube([0, 0, -0.06], [0, 0, 0.06], 0.17, 8, color(DARK));
    b.disc([0, 0, 0.061], [0, 0, 1], 0.08, 8, color(ORANGE));
    b.disc([0, 0, -0.061], [0, 0, -1], 0.08, 8, color(ORANGE));
  } else {
    b.tube([0, -0.18, 0], [0, 0.12, 0], 0.012, 4, color(STEEL));
    b.box([-0.035, 0.12, -0.035], [0.035, 0.18, 0.035], color("#ff4d6d"));
  }
  return meshOf(b);
}

export interface TinkerHooks {
  play(cue: Cue, strength?: number): void;
}

export function createTinker(scene: THREE.Scene, awake: boolean, hooks: TinkerHooks) {
  const root = new THREE.Group();
  root.position.set(...ROBOT_HOME);
  root.rotation.y = -Math.PI / 2 - 0.4;
  scene.add(root);
  const body = new THREE.Group();
  root.add(body);
  const b = new Builder();
  b.box([-0.24, 0.3, -0.18], [0.24, 0.86, 0.18], color("#ffcf3f"));
  b.box([-0.2, 0.42, 0.18], [0.2, 0.7, 0.2], color(DARK));
  b.box([-0.06, 0.18, -0.06], [0.06, 0.3, 0.06], color(STEEL));
  b.box([-0.33, 0.5, -0.06], [-0.24, 0.84, 0.06], color(STEEL));
  b.box([-0.36, 0.42, -0.04], [-0.3, 0.5, 0.04], color(DARK));
  b.box([0.24, 0.72, -0.07], [0.3, 0.84, 0.07], color(ORANGE));
  b.box([-0.18, 0.9, -0.16], [0.18, 1.2, 0.16], color(STEEL));
  b.box([-0.05, 0.86, -0.05], [0.05, 0.9, 0.05], color(DARK));
  body.add(meshOf(b));
  const tag = labelPlate("TINKER", 0.3, 0.08, { bg: "#1a2138", fg: "#ffcf3f", size: 0.7 });
  tag.position.set(0, 0.6, 0.205);
  body.add(tag);
  const eyeMat = glowMaterial("#1a2138");
  const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 10), eyeMat);
  eye.rotation.x = Math.PI / 2;
  eye.position.set(0, 1.06, 0.17);
  body.add(eye);
  const eyeOff = new THREE.Color("#1a2138");
  const eyeOn = new THREE.Color("#7fffd0");

  const mounted = {} as Record<Part, THREE.Object3D>;
  for (const part of Object.keys(PARTS) as Part[]) {
    const m = partMesh(part);
    m.position.set(...PARTS[part].slot);
    if (part === "wheel") m.rotation.y = Math.PI / 2;
    m.visible = awake;
    body.add(m);
    mounted[part] = m;
  }
  const have = new Set<Part>(awake ? (Object.keys(PARTS) as Part[]) : []);
  let woke = awake;
  let wake = awake ? 1 : 0;
  const hop = { value: 0, vel: 0 };
  const pos = new THREE.Vector3(...ROBOT_HOME);
  let roll = 0;

  const target: Target = {
    id: "tinker",
    label: () => "Robot",
    meshes: [body],
    reach: 2.4,
  };

  return {
    root,
    targets: [target],
    position: pos,
    slot(part: Part, out = new THREE.Vector3()) {
      return body.localToWorld(out.set(...PARTS[part].slot));
    },
    has: (part: Part) => have.has(part),
    get assembled() {
      return have.size === 3;
    },
    get awake() {
      return woke;
    },
    attach(part: Part) {
      have.add(part);
      mounted[part].visible = true;
      hop.vel += 3;
      hooks.play("clunk");
    },
    wake() {
      woke = true;
      hop.vel += 7;
      hooks.play("equal");
      hooks.play("beep");
    },
    update(dt: number, time: number, player: THREE.Vector3, calm: boolean) {
      wake += ((woke ? 1 : 0) - wake) * Math.min(1, dt * 3);
      eyeMat.color.copy(eyeOff).lerp(eyeOn, wake * (0.85 + 0.15 * Math.sin(time * 5)));
      hop.vel += (-90 * hop.value - 8 * hop.vel) * dt;
      hop.value += hop.vel * dt;
      body.position.y = calm ? 0 : Math.max(0, hop.value) * 0.08;
      body.rotation.z = have.has("wheel") ? 0 : 0.22;
      if (!woke) return;
      const dx = player.x - pos.x;
      const dz = player.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 6) {
        root.rotation.y += Math.atan2(Math.sin(Math.atan2(dx, dz) - root.rotation.y), Math.cos(Math.atan2(dx, dz) - root.rotation.y)) * Math.min(1, dt * 4);
        if (d > 1.3) {
          const step = Math.min(d - 1.3, dt * 1.1);
          pos.x = Math.max(ROAM.min[0], Math.min(ROAM.max[0], pos.x + (dx / d) * step));
          pos.z = Math.max(ROAM.min[1], Math.min(ROAM.max[1], pos.z + (dz / d) * step));
          roll += step / 0.17;
        }
      }
      root.position.copy(pos);
      mounted.wheel.rotation.x = roll;
    },
  };
}
