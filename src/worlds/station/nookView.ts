import * as THREE from "three";
import { Builder, canvasTexture, color } from "./geo";
import { emberTexture, glowMaterial, meshOf, Puffs } from "./parts";
import type { Cue } from "./sound";
import type { Target } from "./targets";

export interface NookHooks {
  play(cue: Cue, strength?: number): void;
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
    } else {
      g.fillStyle = "#1a2138";
      g.fillRect(0, 0, 256, 192);
      g.strokeStyle = "#fff5dc";
      g.fillStyle = "#fff5dc";
      g.beginPath();
      g.arc(196, 40, 18, 0.6, Math.PI * 1.6);
      g.stroke();
      g.beginPath();
      g.moveTo(40, 170);
      g.lineTo(40, 110);
      g.lineTo(28, 96);
      g.moveTo(40, 110);
      g.lineTo(58, 100);
      g.lineTo(84, 92);
      g.stroke();
      g.beginPath();
      g.arc(40, 92, 10, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = "#ff4d6d";
      g.fillRect(84, 86, 26, 10);
      g.strokeStyle = "#a8f0dd";
      g.beginPath();
      g.arc(150, 88, 24, Math.PI, 0);
      g.lineTo(174, 98);
      g.lineTo(126, 98);
      g.closePath();
      g.stroke();
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.moveTo(132 + i * 12, 100);
        g.quadraticCurveTo(128 + i * 12, 120, 136 + i * 12, 138);
        g.stroke();
      }
    }
  });
}

function calendar() {
  return canvasTexture(192, 224, (g) => {
    g.fillStyle = "#fff5dc";
    g.fillRect(0, 0, 192, 224);
    g.fillStyle = "#ff4d6d";
    g.fillRect(0, 0, 192, 40);
    g.fillStyle = "#fff5dc";
    g.font = "700 24px Fredoka, Nunito, sans-serif";
    g.textAlign = "center";
    g.fillText("MONTH 14", 96, 29);
    g.strokeStyle = "#303f6f";
    g.lineWidth = 3;
    for (let d = 0; d < 30; d++) {
      const x = 14 + (d % 6) * 28;
      const y = 56 + Math.floor(d / 6) * 32;
      if (d < 23) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 18, y + 20);
        g.moveTo(x + 18, y);
        g.lineTo(x, y + 20);
        g.stroke();
      }
      if (d === 26) {
        g.strokeStyle = "#ff4d6d";
        g.beginPath();
        g.arc(x + 9, y + 10, 14, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = "#303f6f";
      }
    }
  });
}

function crane(hex: string) {
  const b = new Builder();
  const c = color(hex);
  b.tri([0, 0, -0.07], [0.09, 0.015, 0], [0, 0, 0.07], c);
  b.tri([0, 0, 0.07], [0.09, 0.015, 0], [0, 0, -0.07], c);
  b.tri([0, 0, -0.07], [-0.09, 0.015, 0], [0, 0, 0.07], c);
  b.tri([0, 0, 0.07], [-0.09, 0.015, 0], [0, 0, -0.07], c);
  b.tri([0, 0, 0.07], [0, 0.07, 0.1], [0, 0.01, 0.03], c);
  b.tri([0, 0.01, 0.03], [0, 0.07, 0.1], [0, 0, 0.07], c);
  b.tri([0, 0, -0.07], [0, 0.06, -0.11], [0, 0.01, -0.03], c);
  b.tri([0, 0.01, -0.03], [0, 0.06, -0.11], [0, 0, -0.07], c);
  return meshOf(b);
}

const PRY = 0.08;
const OUT = new THREE.Vector3(1, 0, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const tmpSteam = new THREE.Vector3();
const tmpVel = new THREE.Vector3();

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
  let strain = 0;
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

  const blanket = new Builder();
  blanket.box([-7.85, 0.6, -12.35], [-6.15, 0.68, -11.1], color("#ff9f43"));
  blanket.box([-7.4, 0.68, -12.2], [-6.5, 0.78, -11.4], color("#ff9f43"));
  blanket.box([-7.8, 0.6, -10.95], [-7.0, 0.72, -10.65], color("#fff5dc"));
  for (let i = 0; i < 4; i++) blanket.box([-7.86 + i * 0.44, 0.6, -12.36], [-7.66 + i * 0.44, 0.69, -11.09], color("#ffcf3f"));
  group.add(meshOf(blanket));

  const fanB = new Builder();
  fanB.box([-0.1, 0, -0.08], [0.1, 0.03, 0.08], color("#2fc6b3"));
  fanB.box([-0.015, 0.03, -0.015], [0.015, 0.22, 0.015], color("#b9bcc6"));
  const fan = meshOf(fanB);
  fan.position.set(-4.45, 0.7, -12.2);
  group.add(fan);
  const head = new THREE.Group();
  head.position.set(0, 0.26, 0.02);
  fan.add(head);
  const cage = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 4, 14), new THREE.MeshLambertMaterial({ color: "#b9bcc6", flatShading: true }));
  head.add(cage);
  const blades = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.085, 0.006), new THREE.MeshLambertMaterial({ color: "#fff5dc", flatShading: true }));
    blade.position.y = 0.045;
    const arm = new THREE.Group();
    arm.rotation.z = (i / 3) * Math.PI * 2;
    arm.add(blade);
    blades.add(arm);
  }
  head.add(blades);
  const ribbons = ["#ff4d6d", "#ffcf3f", "#7fe283"].map((hex, i) => {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.16), new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide }));
    r.geometry.translate(0, -0.08, 0);
    const pivot = new THREE.Group();
    pivot.position.set(-0.05 + i * 0.05, 0.09, 0.02);
    pivot.add(r);
    head.add(pivot);
    return pivot;
  });
  let swivel = 0;
  let aiming = false;
  let button = 0;

  const mobile = new THREE.Group();
  mobile.position.set(-7.0, 2.3, -11.6);
  group.add(mobile);
  const thread = new THREE.MeshBasicMaterial({ color: "#e9dcb4" });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.01, 0.01), thread);
  bar.position.y = -0.35;
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.35, 0.006), thread);
  top.position.y = -0.175;
  mobile.add(bar, top);
  const cranes = ["#ff4d6d", "#2fc6b3", "#ffcf3f", "#a26bff"].map((hex, i) => {
    const hang = new THREE.Group();
    hang.position.set(-0.3 + i * 0.2, -0.35, 0);
    const len = 0.18 + (i % 2) * 0.12;
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.004, len, 0.004), thread);
    t.position.y = -len / 2;
    const bird = crane(hex);
    bird.position.y = -len;
    hang.add(t, bird);
    mobile.add(hang);
    return { hang, bird, phase: i * 1.7 };
  });
  const sway = { value: 0, vel: 0 };

  const mug = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.11, 8), new THREE.MeshLambertMaterial({ color: "#2fc6b3", flatShading: true }));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 4, 8), new THREE.MeshLambertMaterial({ color: "#2fc6b3", flatShading: true }));
  handle.position.x = 0.055;
  const cocoa = new THREE.Mesh(new THREE.CircleGeometry(0.044, 8), new THREE.MeshLambertMaterial({ color: "#6b3f26" }));
  cocoa.rotation.x = -Math.PI / 2;
  cocoa.position.y = 0.045;
  mug.add(cup, handle, cocoa);
  mug.position.set(-3.3, 0.955, -11.35);
  group.add(mug);
  const steam = new Puffs(18, "#fff5dc", 0.09, emberTexture(), 0.6);
  group.add(steam.points);
  let steamT = 0;

  const lava = new THREE.Group();
  const lavaBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.14, 6), new THREE.MeshLambertMaterial({ color: "#303f6f", flatShading: true }));
  lavaBase.position.y = 0.07;
  const lavaGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.34, 8), glowMaterial("#a26bff", 0.45));
  lavaGlass.position.y = 0.31;
  const lavaCap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.06, 6), new THREE.MeshLambertMaterial({ color: "#303f6f", flatShading: true }));
  lavaCap.position.y = 0.51;
  lava.add(lavaBase, lavaGlass, lavaCap);
  const blobs = [0, 1, 2].map((i) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.025 + i * 0.006, 0), glowMaterial("#ff9f43"));
    lava.add(m);
    return m;
  });
  lava.position.set(-7.65, 0, -9.35);
  group.add(lava);
  const lavaHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: emberTexture(), color: "#a26bff", transparent: true, depthWrite: false, opacity: 0.35 }));
  lavaHalo.scale.set(0.8, 0.9, 1);
  lavaHalo.position.set(-7.65, 0.32, -9.35);
  group.add(lavaHalo);

  const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.42), new THREE.MeshBasicMaterial({ map: calendar(), color: "#d8c8b8" }));
  cal.position.set(-7.98, 1.45, -10.05);
  cal.rotation.y = Math.PI / 2;
  group.add(cal);

  const targets: Target[] = [
    {
      id: "loose-panel",
      label: () => "Wall panel",
      meshes: [panel],
      enabled: () => pries < 3,
      grip: {
        motion: { kind: "slide", axis: OUT },
        move: (d) => {
          const next = Math.min(PRY, Math.max(0, strain + d));
          const applied = next - strain;
          strain = next;
          wiggle.vel += Math.abs(applied) * 40;
          if (strain >= PRY && pries < 3) {
            strain = 0;
            pries++;
            hooks.play("pry");
            if (pries >= 3) {
              panel.visible = false;
              hooks.play("clatter");
              hooks.pried();
            }
          }
          return applied;
        },
        end: () => (strain = 0),
      },
    },
    {
      id: "taped-fuse",
      label: () => "Fuse",
      meshes: [fuse],
      reach: 2.4,
      enabled: () => fuse.visible && pries >= 3,
      press: () => {
        fuse.visible = false;
        hooks.takeFuse();
      },
    },
    {
      id: "ration",
      label: () => "Ration bar",
      meshes: [ration],
      enabled: () => ration.visible,
      press: () => {
        ration.visible = false;
        hooks.takeRation();
      },
    },
    {
      id: "tape-player",
      label: () => "Tape player",
      meshes: [tape2],
      grip: {
        motion: { kind: "slide", axis: DOWN },
        move: (d) => {
          const next = Math.min(0.03, Math.max(0, button + d));
          const applied = next - button;
          button = next;
          if (button >= 0.025 && songCooldown <= 0) {
            songCooldown = 6;
            hooks.song();
          }
          return applied;
        },
        end: () => (button = 0),
      },
    },
    {
      id: "desk-fan",
      label: () => "Desk fan",
      meshes: [fan],
      grip: {
        motion: { kind: "turn", axis: UP, center: fan.position },
        start: () => (aiming = true),
        move: (angle) => {
          const next = Math.min(1.2, Math.max(-1.2, swivel + angle));
          const applied = next - swivel;
          swivel = next;
          return applied;
        },
        end: () => (aiming = false),
      },
    },
    {
      id: "crane-mobile",
      label: () => "Paper cranes",
      meshes: [mobile],
      grip: {
        motion: { kind: "turn", axis: UP, center: mobile.position },
        move: (angle) => {
          sway.value += angle;
          sway.vel = angle * 30;
        },
      },
    },
    {
      id: "nook-mug",
      label: () => "Mug",
      meshes: [mug],
    },
    {
      id: "lava-lamp",
      label: () => "Lava lamp",
      meshes: [lava],
    },
    {
      id: "nook-calendar",
      label: () => "Calendar",
      meshes: [cal],
    },
    ...papers.map(
      (p, i): Target => ({
        id: `drawing-${i}`,
        label: () => "Drawing",
        meshes: [p],
      }),
    ),
  ];

  return {
    targets,
    panel,
    update(dt: number, time: number, calm: boolean) {
      blades.rotation.z -= dt * (calm ? 6 : 24);
      if (!aiming && !calm) swivel += (Math.sin(time * 0.6) * 0.6 - swivel) * Math.min(1, dt * 0.8);
      head.rotation.y = swivel;
      ribbons.forEach((r, i) => (r.rotation.x = -(1.1 + Math.sin(time * 17 + i * 2) * (calm ? 0 : 0.25))));
      tape2.position.y = 0.7 - button * 0.3;
      sway.vel += (-6 * sway.value - 0.6 * sway.vel) * dt + (calm ? 0 : Math.sin(time * 1.3) * 0.3 * dt);
      sway.value += sway.vel * dt;
      mobile.rotation.y = calm ? 0 : sway.value + time * 0.08;
      cranes.forEach((c) => {
        c.hang.rotation.z = calm ? 0 : Math.sin(time * 1.1 + c.phase) * 0.08 + sway.value * 0.1;
        c.bird.rotation.y = calm ? 0 : Math.sin(time * 0.5 + c.phase) * 0.7;
      });
      steamT -= dt;
      if (steamT <= 0 && !calm) {
        steamT = 0.25;
        steam.emit(tmpSteam.set(-3.3 + (Math.random() - 0.5) * 0.04, 1.02, -11.35), tmpVel.set(0, 0.12, 0), 0.04, 2.2);
      }
      steam.step(dt);
      blobs.forEach((m, i) => {
        const t = calm ? 0.3 + i * 0.2 : 0.5 + 0.5 * Math.sin(time * (0.3 + i * 0.11) + i * 2);
        m.position.set(Math.sin(time * 0.4 + i) * 0.012, 0.17 + t * 0.28, Math.cos(time * 0.3 + i) * 0.012);
        m.scale.set(1, 1.2 + 0.3 * Math.sin(time * 0.7 + i), 1);
      });
      wiggle.vel += (-160 * wiggle.value - 7 * wiggle.vel) * dt;
      wiggle.value += wiggle.vel * dt;
      panel.rotation.y = wiggle.value * 0.02 * (1 + pries);
      panel.position.x = -1.29 + pries * 0.03 + strain;
      lights.forEach((l, i) => l.scale.setScalar(0.8 + 0.4 * (0.5 + 0.5 * Math.sin(time * 2 + i * 1.3))));
      songCooldown -= dt;
    },
  };
}
