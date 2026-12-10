import * as THREE from "three";
import { emberTexture, glowMaterial } from "./parts";
import type { V3 } from "./layout";

export type Mood = "drift" | "shy" | "curious" | "hungry" | "eating" | "content";

export interface LodgerState {
  pos: V3;
  vel: V3;
  mood: Mood;
  wander: V3;
  wanderT: number;
  eatT: number;
  seed: number;
}

export interface Bounds {
  min: V3;
  max: V3;
}

export const STILL = 0.4;

const len = (v: V3) => Math.hypot(v[0], v[1], v[2]);

export const createLodger = (pos: V3): LodgerState => ({ pos: [...pos], vel: [0, 0, 0], mood: "drift", wander: [...pos], wanderT: 0, eatT: 0, seed: 1 });

export interface LodgerSense {
  player: V3;
  playerSpeed: number;
  dark: boolean;
  food: boolean;
}

export function moodFor(s: LodgerState, sense: LodgerSense): Mood {
  if (s.mood === "eating") return s.eatT > 0 ? "eating" : "content";
  const d = len([sense.player[0] - s.pos[0], sense.player[1] - s.pos[1], sense.player[2] - s.pos[2]]);
  if (sense.food && sense.dark && sense.playerSpeed < STILL && d < 9) return "hungry";
  if (sense.playerSpeed > 1.6 && d < 3.5) return "shy";
  if (sense.dark && d < 10) return "curious";
  return s.mood === "content" ? "content" : "drift";
}

const rand = (s: LodgerState) => {
  s.seed = (s.seed * 16807) % 2147483647;
  return s.seed / 2147483647;
};

export function stepLodger(s: LodgerState, sense: LodgerSense, bounds: Bounds, dt: number) {
  s.mood = moodFor(s, sense);
  s.eatT -= dt;
  const to: V3 = [sense.player[0] - s.pos[0], sense.player[1] + 1.4 - s.pos[1], sense.player[2] - s.pos[2]];
  const d = Math.max(0.001, len(to));
  let goal: V3 = s.wander;
  let speed = 0.7;
  if (s.mood === "shy") {
    goal = [s.pos[0] - (to[0] / d) * 4, s.pos[1] - (to[1] / d) * 4 + 1, s.pos[2] - (to[2] / d) * 4];
    speed = 2.8;
  } else if (s.mood === "curious") {
    const keep = 1.8;
    goal = [s.pos[0] + (to[0] / d) * (d - keep), s.pos[1] + (to[1] / d) * (d - keep), s.pos[2] + (to[2] / d) * (d - keep)];
    speed = 1.0;
  } else if (s.mood === "hungry") {
    const keep = 0.9;
    goal = [s.pos[0] + (to[0] / d) * (d - keep), s.pos[1] + (to[1] / d) * (d - keep), s.pos[2] + (to[2] / d) * (d - keep)];
    speed = 1.6;
  } else if (s.mood === "eating") {
    goal = s.pos;
    speed = 0;
  } else {
    s.wanderT -= dt;
    if (s.wanderT <= 0 || len([s.wander[0] - s.pos[0], s.wander[1] - s.pos[1], s.wander[2] - s.pos[2]]) < 0.6) {
      s.wander = [0, 1, 2].map((i) => bounds.min[i] + 1.5 + rand(s) * (bounds.max[i] - bounds.min[i] - 3)) as V3;
      s.wanderT = 6 + rand(s) * 6;
    }
  }
  for (let i = 0; i < 3; i++) {
    goal[i] = Math.min(bounds.max[i] - 1, Math.max(bounds.min[i] + 1, goal[i]));
    const want = (goal[i] - s.pos[i]) * 0.9;
    const desired = Math.max(-speed, Math.min(speed, want));
    s.vel[i] += (desired - s.vel[i]) * (1 - Math.exp(-1.6 * dt));
    s.pos[i] += s.vel[i] * dt;
  }
}

export function feed(s: LodgerState) {
  s.mood = "eating";
  s.eatT = 2.2;
}

const TENTACLES = 6;
const SEGMENTS = 7;

export function createLodgerView() {
  const group = new THREE.Group();
  const bellMat = new THREE.MeshLambertMaterial({ color: "#a8f0dd", emissive: "#1d9a8f", flatShading: true, transparent: true, opacity: 0.82 });
  const bellGeo = new THREE.IcosahedronGeometry(0.5, 1);
  const p = bellGeo.getAttribute("position");
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.1) p.setY(i, -0.1 + (p.getY(i) + 0.1) * 0.35);
  bellGeo.computeVertexNormals();
  const bell = new THREE.Mesh(bellGeo, bellMat);
  group.add(bell);
  const coreMat = glowMaterial("#fff1c9");
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), coreMat);
  core.position.y = 0.05;
  group.add(core);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: emberTexture(), color: "#6fe9ff", transparent: true, depthWrite: false, opacity: 0.45 }));
  halo.scale.setScalar(2.2);
  group.add(halo);
  const eyes = [-1, 1].map((side) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: "#1a2138" }));
    e.position.set(side * 0.17, 0.08, 0.42);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    shine.position.set(0.02, 0.025, 0.045);
    e.add(shine);
    group.add(e);
    return e;
  });
  const lineMat = new THREE.LineBasicMaterial({ color: "#6fe9ff", transparent: true, opacity: 0.8 });
  const tentacles = Array.from({ length: TENTACLES }, (_, i) => {
    const pts = new Float32Array(SEGMENTS * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pts, 3));
    const line = new THREE.Line(g, lineMat);
    line.frustumCulled = false;
    const a = (i / TENTACLES) * Math.PI * 2;
    return { line, pts, root: new THREE.Vector3(Math.cos(a) * 0.32, -0.12, Math.sin(a) * 0.32), trail: Array.from({ length: SEGMENTS }, () => new THREE.Vector3()) };
  });
  const tentacleGroup = new THREE.Group();
  tentacles.forEach((t) => tentacleGroup.add(t.line));

  let swim = 0;
  let blink = 0;
  let initialized = false;
  const facing = new THREE.Quaternion();
  const tmp = new THREE.Vector3();
  const look = new THREE.Matrix4();

  return {
    group,
    tentacles: tentacleGroup,
    meshes: [bell, core],
    update(s: LodgerState, dt: number, time: number, toward: THREE.Vector3, dark: boolean) {
      const speed = len(s.vel);
      swim += dt * (2.2 + speed * 3);
      const pulse = Math.sin(swim);
      const eating = s.mood === "eating";
      const squash = eating ? 1 + Math.sin(time * 18) * 0.12 : 1 + pulse * 0.1;
      group.position.set(...s.pos);
      bell.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      look.lookAt(toward, group.position, new THREE.Vector3(0, 1, 0));
      facing.setFromRotationMatrix(look);
      group.quaternion.slerp(facing, 1 - Math.exp(-2 * dt));
      blink -= dt;
      if (blink < -3 - Math.sin(time) * 1.5) blink = 0.12;
      const open = blink > 0 ? 0.1 : s.mood === "content" ? 0.45 : 1;
      eyes.forEach((e) => e.scale.set(1, open, 1));
      const glow = (dark ? 1 : 0.45) + (s.mood === "content" ? 0.4 : 0) + (eating ? 0.5 : 0);
      halo.material.opacity = 0.25 * glow + 0.1 * (pulse * 0.5 + 0.5);
      coreMat.color.set("#fff1c9").multiplyScalar(0.6 + 0.4 * glow);
      bellMat.emissiveIntensity = 0.6 * glow;
      for (const t of tentacles) {
        tmp.copy(t.root).applyQuaternion(group.quaternion).add(group.position);
        if (!initialized) t.trail.forEach((p, k) => p.copy(tmp).y -= k * 0.12);
        t.trail[0].copy(tmp);
        for (let k = 1; k < SEGMENTS; k++) {
          const prev = t.trail[k - 1];
          const cur = t.trail[k];
          cur.lerp(prev, 1 - Math.exp(-9 * dt));
          cur.y -= dt * 0.25;
          cur.x += Math.sin(time * 3 + k * 0.7 + t.root.x * 8) * dt * 0.08;
          const gap = cur.distanceTo(prev);
          if (gap > 0.14) cur.sub(prev).setLength(0.14).add(prev);
        }
        t.trail.forEach((p, k) => t.pts.set([p.x, p.y, p.z], k * 3));
        t.line.geometry.getAttribute("position").needsUpdate = true;
      }
      initialized = true;
    },
  };
}
