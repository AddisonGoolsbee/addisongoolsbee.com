import * as THREE from "three";
import { conduit, CONDUIT_COLOR } from "./conduits";
import { Builder, canvasTexture, color } from "./geo";
import { emberTexture, glowMaterial, labelPlate, meshOf, Puffs } from "./parts";
import { capacity, drawn, flip, LOADS, type Grid, type Load } from "./power";
import type { Collider } from "./shell";
import type { Cue } from "./sound";
import type { Target } from "./targets";

export const LOCKER_CODE = [6, 2, 8];
const THROW = 0.6;
const OVER = 0.15;
const DIGIT_ANGLE = (Math.PI * 2) / 10;
const ASK = { time: 2.6, fade: 0.4, rattle: 0.7, kick: -20, shake: 0.35, rate: 30 };
const X = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

function worldAxis(o: THREE.Object3D, local: THREE.Vector3, axis: THREE.Vector3, center: THREE.Vector3) {
  o.updateWorldMatrix(true, false);
  o.getWorldPosition(center);
  axis.copy(local).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion())).normalize();
}
const PANEL_YAW = (3 * Math.PI) / 4;
const LOCKER_YAW = -Math.PI / 4;
const wallPoint = (deg: number, inset: number) => {
  const a = (deg * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(a) * (6 - inset), 0, -20 + Math.sin(a) * (6 - inset));
};

export interface HubHooks {
  play(cue: Cue, strength?: number): void;
  calm: boolean;
  changed(load: Load, on: boolean): void;
  lockerOpened(): void;
  takeFinder(): void;
  hasFinder(): boolean;
}

interface Breaker {
  load: Load;
  pivot: THREE.Group;
  handle: THREE.Mesh;
  held: boolean;
  stuck: boolean;
  rattle: number;
  axis: THREE.Vector3;
  center: THREE.Vector3;
  angle: { value: number; vel: number };
}

export function createHubView(scene: THREE.Scene, grid: Grid, lockerOpen: boolean, hooks: HubHooks) {
  const group = new THREE.Group();
  scene.add(group);

  const panel = new THREE.Group();
  panel.position.copy(wallPoint(135, 0.04));
  panel.rotation.y = PANEL_YAW;
  group.add(panel);
  const back = new Builder();
  back.box([-1.3, 0.8, -0.04], [1.3, 2.35, 0.06], color("#363d52"));
  back.box([-1.36, 2.35, -0.04], [1.36, 2.5, 0.1], color("#ffcf3f"));
  back.box([-1.25, 2.05, 0.06], [1.25, 2.28, 0.08], color("#0a0e1f"));
  panel.add(meshOf(back));
  const title = labelPlate("POWER · PERIGEE", 1.1, 0.13, { bg: "#ffcf3f", fg: "#1a2138", size: 0.7 });
  title.position.set(0, 2.43, 0.105);
  panel.add(title);

  const meterCells = Array.from({ length: 6 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.13, 0.02), glowMaterial("#1d2033"));
    m.position.set(-0.95 + i * 0.38, 2.165, 0.09);
    panel.add(m);
    return m;
  });

  const uvLampMat = glowMaterial("#2a1420");
  const uvLamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.03), uvLampMat);
  const breakers: Breaker[] = LOADS.map((load, i) => {
    const x = -1.0 + i * 0.5;
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.52, 0.04), new THREE.MeshLambertMaterial({ color: "#1a2138", flatShading: true }));
    slot.position.set(x, 1.55, 0.08);
    panel.add(slot);
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.55, 0.1);
    panel.add(pivot);
    const b = new Builder();
    b.box([-0.07, -0.03, 0], [0.07, 0.03, 0.26], color(load === "uv" ? "#ff4d6d" : "#e9e6dd"));
    b.box([-0.09, -0.05, 0.22], [0.09, 0.05, 0.3], color(CONDUIT_COLOR[load]));
    const handle = meshOf(b);
    pivot.add(handle);
    if (load === "uv") {
      uvLamp.position.set(x, 1.88, 0.09);
      panel.add(uvLamp);
      const tag = labelPlate("DO NOT", 0.44, 0.11, { bg: "#ff4d6d", fg: "#1a2138", size: 0.62 });
      tag.position.set(x, 1.17, 0.09);
      tag.rotation.z = 0.08;
      panel.add(tag);
    }
    return { load, pivot, handle, held: false, stuck: false, rattle: 0, axis: new THREE.Vector3(), center: new THREE.Vector3(), angle: { value: grid.on[load] ? -THROW : THROW, vel: 0 } };
  });

  const socketMat = new THREE.MeshLambertMaterial({ color: "#0a0e1f", flatShading: true });
  const fuseSocket = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8), socketMat);
  fuseSocket.rotation.z = Math.PI / 2;
  fuseSocket.position.set(1.0, 0.95, 0.1);
  panel.add(fuseSocket);
  const fuse = new THREE.Group();
  const fuseGlass = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.09), glowMaterial("#fff5dc"));
  const capA = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.11), glowMaterial("#ffcf3f"));
  const capB = capA.clone();
  capA.position.y = 0.09;
  capB.position.y = -0.09;
  fuse.add(fuseGlass, capA, capB);
  fuse.rotation.z = Math.PI / 2;
  fuse.position.set(1.0, 0.95, 0.16);
  fuse.visible = grid.fuse;
  panel.add(fuse);
  const fuseTag = labelPlate("FUSE", 0.3, 0.09, { size: 0.7 });
  fuseTag.position.set(1.0, 0.83, 0.09);
  panel.add(fuseTag);
  let fuseIn = grid.fuse ? 1 : 0;
  const socketGlow = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 20), glowMaterial("#ffcf3f", 0.5));
  socketGlow.position.set(1.0, 0.95, 0.12);
  socketGlow.visible = false;
  panel.add(socketGlow);
  let asking = 0;

  const sparks = new Puffs(80, "#ffe08a", 0.09, emberTexture(), 0.4);
  scene.add(sparks.points);

  const conduits = LOADS.map((load) => {
    const c = conduit(load);
    group.add(c.mesh);
    return { load, ...c, live: grid.on[load] ? 1 : 0 };
  });

  const core = new THREE.Group();
  core.position.set(0, 0, -20);
  group.add(core);
  const coreMats: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < 5; i++) {
    const mat = glowMaterial("#2fc6b3");
    coreMats.push(mat);
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.42 - Math.abs(i - 2) * 0.06, 0), mat);
    m.position.y = 0.9 + i * 0.72;
    core.add(m);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: emberTexture(), color: "#2fc6b3", transparent: true, depthWrite: false, opacity: 0.4 }));
  halo.scale.set(2.4, 4.6, 1);
  halo.position.y = 2.3;
  core.add(halo);
  const socketB = new Builder();
  socketB.box([-0.34, 0.35, 1.0], [0.34, 1.15, 1.32], color("#363d52"));
  socketB.box([-0.2, 0.5, 1.28], [0.2, 1.0, 1.34], color("#0a0e1f"));
  const cellSocket = meshOf(socketB);
  core.add(cellSocket);
  const socketTag = labelPlate("CELL", 0.36, 0.1, { bg: "#2fc6b3", fg: "#1a2138", size: 0.7 });
  socketTag.position.set(0, 1.08, 1.341);
  core.add(socketTag);

  const locker = new THREE.Group();
  locker.position.copy(wallPoint(315, 0.02));
  locker.rotation.y = LOCKER_YAW;
  group.add(locker);
  const bodyB = new Builder();
  bodyB.box([-0.55, 0, -0.02], [0.55, 2.1, 0.5], color("#5d6680"));
  bodyB.box([-0.48, 0.08, 0.12], [0.48, 2.0, 0.48], color("#1a2138"));
  locker.add(meshOf(bodyB));
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.52, 0, 0.5);
  locker.add(doorPivot);
  const doorB = new Builder();
  doorB.box([0, 0.06, -0.04], [1.04, 2.04, 0.03], color("#8e97ad"));
  for (let y = 1.55; y < 1.9; y += 0.08) doorB.box([0.2, y, 0.03], [0.84, y + 0.03, 0.05], color("#363d52"));
  const lockerDoor = meshOf(doorB);
  doorPivot.add(lockerDoor);
  const digitsTex: THREE.CanvasTexture[] = [];
  const wheels = LOCKER_CODE.map((_, i) => {
    const tex = canvasTexture(640, 64, (g) => {
      g.fillStyle = "#f3f2ee";
      g.fillRect(0, 0, 640, 64);
      g.fillStyle = "#1a2138";
      g.font = "700 50px Fredoka, Nunito, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      for (let d = 0; d < 10; d++) {
        g.save();
        g.translate(d * 64 + 32, 32);
        g.rotate(Math.PI / 2);
        g.fillText(String(d), 0, 2);
        g.restore();
      }
    });
    tex.wrapS = THREE.RepeatWrapping;
    digitsTex.push(tex);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 20, 1, true), new THREE.MeshBasicMaterial({ map: tex }));
    m.rotation.z = Math.PI / 2;
    m.position.set(0.37 + i * 0.15, 1.05, 0.08);
    doorPivot.add(m);
    return { mesh: m, value: 0, roll: 0, axis: new THREE.Vector3(), center: new THREE.Vector3(), shown: { value: 0, vel: 0 } };
  });
  const finderTex = canvasTexture(160, 112, (g) => {
    g.fillStyle = "#e9dcb4";
    g.fillRect(0, 0, 160, 112);
    g.fillStyle = "#1a2138";
    for (const [x, y, r] of [[30, 28, 5], [52, 64, 4], [88, 30, 6], [104, 46, 5], [132, 80, 4], [70, 92, 3], [118, 54, 5]]) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    g.fillRect(8, 100, 60, 4);
  });
  const finder = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.24), new THREE.MeshBasicMaterial({ map: finderTex, side: THREE.DoubleSide }));
  finder.rotation.x = -0.25;
  finder.position.set(0, 1.25, 0.3);
  locker.add(finder);
  const swing = { value: lockerOpen ? 1.9 : 0, vel: 0, target: lockerOpen ? 1.9 : 0 };
  let finderTaken = lockerOpen && hooks.hasFinder();
  finder.visible = !finderTaken;

  const tripFlash = { t: 0 };

  const flipBreaker = (b: Breaker) => {
    const result = flip(grid, b.load);
    const here = new THREE.Vector3();
    b.handle.getWorldPosition(here);
    if (result === "on" || result === "off") {
      hooks.play("breaker");
      b.angle.vel += result === "on" ? -18 : 18;
      hooks.changed(b.load, result === "on");
    } else if (result === "trip") {
      hooks.play("breaker");
      hooks.play("trip");
      b.angle.vel += -26;
      tripFlash.t = 0.5;
      for (let i = 0; i < 30; i++) sparks.emit(here, new THREE.Vector3(0, 1.2, 0), 3.5, 0.7);
    } else {
      hooks.play("deny");
      b.angle.vel += ASK.kick;
      b.rattle = ASK.rattle;
      asking = ASK.time;
    }
  };

  const breakerTargets: Target[] = breakers.map((b) => {
    return {
      id: `breaker-${b.load}`,
      label: () => "Breaker",
      meshes: [b.handle],
      press: () => flipBreaker(b),
      grip: {
        motion: { kind: "turn", axis: b.axis, center: b.center },
        start: () => {
          worldAxis(b.pivot, X, b.axis, b.center);
          b.held = true;
          b.stuck = false;
        },
        move: (angle) => {
          if (b.stuck) return 0;
          const before = b.angle.value;
          b.angle.value = Math.min(THROW, Math.max(-THROW, before + angle));
          const wantOn = !grid.on[b.load] && b.angle.value <= -OVER;
          const wantOff = grid.on[b.load] && b.angle.value >= OVER;
          if (wantOn || wantOff) {
            flipBreaker(b);
            b.stuck = true;
          }
          return b.angle.value - before;
        },
        end: (tap) => {
          b.held = false;
          if (!b.stuck && tap) flipBreaker(b);
        },
      },
    };
  });

  const targets: Target[] = [
    ...breakerTargets,
    {
      id: "fuse-socket",
      label: () => "Fuse socket",
      meshes: [fuseSocket, fuseTag],
      enabled: () => !grid.fuse,
    },
    ...wheels.map((w, i): Target => {
      const roll = (step: number) => {
        w.value = (w.value + step + 10) % 10;
        w.shown.vel += 14 * step;
        hooks.play("click");
        if (!wheels.every((x, k) => x.value === LOCKER_CODE[k])) return;
        swing.target = 1.9;
        hooks.play("clunk");
        hooks.play("bolt");
        hooks.lockerOpened();
      };
      return {
        id: `locker-wheel-${i}`,
        label: () => "Combination wheel",
        meshes: [w.mesh],
        enabled: () => swing.target === 0,
        grip: {
          motion: { kind: "turn", axis: w.axis, center: w.center },
          start: () => {
            worldAxis(w.mesh, UP, w.axis, w.center);
            w.roll = 0;
          },
          move: (angle) => {
            w.roll += angle;
            while (Math.abs(w.roll) >= DIGIT_ANGLE && swing.target === 0) {
              const step = Math.sign(w.roll);
              w.roll -= step * DIGIT_ANGLE;
              roll(step);
            }
          },
          end: (tap) => {
            if (tap && swing.target === 0) roll(1);
          },
        },
      };
    }),
    {
      id: "star-finder",
      label: () => "Punched card",
      meshes: [finder],
      enabled: () => swing.value > 1 && !finderTaken,
      press: () => {
        finderTaken = true;
        finder.visible = false;
        hooks.takeFinder();
      },
    },
  ];

  return {
    colliders: [{ center: new THREE.Vector3(0, 1.65, 0.19).applyAxisAngle(UP, PANEL_YAW).add(panel.position).toArray(), half: [1.36, 0.85, 0.23], yaw: PANEL_YAW }] as Collider[],
    targets,
    showFuse() {
      fuse.visible = true;
      fuseIn = 0;
      hooks.play("clunk", 0.6);
    },
    update(dt: number, time: number) {
      const k = 260;
      for (const b of breakers) {
        const target = grid.on[b.load] ? -THROW : THROW;
        if (!b.held || b.stuck) {
          b.angle.vel += (k * (target - b.angle.value) - 14 * b.angle.vel) * dt;
          b.angle.value += b.angle.vel * dt;
          if (hooks.calm) b.angle.value = target;
        }
        b.rattle = Math.max(0, b.rattle - dt);
        b.pivot.rotation.x = b.angle.value + (hooks.calm ? 0 : Math.sin(time * ASK.rate) * ASK.shake * b.rattle);
      }
      asking = grid.fuse ? 0 : Math.max(0, asking - dt);
      const ask = hooks.calm ? (asking > 0 ? 1 : 0) : Math.min(1, asking / ASK.fade);
      const pulse = hooks.calm ? 1 : 0.55 + 0.45 * Math.sin(time * 9);
      socketGlow.visible = ask > 0;
      (socketGlow.material as THREE.MeshBasicMaterial).opacity = ask * 0.8 * pulse;
      socketMat.emissive.set("#ffcf3f").multiplyScalar(ask * 0.5 * pulse);
      const used = drawn(grid);
      const cap = capacity(grid);
      meterCells.forEach((m, i) => {
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.color.set(i < used ? "#2fc6b3" : i < cap ? "#3a4a5c" : "#2a1420");
      });
      for (const c of conduits) {
        c.live += ((grid.on[c.load] ? 1 : 0) - c.live) * (1 - Math.exp(-6 * dt));
        c.uniforms.uLive.value = c.live;
        c.uniforms.uTime.value = time;
      }
      const glow = 0.35 + 0.65 * (used / 6);
      coreMats.forEach((m, i) => m.color.set("#2fc6b3").multiplyScalar(glow * (0.8 + 0.2 * Math.sin(time * 3 + i))));
      core.children.forEach((c, i) => {
        if (i < 5) c.rotation.y = time * (0.4 + i * 0.15) * (i % 2 ? -1 : 1);
      });
      halo.material.opacity = 0.15 + 0.35 * (used / 6) * (tripFlash.t > 0 ? Math.random() : 1);
      tripFlash.t -= dt;
      uvLampMat.color.set(grid.on.uv ? "#d96bff" : grid.fuse ? (Math.sin(time * 4) > 0 ? "#ff4d6d" : "#5a1a2a") : "#2a1420");
      if (fuseIn < 1 && fuse.visible) {
        fuseIn = Math.min(1, fuseIn + dt * 2.5);
        fuse.position.z = 0.16 + (1 - fuseIn) * 0.35;
      }
      wheels.forEach((w) => {
        const target = w.value;
        w.shown.vel += (200 * (target - w.shown.value) - 16 * w.shown.vel) * dt;
        w.shown.value += w.shown.vel * dt;
        if (w.value === 0 && w.shown.value > 5) w.shown.value -= 10;
        digitsTex[wheels.indexOf(w)].offset.x = w.shown.value / 10 - 0.05;
      });
      swing.vel += (40 * (swing.target - swing.value) - (hooks.calm ? 40 : 4.5) * swing.vel) * dt;
      swing.value += swing.vel * dt;
      doorPivot.rotation.y = -swing.value;
      sparks.step(dt, 6);
    },
    get tripping() {
      return tripFlash.t > 0;
    },
    get asking() {
      return socketGlow.visible ? (socketGlow.material as THREE.MeshBasicMaterial).opacity : 0;
    },
    dispose() {
      scene.remove(group);
      scene.remove(sparks.points);
    },
  };
}

export type HubView = ReturnType<typeof createHubView>;
