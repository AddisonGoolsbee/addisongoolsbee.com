import * as THREE from "three";
import { palette } from "../../palette";
import type { Sound } from "./audio";
import { Builder, canvasTexture, color, litMaterial } from "./geo";
import { ARCHIVE, aroundArchive } from "./layout";

export const TUBE_ANGLE = 121;

const NOTES = [
  "Upstairs: Received one empty capsule. Filed under misc.",
  "Upstairs: Who is down there? Knock twice if you're a version.",
  "Upstairs: Please stop sending air. We have plenty of air.",
  "Upstairs: Your capsule is very important to us.",
  "Upstairs is collecting lint again. Don't ask.",
  "Upstairs: The v0.1 people say it took more than an hour.",
  "Upstairs: Sent back with a little extra air. No charge.",
  "Upstairs: We're running low on capsules up here too.",
];

const BRASS = color("#c9a14a");
const DARK = color("#2b2f3a");
const LOW = 1.06;
const HIGH = 3.4;

function signTexture() {
  return canvasTexture(256, 96, (g) => {
    g.fillStyle = "#2a1f0e";
    g.fillRect(0, 0, 256, 96);
    g.strokeStyle = palette.gold;
    g.lineWidth = 5;
    g.strokeRect(5, 5, 246, 86);
    g.fillStyle = palette.gold;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "600 30px Fredoka, Nunito, sans-serif";
    g.fillText("PNEUMATIC POST", 128, 36);
    g.font = "600 22px Fredoka, Nunito, sans-serif";
    g.fillText("↑ UPSTAIRS ↑", 128, 68);
  });
}

export const INTAKE = { x: 0.26, y0: 0.86, y1: 1.36, z0: 0.06, z1: 0.44 };

export function capsule(body: THREE.Color, band: THREE.Color) {
  const b = new Builder();
  b.cylinder([0, -0.14, 0], 0.07, 0.07, 0.28, 10, body, { caps: true });
  b.cylinder([0, -0.03, 0], 0.074, 0.074, 0.06, 10, band);
  b.cylinder([0, 0.14, 0], 0.05, 0.02, 0.04, 8, body.clone().multiplyScalar(0.8), { caps: true });
  return new THREE.Mesh(b.geometry(), litMaterial());
}

export type TubeCargo = "plain" | "express";

export function createTube(play: (s: Sound, k?: number) => void) {
  const spot = aroundArchive(TUBE_ANGLE, ARCHIVE.r - 0.08);
  const group = new THREE.Group();
  group.position.set(spot.x, 0, spot.z);
  group.rotation.y = spot.facing;

  const b = new Builder();
  b.box([-0.34, 0.72, 0], [0.34, 0.8, 0.44], BRASS.clone().multiplyScalar(0.8));
  b.box([-0.34, 1.36, 0], [0.34, 1.46, 0.44], BRASS.clone().multiplyScalar(0.8));
  for (const x of [-0.34, 0.26]) b.box([x, 0.8, 0], [x + 0.08, 1.36, 0.44], BRASS);
  b.box([-0.26, 0.8, 0], [0.26, 1.36, 0.06], DARK);
  b.box([-0.26, 0.8, 0.06], [0.26, 0.86, 0.44], DARK.clone().multiplyScalar(1.4));
  b.cylinder([0, 1.46, 0.22], 0.11, 0.11, 0.3, 10, BRASS, { caps: true });
  b.cylinder([0, 2.92, 0.22], 0.11, 0.11, 0.3, 10, BRASS, { caps: true });
  b.cylinder([0, 3.22, 0.22], 0.1, 0.1, 0.18, 10, BRASS);
  b.box([-0.12, 3.3, -0.05], [0.12, 3.52, 0.34], BRASS.clone().multiplyScalar(0.9));
  for (const y of [1.0, 2.2, 3.0]) b.box([-0.2, y, -0.02], [0.2, y + 0.04, 0.12], DARK);
  b.box([0.34, 1.0, 0.18], [0.4, 1.12, 0.3], DARK);
  const frame = new THREE.Mesh(b.geometry(), litMaterial());
  group.add(frame);

  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 1.16, 12, 1, true),
    new THREE.MeshLambertMaterial({ color: "#a9d8e8", transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
  );
  glass.position.set(0, 2.34, 0.22);
  group.add(glass);

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.19), new THREE.MeshLambertMaterial({ map: signTexture() }));
  sign.position.set(-0.52, 1.86, 0.03);
  group.add(sign);

  const lever = new THREE.Group();
  lever.position.set(0.4, 1.06, 0.24);
  const lb = new Builder();
  lb.box([0, -0.02, -0.02], [0.06, 0.24, 0.02], DARK);
  lb.cylinder([0.03, 0.24, 0], 0.045, 0.045, 0.06, 8, color(palette.berry), { caps: true });
  lever.add(new THREE.Mesh(lb.geometry(), litMaterial()));
  group.add(lever);

  const plain = capsule(color("#9aa3b5"), color(palette.turquoise));
  const express = capsule(color(palette.gold), color(palette.berry));
  for (const c of [plain, express]) {
    c.position.set(0, LOW, 0.22);
    c.visible = false;
    group.add(c);
  }

  let t = -1;
  let loaded = false;
  let cargo: TubeCargo = "plain";
  let done: (() => void) | null = null;
  let note = Math.floor(Math.random() * NOTES.length);
  const marks = { load: 0.3, up: 0.8, back: 2.4, down: 2.85 };
  let passed = 0;
  let pulled = 0;
  let held = false;
  const PULL = 1.1;


  return {
    group,
    lever,
    leverAxis: new THREE.Vector3(0, 0, -1),
    get idle() {
      return t < 0;
    },
    get pulled() {
      return pulled >= PULL - 0.05;
    },
    get loaded() {
      return loaded;
    },
    loadedCapsule: plain,
    unload() {
      loaded = false;
      plain.visible = false;
    },
    holds(world: THREE.Vector3) {
      const p = group.worldToLocal(world.clone());
      return Math.abs(p.x) < INTAKE.x && p.y > INTAKE.y0 - 0.04 && p.y < INTAKE.y1 && p.z > INTAKE.z0 && p.z < INTAKE.z1 + 0.02;
    },
    load() {
      loaded = true;
      plain.visible = true;
      plain.position.y = LOW;
      plain.scale.setScalar(1);
      play("hatch", 0.5);
    },
    puff() {
      play("hiss", 0.4);
    },
    mouth() {
      return group.localToWorld(new THREE.Vector3(0, LOW, (INTAKE.z0 + INTAKE.z1) / 2));
    },
    pull(a: number) {
      if (t >= 0) return 0;
      held = true;
      const next = Math.max(0, Math.min(PULL, pulled + a));
      const taken = next - pulled;
      pulled = next;
      lever.rotation.z = -pulled;
      return taken;
    },
    letGo() {
      held = false;
    },
    send(kind: TubeCargo, then: () => void) {
      if (t >= 0 || !loaded) return;
      t = 0;
      passed = 0;
      cargo = kind;
      done = then;
      loaded = false;
      play("hatch", 0.6);
    },
    note() {
      note = (note + 1 + Math.floor(Math.random() * (NOTES.length - 1))) % NOTES.length;
      return NOTES[note];
    },
    update(dt: number) {
      if (t < 0) {
        if (!held && pulled > 0) {
          pulled *= Math.exp(-dt * 9);
          lever.rotation.z = -pulled;
        }
        return;
      }
      t += dt;
      const cross = (mark: number, fn: () => void, i: number) => {
        if (t >= mark && passed === i) {
          passed++;
          fn();
        }
      };
      cross(marks.load, () => play("whoosh"), 0);
      cross(marks.up, () => play("thud", 0.25), 1);
      cross(marks.back, () => play("whoosh", 0.6), 2);
      cross(
        marks.down,
        () => {
          play("thud", 0.9);
          play("hatch", 0.5);
        },
        3,
      );
      pulled = t < marks.up ? PULL : Math.max(0, 1 - (t - marks.up) / 0.4) * PULL;
      lever.rotation.z = -pulled;
      if (t < marks.load) plain.position.y = LOW;
      else if (t < marks.up) {
        plain.scale.setScalar(1);
        const u = (t - marks.load) / (marks.up - marks.load);
        plain.position.y = LOW + (HIGH - LOW) * u * u;
        plain.visible = u < 0.98;
      } else if (t < marks.back) plain.visible = false;
      else if (t < marks.down) {
        const live = cargo === "express" ? express : plain;
        live.visible = true;
        live.scale.setScalar(1);
        const u = (t - marks.back) / (marks.down - marks.back);
        live.position.y = HIGH - (HIGH - LOW) * u * u;
      } else {
        express.visible = false;
        plain.visible = true;
        plain.position.y = LOW;
        loaded = true;
        t = -1;
        const fn = done;
        done = null;
        fn?.();
      }
    },
  };
}

