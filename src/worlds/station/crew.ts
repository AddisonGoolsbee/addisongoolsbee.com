import * as THREE from "three";
import { assemble, chamferBox, part, type RGB } from "../../engine/style/shapes";
import { Builder, canvasTexture, color } from "./geo";
import { glowMaterial, labelPlate, meshOf } from "./parts";
import type { Collider } from "./shell";
import type { Cue } from "./sound";
import type { Target } from "./targets";

export const VENDING = new THREE.Vector3(1.0, 0, -10.6);
export const VENDING_PLACE = "station:vending";
export const CHAIN = { watch: "watch", running: "running-watch", spacetime: "spacetime", chartRight: "chart-right", chart: "chart", token: "token" } as const;

export interface CrewHooks {
  play(cue: Cue, strength?: number): void;
  has(id: string): boolean;
  give(id: string): boolean;
}

const hubWall = (deg: number, inset: number) => {
  const a = (deg * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(a) * (6 - inset), 0, -20 + Math.sin(a) * (6 - inset));
};

function clockFace() {
  const tex = canvasTexture(256, 256, (g) => {
    g.fillStyle = "#fff5dc";
    g.beginPath();
    g.arc(128, 128, 120, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1a2138";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.arc(128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96, i % 3 ? 5 : 9, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = "#1a2138";
    g.lineCap = "round";
    const hand = (turn: number, len: number, width: number) => {
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(128 + Math.sin(turn * Math.PI * 2) * len, 128 - Math.cos(turn * Math.PI * 2) * len);
      g.stroke();
    };
    hand(7.93 / 12, 54, 12);
    hand(59.4 / 60, 84, 7);
    g.fillStyle = "#ff4d6d";
    g.beginPath();
    g.arc(128, 128, 9, 0, Math.PI * 2);
    g.fill();
  });
  return new THREE.Mesh(new THREE.CircleGeometry(0.13, 24), new THREE.MeshBasicMaterial({ map: tex }));
}

function buildClock(group: THREE.Group) {
  const clock = new THREE.Group();
  clock.position.copy(hubWall(225, 0.03));
  clock.rotation.y = Math.PI / 4;
  group.add(clock);
  const plate = new Builder();
  plate.disc([0, 2.05, 0.02], [0, 0, 1], 0.42, 16, color("#363d52"));
  plate.disc([0, 2.05, 0.03], [0, 0, 1], 0.36, 16, color("#1a2138"));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    plate.box([Math.sin(a) * 0.31 - 0.015, 2.05 + Math.cos(a) * 0.31 - 0.015, 0.03], [Math.sin(a) * 0.31 + 0.015, 2.05 + Math.cos(a) * 0.31 + 0.015, 0.05], color("#8e97ad"));
  }
  plate.box([-0.012, 2.26, 0.03], [0.012, 2.34, 0.1], color("#b9bdc9"));
  clock.add(meshOf(plate));
  const tag = labelPlate("STATION TIME", 0.5, 0.09, { bg: "#363d52", fg: "#f3f2ee", size: 0.62 });
  tag.position.set(0, 1.56, 0.03);
  clock.add(tag);
  const watch = new THREE.Group();
  watch.position.set(0, 2.33, 0.11);
  clock.add(watch);
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 4, 10), new THREE.MeshLambertMaterial({ color: "#ffcf3f", flatShading: true }));
  chain.position.y = -0.04;
  watch.add(chain);
  const caseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 18), new THREE.MeshLambertMaterial({ color: "#e0a92e", flatShading: true }));
  caseMesh.rotation.x = Math.PI / 2;
  caseMesh.position.y = -0.27;
  watch.add(caseMesh);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 8), caseMesh.material);
  crown.position.y = -0.09;
  watch.add(crown);
  const face = clockFace();
  face.position.set(0, -0.27, 0.027);
  watch.add(face);
  return watch;
}

function chartTexture() {
  return canvasTexture(256, 192, (g) => {
    g.fillStyle = "#3b4f8f";
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(256, 0);
    g.lineTo(256, 192);
    for (let y = 192; y >= 0; y -= 16) g.lineTo(y % 32 ? 8 : 0, y);
    g.fill();
    g.fillStyle = "#ffcf3f";
    for (const [x, y, r] of [
      [70, 52, 7],
      [150, 38, 5],
      [196, 112, 6],
      [92, 150, 5],
    ]) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = "#ff4d6d";
    g.lineWidth = 4;
    for (const r of [22, 30]) {
      g.beginPath();
      g.arc(138, 100, r, 0, Math.PI * 2);
      g.stroke();
    }
  });
}

function buildConsole(group: THREE.Group, colliders: Collider[]) {
  const desk = new THREE.Group();
  desk.position.set(-3.1, 0, -35.9);
  group.add(desk);
  const b = new Builder();
  const rgb = (hex: string, k = 1): RGB => {
    const c = color(hex);
    return [c.r * k, c.g * k, c.b * k];
  };
  const slope = Math.atan2(0.2, 0.6);
  const onSlope = (x: number, z: number, lift: number): [number, number, number] => [x, 0.85 + ((0.3 - z) / 0.6) * 0.2 + lift * Math.cos(slope), z + lift * Math.sin(slope)];
  const parts = [
    part(chamferBox(1.62, 0.08, 0.5, 0.01), rgb("#262b48"), { at: [0, 0.04, -0.03] }),
    part(chamferBox(1.7, 0.77, 0.6, 0.02), rgb("#4b5270"), { at: [0, 0.465, 0], jitter: 0.03 }),
    part(chamferBox(1.74, 0.04, 0.05, 0.012), rgb("#363d52"), { at: [0, 0.86, 0.31] }),
    part(chamferBox(1.74, 0.05, 0.04, 0.012), rgb("#363d52"), { at: [0, 1.065, -0.31] }),
  ];
  for (const x of [-0.6, 0.6]) parts.push(part(chamferBox(0.015, 0.62, 0.012, 0.004), rgb("#363d52"), { at: [x, 0.45, 0.302] }));
  for (const y of [0.2, 0.25, 0.3]) parts.push(part(chamferBox(0.5, 0.018, 0.012, 0.004), rgb("#1a2138"), { at: [0, y, 0.302] }));
  for (let i = 0; i < 6; i++) {
    const x = -0.65 + i * 0.18;
    parts.push(part(chamferBox(0.13, 0.02, 0.11, 0.006), rgb("#1a2138"), { at: onSlope(x, 0.2, 0.004), rot: [slope, 0, 0] }));
    parts.push(part(chamferBox(0.1, 0.03, 0.08, 0.008), rgb(i % 2 ? "#ffcf3f" : "#2fc6b3"), { at: onSlope(x, 0.2, 0.02), rot: [slope, 0, 0] }));
  }
  b.add(assemble(parts));
  b.quad([-0.85, 0.85, 0.3], [0.85, 0.85, 0.3], [0.85, 1.05, -0.3], [-0.85, 1.05, -0.3], color("#363d52"));
  b.tri([-0.85, 0.85, 0.3], [-0.85, 1.05, -0.3], [-0.85, 0.85, -0.3], color("#363d52"));
  b.tri([0.85, 0.85, 0.3], [0.85, 0.85, -0.3], [0.85, 1.05, -0.3], color("#363d52"));
  b.box([-0.85, 0.85, -0.32], [0.85, 1.05, -0.3], color("#363d52"));
  b.box([0.2, 0.96, -0.17], [0.62, 0.99, -0.13], color("#0a0e1f"));
  desk.add(meshOf(b));
  const screen = labelPlate("NAV · NO FIX", 0.7, 0.22, { bg: "#0a0e1f", fg: "#2fc6b3", size: 0.5 });
  screen.position.set(-0.35, 0.962, -0.02);
  screen.rotation.x = -Math.PI / 2 + Math.atan2(0.2, 0.6);
  desk.add(screen);
  const title = labelPlate("NAVIGATION", 0.7, 0.12, { bg: "#ffcf3f", fg: "#1a2138", size: 0.7 });
  title.position.set(0, 0.7, 0.305);
  desk.add(title);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.26), new THREE.MeshBasicMaterial({ map: chartTexture(), side: THREE.DoubleSide }));
  sheet.position.set(0.41, 1.1, -0.15);
  sheet.rotation.set(-0.35, 0.12, 0.05);
  desk.add(sheet);
  colliders.push({ center: [-3.1, 0.52, -35.9], half: [0.85, 0.52, 0.3], yaw: 0 });
  return sheet;
}

function sticker() {
  const tex = canvasTexture(64, 64, (g) => {
    g.fillStyle = "#fff5dc";
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#e0a92e";
    g.beginPath();
    g.arc(32, 32, 22, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff5dc";
    g.beginPath();
    g.arc(32, 32, 8, 0, Math.PI * 2);
    g.fill();
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06), new THREE.MeshBasicMaterial({ map: tex }));
}

function spiral() {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2 * 4;
    pts.push(new THREE.Vector3(Math.cos(a) * 0.05, Math.sin(a) * 0.05, -(i / 40) * 0.42));
  }
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.006, 4), new THREE.MeshLambertMaterial({ color: "#b9bdc9" }));
}

function buildVending(group: THREE.Group, colliders: Collider[]) {
  const m = new THREE.Group();
  m.position.copy(VENDING);
  m.rotation.y = -Math.PI / 2;
  group.add(m);
  const b = new Builder();
  const red = color("#c8384f");
  b.box([-0.48, 0, -0.32], [-0.42, 1.95, 0.26], red);
  b.box([-0.48, 0, -0.32], [0.48, 1.95, -0.28], red);
  b.box([0.14, 0, -0.32], [0.48, 1.95, 0.26], red);
  b.box([-0.48, 0, -0.32], [0.48, 0.55, 0.26], red);
  b.box([-0.48, 1.85, -0.32], [0.48, 1.95, 0.26], red);
  b.box([-0.42, 0.55, -0.28], [0.14, 1.85, -0.27], color("#2a3150"));
  b.box([-0.42, 0.12, 0.26], [0.42, 0.42, 0.3], color("#1a2138"));
  b.box([-0.36, 0.16, 0.3], [0.1, 0.36, 0.31], color("#05070f"));
  b.box([0.18, 0.55, 0.26], [0.44, 1.85, 0.3], color("#8e2236"));
  b.box([0.26, 1.08, 0.3], [0.36, 1.18, 0.33], color("#363d52"));
  b.box([0.295, 1.1, 0.33], [0.325, 1.16, 0.335], color("#05070f"));
  for (let i = 0; i < 9; i++) b.box([0.2 + (i % 3) * 0.08, 0.7 + Math.floor(i / 3) * 0.08, 0.3], [0.25 + (i % 3) * 0.08, 0.75 + Math.floor(i / 3) * 0.08, 0.32], color("#f3f2ee"));
  b.box([-0.48, 1.95, -0.32], [0.48, 2.05, 0.3], color("#ffcf3f"));
  m.add(meshOf(b));
  const brand = labelPlate("COLD · SNACKS · ORBIT", 0.9, 0.08, { bg: "#ffcf3f", fg: "#1a2138", size: 0.7 });
  brand.position.set(0, 2.0, 0.305);
  m.add(brand);
  const screen = labelPlate("EXACT CHANGE", 0.25, 0.07, { bg: "#0a0e1f", fg: "#ff7a8a", size: 0.4 });
  screen.position.set(0.31, 1.4, 0.305);
  m.add(screen);
  const tag = sticker();
  tag.position.set(0.31, 1.25, 0.305);
  tag.rotation.z = -0.15;
  m.add(tag);
  const spirals: THREE.Mesh[] = [];
  const ice: THREE.Mesh[] = [];
  const iceMat = new THREE.MeshLambertMaterial({ color: "#cdf3ff", transparent: true, opacity: 0.85, flatShading: true, emissive: "#3c6f86" });
  for (let row = 0; row < 4; row++) {
    const y = 0.72 + row * 0.3;
    for (let col = 0; col < 3; col++) {
      const s = spiral();
      s.position.set(-0.32 + col * 0.18, y + 0.02, 0.22);
      m.add(s);
      spirals.push(s);
      if (row === 1)
        for (let k = 0; k < 3; k++) {
          const cube = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), iceMat);
          cube.position.set(-0.32 + col * 0.18, y + 0.0, 0.16 - k * 0.12);
          cube.rotation.set(0.2 * k, 0.4 * col, 0);
          m.add(cube);
          ice.push(cube);
        }
    }
  }
  const shelves = new Builder();
  for (let row = 0; row < 4; row++) {
    const y = 0.72 + row * 0.3;
    shelves.box([-0.42, y - 0.05, -0.28], [0.14, y - 0.04, 0.24], color("#4b5270"));
  }
  m.add(meshOf(shelves));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 1.3), new THREE.MeshBasicMaterial({ color: "#9fd6ff", transparent: true, opacity: 0.12, depthWrite: false }));
  glass.position.set(-0.14, 1.2, 0.275);
  m.add(glass);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 1.26), glowMaterial("#9fd6ff", 0.16));
  glow.position.set(-0.14, 1.2, 0.268);
  m.add(glow);
  const coin = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.009, 4, 10), new THREE.MeshLambertMaterial({ color: "#e0a92e", flatShading: true }));
  coin.visible = false;
  m.add(coin);
  const drop = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), iceMat);
  drop.visible = false;
  m.add(drop);
  colliders.push({ center: [VENDING.x, 1.0, VENDING.z], half: [0.3, 1.0, 0.48], yaw: 0 });
  return { group: m, screen, spirals, ice, coin, drop };
}

export function createCrew(scene: THREE.Scene, hooks: CrewHooks) {
  const group = new THREE.Group();
  scene.add(group);
  const colliders: Collider[] = [];
  const watch = buildClock(group);
  const sheet = buildConsole(group, colliders);
  const vending = buildVending(group, colliders);
  let vend = -1;
  const iceRow = vending.ice.filter((_, i) => i % 3 === 0);
  const screenMat = vending.screen.material as THREE.MeshBasicMaterial;

  const targets: Target[] = [
    {
      id: "clock-watch",
      label: () => "Watch",
      meshes: [watch],
      enabled: () => watch.visible,
      press: () => {
        if (hooks.give(CHAIN.watch)) {
          hooks.play("pickup");
          watch.visible = false;
        }
      },
    },
    {
      id: "nav-chart",
      label: () => "Chart",
      meshes: [sheet],
      enabled: () => sheet.visible,
      press: () => {
        if (hooks.give(CHAIN.chartRight)) {
          hooks.play("pickup");
          sheet.visible = false;
        }
      },
    },
    {
      id: "vending",
      label: () => "Vending machine",
      meshes: [vending.group],
    },
  ];

  return {
    colliders,
    targets,
    vend() {
      vend = 0;
      hooks.play("beep", 0.6);
    },
    update(dt: number, time: number, calm: boolean) {
      watch.visible = !hooks.has(CHAIN.watch) && !hooks.has(CHAIN.running) && !hooks.has(CHAIN.spacetime);
      sheet.visible = !hooks.has(CHAIN.chartRight) && !hooks.has(CHAIN.chart);
      watch.rotation.z = calm ? 0 : Math.sin(time * 0.9) * 0.04;
      screenMat.color.setScalar(calm ? 1 : Math.sin(time * 23) > -0.7 && Math.sin(time * 3.1) > -0.85 ? 1 : 0.25);
      if (vend < 0) return;
      const was = vend;
      vend += dt;
      const t = vend;
      vending.coin.visible = t < 0.25;
      vending.coin.position.set(0.31, 1.13 - Math.min(1, t / 0.25) * 0.3, 0.29);
      const spin = Math.min(1, Math.max(0, (t - 0.2) / 0.4));
      const row = vending.spirals.slice(3, 6);
      row[0].rotation.z = -spin * Math.PI * 2;
      const front = iceRow[0];
      if (t > 0.2 && t < 0.6) front.position.z = 0.16 + spin * 0.12;
      if (t >= 0.6) {
        front.visible = false;
        vending.drop.visible = true;
        const f = Math.min(1, (t - 0.6) / 0.22);
        vending.drop.position.set(-0.32, 1.02 - f * f * 0.78, 0.25);
        vending.drop.rotation.x = f * 2;
      }
      if (was < 0.82 && t >= 0.82) hooks.play("clunk", 0.8);
      if (t > 2.4) {
        vend = -1;
        vending.drop.visible = false;
        front.visible = true;
        front.position.z = 0.16;
      }
    },
  };
}
