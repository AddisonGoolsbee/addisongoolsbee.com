import * as THREE from "three";
import { Builder, canvasTexture, color } from "./geo";
import { emberTexture, glowMaterial, meshOf } from "./parts";
import type { Cue } from "./sound";
import type { Target } from "./targets";

export interface NookHooks {
  play(cue: Cue, strength?: number): void;
  toast(text: string): void;
  takeFuse(): void;
  takeRation(): void;
  hasFuse(): boolean;
  hasRation(): boolean;
  pried(): void;
  song(): void;
}

function drawing(kind: "lodger" | "map" | "moon") {
  return canvasTexture(256, 192, (g) => {
    g.fillStyle = "#fff5dc";
    g.fillRect(0, 0, 256, 192);
    g.strokeStyle = "#303f6f";
    g.fillStyle = "#303f6f";
    g.lineWidth = 5;
    g.lineCap = "round";
    if (kind === "lodger") {
      g.beginPath();
      g.arc(128, 90, 46, Math.PI, 0);
      g.lineTo(174, 104);
      g.lineTo(82, 104);
      g.closePath();
      g.stroke();
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.moveTo(92 + i * 18, 106);
        g.quadraticCurveTo(84 + i * 18, 140, 98 + i * 18, 170);
        g.stroke();
      }
      g.beginPath();
      g.arc(112, 84, 5, 0, Math.PI * 2);
      g.arc(144, 84, 5, 0, Math.PI * 2);
      g.fill();
      g.font = "600 24px Fredoka, Nunito, sans-serif";
      g.fillText("my lodger", 14, 30);
    } else if (kind === "map") {
      g.strokeRect(30, 70, 40, 30);
      g.strokeRect(70, 78, 70, 14);
      g.beginPath();
      g.arc(170, 85, 30, 0, Math.PI * 2);
      g.stroke();
      g.strokeRect(205, 70, 40, 30);
      g.fillStyle = "#ff4d6d";
      g.font = "700 26px Fredoka, Nunito, sans-serif";
      g.fillText("x 7", 212, 130);
      g.fillStyle = "#303f6f";
      g.font = "600 20px Fredoka, Nunito, sans-serif";
      g.fillText("cell in the bay, crate 7", 14, 172);
    } else {
      g.beginPath();
      g.arc(128, 96, 60, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(110, 80, 12, 0, Math.PI * 2);
      g.arc(150, 112, 8, 0, Math.PI * 2);
      g.stroke();
      g.font = "600 22px Fredoka, Nunito, sans-serif";
      g.fillText("it feeds on rations", 34, 182);
    }
  });
}

export function createNookView(scene: THREE.Scene, pried: boolean, hooks: NookHooks) {
  const group = new THREE.Group();
  scene.add(group);

  const panelB = new Builder();
  panelB.box([-0.03, 0, -0.6], [0.03, 1.1, 0.6], color("#b9bcc6"));
  panelB.box([0.03, 0.85, -0.45], [0.05, 0.95, 0.45], color("#ffcf3f"));
  for (const [y, z] of [[0.1, -0.5], [0.1, 0.5], [1.0, 0.5]]) panelB.box([0.03, y - 0.03, z - 0.03], [0.06, y + 0.03, z + 0.03], color("#4b5270"));
  const panel = meshOf(panelB);
  panel.position.set(-1.29, 0, -7);
  panel.rotation.set(0.02, 0, -0.035);
  group.add(panel);
  const wiggle = { value: 0, vel: 0 };
  let pries = pried ? 3 : 0;
  panel.visible = !pried;

  const fuse = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 8), glowMaterial("#fff5dc"));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 8), glowMaterial("#ffcf3f"));
  const cap2 = cap.clone();
  cap.position.y = 0.09;
  cap2.position.y = -0.09;
  fuse.add(glass, cap, cap2);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.02), new THREE.MeshLambertMaterial({ color: "#e9dcb4", flatShading: true }));
  tape.position.z = 0.04;
  fuse.add(tape);
  fuse.position.set(-1.85, 0.6, -7.54);
  fuse.rotation.z = 0.15;
  fuse.visible = !hooks.hasFuse();
  group.add(fuse);

  const ration = new THREE.Group();
  const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.12), new THREE.MeshLambertMaterial({ color: "#ff4d6d", flatShading: true }));
  const bite = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.1), new THREE.MeshLambertMaterial({ color: "#c9a24a", flatShading: true }));
  bite.position.x = 0.16;
  ration.add(wrap, bite);
  ration.position.set(-3.35, 0.93, -11.8);
  ration.rotation.y = 0.5;
  ration.visible = !hooks.hasRation();
  group.add(ration);

  const papers = (["lodger", "map", "moon"] as const).map((kind, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.46), new THREE.MeshBasicMaterial({ map: drawing(kind), color: "#c8b8a8" }));
    m.position.set(-6.6 + i * 1.0, 1.45 + (i % 2) * 0.12, -12.48);
    m.rotation.z = (i - 1) * 0.06;
    group.add(m);
    return m;
  });

  const lights: THREE.Mesh[] = [];
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), glowMaterial(["#ffcf3f", "#ff4d6d", "#7fe283", "#6fe9ff"][i % 4]));
    bulb.position.set(-7.9 + t * 4.7, 2.15 - Math.sin(t * Math.PI) * 0.25, -12.42);
    group.add(bulb);
    lights.push(bulb);
  }
  const glowHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: emberTexture(), color: "#ffcf3f", transparent: true, depthWrite: false, opacity: 0.25 }));
  glowHalo.scale.set(5, 1.6, 1);
  glowHalo.position.set(-5.5, 2.0, -12.3);
  group.add(glowHalo);

  const playerB = new Builder();
  playerB.box([-0.18, 0, -0.1], [0.18, 0.16, 0.1], color("#303f6f"));
  playerB.box([-0.12, 0.05, 0.1], [0.12, 0.13, 0.11], color("#0a0e1f"));
  playerB.box([-0.16, 0.16, -0.02], [-0.1, 0.19, 0.02], color("#ffcf3f"));
  const tape2 = meshOf(playerB);
  tape2.position.set(-5.0, 0.7, -12.2);
  group.add(tape2);
  let songCooldown = 0;

  const targets: Target[] = [
    {
      id: "loose-panel",
      label: () => (pries === 0 ? "Wall panel · one screw missing" : "Wall panel · nearly off"),
      verb: () => "Pry",
      meshes: [panel],
      enabled: () => pries < 3,
      press: () => {
        pries++;
        wiggle.vel += 9;
        hooks.play("pry");
        if (pries >= 3) {
          panel.visible = false;
          hooks.play("clatter");
          hooks.pried();
        }
        return null;
      },
    },
    {
      id: "taped-fuse",
      label: () => "A spare fuse, taped inside the duct",
      verb: () => "Take",
      meshes: [fuse],
      reach: 2.4,
      enabled: () => fuse.visible && pries >= 3,
      press: () => {
        fuse.visible = false;
        hooks.takeFuse();
        return null;
      },
    },
    {
      id: "ration",
      label: () => "Half a ration bar",
      verb: () => "Take",
      meshes: [ration],
      enabled: () => ration.visible,
      press: () => {
        ration.visible = false;
        hooks.takeRation();
        return null;
      },
    },
    {
      id: "tape-player",
      label: () => "A tape player · one tape, very worn",
      verb: () => "Play",
      meshes: [tape2],
      press: () => {
        if (songCooldown <= 0) {
          songCooldown = 6;
          hooks.song();
        }
        return null;
      },
    },
    ...papers.map(
      (p, i): Target => ({
        id: `drawing-${i}`,
        label: () => ["A drawing: 'my lodger'", "A map of the station, crate 7 circled", "'it feeds on rations'"][i],
        verb: () => "Look",
        meshes: [p],
        press: () => null,
      }),
    ),
  ];

  return {
    targets,
    panel,
    update(dt: number, time: number) {
      wiggle.vel += (-160 * wiggle.value - 7 * wiggle.vel) * dt;
      wiggle.value += wiggle.vel * dt;
      panel.rotation.y = wiggle.value * 0.02 * (1 + pries);
      panel.position.x = -1.29 + pries * 0.03;
      lights.forEach((l, i) => l.scale.setScalar(0.8 + 0.4 * (0.5 + 0.5 * Math.sin(time * 2 + i * 1.3))));
      songCooldown -= dt;
    },
  };
}
