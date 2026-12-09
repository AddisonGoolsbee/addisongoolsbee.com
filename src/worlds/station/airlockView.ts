import * as THREE from "three";
import { BAND, BOLTS, createAirlock, flow, inBand, LINE, openedAirlock, RELIEF_AT, stepAirlock, valve, type Airlock, type AirlockEvent } from "./airlock";
import { Builder, canvasTexture, color } from "./geo";
import { emberTexture, glowMaterial, labelPlate, meshOf, Puffs, wheelMesh } from "./parts";
import type { Cue } from "./sound";
import type { Handle, Target } from "./targets";

const MAX_ATM = 1.2;
const SWEEP = (270 * Math.PI) / 180;
const needleAngle = (p: number) => -SWEEP / 2 + (Math.min(MAX_ATM, Math.max(0, p)) / MAX_ATM) * SWEEP;

function gaugeFace() {
  return canvasTexture(256, 256, (g) => {
    g.translate(128, 128);
    g.fillStyle = "#f3f2ee";
    g.beginPath();
    g.arc(0, 0, 124, 0, Math.PI * 2);
    g.fill();
    const arc = (from: number, to: number, col: string, w: number) => {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, 96, -Math.PI / 2 + needleAngle(from), -Math.PI / 2 + needleAngle(to));
      g.stroke();
    };
    arc(0, MAX_ATM, "#c8c4b6", 10);
    arc(BAND[0], BAND[1], "#2fc6b3", 18);
    arc(RELIEF_AT, MAX_ATM, "#ff4d6d", 18);
    g.fillStyle = "#1a2138";
    g.font = "600 26px Fredoka, Nunito, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let i = 0; i <= 6; i++) {
      const p = (i / 6) * MAX_ATM;
      const a = -Math.PI / 2 + needleAngle(p);
      g.fillRect(Math.cos(a) * 80 - 2, Math.sin(a) * 80 - 2, 4, 4);
      if (i % 2 === 0) g.fillText(p.toFixed(1), Math.cos(a) * 58, Math.sin(a) * 58);
    }
    g.font = "600 22px Fredoka, Nunito, sans-serif";
    g.fillText("atm", 0, 64);
  });
}

export interface AirlockHooks {
  play(cue: Cue, strength?: number): void;
  toast(text: string): void;
  hiss(level: number, pitch: number): void;
  calm: boolean;
  opened(): void;
  relieved(): void;
}

export function createAirlockView(scene: THREE.Scene, alreadyOpen: boolean, hooks: AirlockHooks) {
  const model: Airlock = alreadyOpen ? openedAirlock() : createAirlock();
  const group = new THREE.Group();
  scene.add(group);

  const wheel = wheelMesh(0.42, 4, "#d94a5e", "#363d52");
  wheel.position.set(-1.33, 1.45, 2.5);
  group.add(wheel);
  const sign = labelPlate("OPEN ↺", 0.6, 0.18, { bg: "#ffcf3f", fg: "#1a2138", size: 0.62 });
  sign.position.set(-1.41, 2.08, 2.5);
  sign.rotation.y = Math.PI / 2;
  group.add(sign);
  const steps = labelPlate("TURN · WAIT FOR GREEN · PULL", 1.5, 0.16, { size: 0.55 });
  steps.position.set(0, 2.42, 0.1);
  group.add(steps);

  const gaugeGroup = new THREE.Group();
  gaugeGroup.position.set(1.41, 1.65, 2.0);
  gaugeGroup.rotation.y = -Math.PI / 2;
  group.add(gaugeGroup);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), new THREE.MeshBasicMaterial({ map: gaugeFace() }));
  gaugeGroup.add(face);
  const bezelB = new Builder();
  bezelB.tube([0, 0, -0.04], [0, 0, 0.03], 0.33, 16, color("#8e97ad"));
  const bezel = meshOf(bezelB);
  gaugeGroup.add(bezel);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.24, 0.01), glowMaterial("#ff4d6d"));
  needle.geometry.translate(0, 0.1, 0.015);
  gaugeGroup.add(needle);
  const needleSpring = { value: model.pressure, vel: 0 };

  const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), glowMaterial("#ff4d6d"));
  lamp.position.set(0, 2.6, 0.18);
  group.add(lamp);
  const lampHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: emberTexture(), color: "#ff4d6d", transparent: true, depthWrite: false, opacity: 0.7 }));
  lampHalo.scale.setScalar(0.9);
  lampHalo.position.copy(lamp.position);
  group.add(lampHalo);

  const leverPivot = new THREE.Group();
  leverPivot.position.set(1.36, 1.35, 0.42);
  group.add(leverPivot);
  const leverB = new Builder();
  leverB.box([-0.04, -0.03, -0.03], [0.04, 0.5, 0.03], color("#b9bdc9"));
  leverB.box([-0.07, 0.46, -0.07], [0.07, 0.6, 0.07], color("#ffcf3f"));
  const lever = meshOf(leverB);
  leverPivot.add(lever);
  const leverBaseB = new Builder();
  leverBaseB.box([-0.06, -0.12, -0.12], [0.02, 0.12, 0.12], color("#363d52"));
  const leverBase = meshOf(leverBaseB);
  leverBase.position.copy(leverPivot.position);
  group.add(leverBase);

  const leaves = [-1, 1].map((side) => {
    const b = new Builder();
    const x0 = side < 0 ? -0.8 : 0;
    const x1 = side < 0 ? 0 : 0.8;
    b.box([x0, 0, -0.07], [x1, 2.2, 0.07], color("#9aa3b8"));
    b.box([x0 + 0.12, 1.3, 0.07], [x1 - 0.12, 1.75, 0.09], color("#0c1430"));
    for (let y = 0.15; y < 1.2; y += 0.3) b.box([x0, y, 0.07], [x1, y + 0.12, 0.08], color(Math.round(y * 10) % 2 ? "#ffcf3f" : "#1a2138"));
    const m = meshOf(b);
    group.add(m);
    return m;
  });
  const bolts = Array.from({ length: BOLTS }, (_, i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 8), new THREE.MeshLambertMaterial({ color: "#ffcf3f", flatShading: true }));
    m.rotation.z = Math.PI / 2;
    m.position.set(0, 0.35 + i * 0.5, 0.1);
    leaves[1].add(m);
    return m;
  });

  const relief = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.12, 8), new THREE.MeshLambertMaterial({ color: "#ff4d6d", flatShading: true }));
  relief.position.set(1.0, 2.62, 4.2);
  group.add(relief);
  const reliefPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 6), new THREE.MeshLambertMaterial({ color: "#7d869e", flatShading: true }));
  reliefPipe.position.set(1.0, 2.7, 4.2);
  group.add(reliefPipe);
  const cap = { y: 0, vel: 0 };

  const frost = new Puffs(260, "#dff6ff", 0.5, emberTexture(), 1.1);
  group.add(frost.points);
  const vents = [new THREE.Vector3(-0.6, 2.74, 1.6), new THREE.Vector3(0.6, 2.74, 3.3)];
  const tmp = new THREE.Vector3();
  let emitCarry = 0;

  let pendingTurns = 0;
  let grabbedWheel = false;
  let crank = 0;
  let leverTarget: number | null = null;
  let lastAngle: number | null = null;
  let wheelScreen = { x: 0, y: 0 };

  const targets: Target[] = [
    {
      id: "airlock-wheel",
      label: () => (model.state === "open" ? "Pressure valve (closed off)" : `Pressure valve · ${Math.round(valve(model) * 100)}% open`),
      verb: () => "Turn",
      meshes: [wheel],
      enabled: () => model.state !== "open" && model.state !== "unbolting",
      press: (): Handle => {
        grabbedWheel = true;
        lastAngle = null;
        return {
            drag(_dx, _dy, x, y) {
              const a = Math.atan2(y - wheelScreen.y, x - wheelScreen.x);
              if (lastAngle !== null) {
                let d = a - lastAngle;
                if (d > Math.PI) d -= Math.PI * 2;
                if (d < -Math.PI) d += Math.PI * 2;
                pendingTurns += -d / (Math.PI * 2);
              }
              lastAngle = a;
            },
            hold() {
              crank = 0.6;
            },
            release() {
              grabbedWheel = false;
              crank = 0;
            },
          };
      },
    },
    {
      id: "airlock-lever",
      label: () => (model.state === "open" ? "Door lever (latched)" : "Door lever"),
      verb: () => "Pull",
      meshes: [lever],
      enabled: () => model.state !== "open" && model.state !== "unbolting",
      press: () => {
        leverTarget = model.lever;
        return {
          drag(_dx, dy) {
            leverTarget = Math.min(1, Math.max(0, (leverTarget ?? 0) + dy / 140));
          },
          hold(dt) {
            leverTarget = Math.min(1, (leverTarget ?? 0) + dt * 1.6);
          },
          release() {
            leverTarget = null;
          },
        };
      },
    },
    {
      id: "airlock-gauge",
      label: () => `Pressure gauge · ${model.pressure.toFixed(2)} atm`,
      verb: () => "Tap",
      meshes: [face, bezel],
      press: () => {
        needleSpring.vel += 2.5 * (Math.random() > 0.5 ? 1 : -1);
        hooks.play("click");
        return null;
      },
    },
    {
      id: "airlock-door",
      label: () => (inBand(model.pressure) ? "Inner door · pull the lever" : "Inner door · locked until the lamp is green"),
      verb: () => "Knock",
      meshes: leaves,
      enabled: () => model.state !== "open",
      press: () => {
        hooks.play("thud", 0.6);
        return null;
      },
    },
    {
      id: "airlock-relief",
      label: () => "Relief valve",
      verb: () => "Pop",
      meshes: [relief],
      enabled: () => model.state !== "open" && model.pressure > 0.05,
      press: () => {
        model.relief = 0.5;
        popRelief();
        return null;
      },
    },
  ];

  const popRelief = () => {
    cap.vel = 3.2;
    hooks.play("relief");
    for (let i = 0; i < 26; i++) frost.emit(relief.position, tmp.set(0, -1.2, 0), 2.4, 1.2);
  };

  const onEvent = (e: AirlockEvent) => {
    switch (e) {
      case "click":
        hooks.play("click");
        break;
      case "stop":
        hooks.play("stop");
        break;
      case "relief":
        popRelief();
        hooks.toast("Too much! The relief valve vents the extra.");
        hooks.relieved();
        break;
      case "equal":
        hooks.play("equal");
        hooks.toast("Pressure equalized. Pull the lever.");
        break;
      case "deny":
        hooks.play("deny");
        hooks.toast(model.pressure < BAND[0] ? "The lever won't budge: not enough air yet." : "The lever won't budge: too much pressure.");
        break;
      case "latch":
        hooks.play("clunk", 1.2);
        break;
      case "bolt":
        hooks.play("bolt");
        break;
      case "open":
        hooks.play("rumble");
        hooks.opened();
        break;
    }
  };

  const lampColor = new THREE.Color();
  return {
    model,
    targets,
    get flow() {
      return flow(model);
    },
    get open() {
      return model.door > 0.6;
    },
    update(dt: number, time: number, camera: THREE.Camera, w: number, h: number) {
      tmp.copy(wheel.position).project(camera);
      wheelScreen = { x: (tmp.x * 0.5 + 0.5) * w, y: (-tmp.y * 0.5 + 0.5) * h };
      let torque = 0;
      if (grabbedWheel) torque = crank ? 9 * (crank - model.spin) : 16 * (pendingTurns / Math.max(dt, 1e-3) - model.spin);
      pendingTurns = 0;
      for (const e of stepAirlock(model, { torque, lever: leverTarget }, dt)) onEvent(e);
      if (crank) crank = 0;

      wheel.rotation.x = model.wheel * Math.PI * 2;
      leverPivot.rotation.x = model.lever * 1.9;
      const k = 120;
      needleSpring.vel += (k * (model.pressure - needleSpring.value) - 7 * needleSpring.vel) * dt;
      needleSpring.value += needleSpring.vel * dt;
      if (hooks.calm) needleSpring.value = model.pressure;
      needle.rotation.z = -needleAngle(needleSpring.value);

      const green = model.state === "equal" || model.state === "unbolting" || model.state === "open";
      const blink = green || Math.sin(time * 6) > 0;
      lampColor.set(green ? "#7fe283" : model.pressure > 0.05 ? "#ffcf3f" : "#ff4d6d");
      (lamp.material as THREE.MeshBasicMaterial).color.copy(lampColor).multiplyScalar(blink ? 1 : 0.25);
      lampHalo.material.color.copy(lampColor);
      lampHalo.material.opacity = blink ? 0.7 : 0.1;

      bolts.forEach((b, i) => {
        const out = i < model.bolts ? 1 : 0;
        b.position.x += ((out ? 0.32 : 0) - b.position.x) * (1 - Math.exp(-18 * dt));
      });
      const slide = model.door < 1 ? 1 - (1 - model.door) ** 3 : 1;
      const over = hooks.calm ? 0 : Math.sin(slide * Math.PI) * 0.06;
      leaves[0].position.x = -(slide * 0.82 + over);
      leaves[1].position.x = slide * 0.82 + over;

      cap.vel -= 30 * cap.y * dt + 4 * cap.vel * dt;
      cap.y += cap.vel * dt;
      relief.position.y = 2.62 - Math.max(-0.2, cap.y * 0.12);

      const f = flow(model);
      hooks.hiss(model.relief > 0 ? 1 : f * 4, model.pressure / LINE);
      emitCarry += f * 600 * dt;
      while (emitCarry > 1) {
        emitCarry--;
        const v = vents[Math.floor(Math.random() * vents.length)];
        frost.emit(v, tmp.set(0, -2.2, 0), 1.8, 1.4);
      }
      frost.step(dt, -0.15);
    },
    dispose() {
      scene.remove(group);
    },
  };
}

export type AirlockView = ReturnType<typeof createAirlockView>;
