import * as THREE from "three";
import { conduit, CONDUIT_COLOR } from "./conduits";
import { Builder, canvasTexture, color } from "./geo";
import { emberTexture, glowMaterial, labelPlate, meshOf, Puffs } from "./parts";
import { capacity, drawn, flip, LABEL, LOADS, type Grid, type Load } from "./power";
import type { Cue } from "./sound";
import type { Target } from "./targets";

export const LOCKER_CODE = [6, 2, 8];
const PANEL_YAW = (3 * Math.PI) / 4;
const LOCKER_YAW = -Math.PI / 4;
const wallPoint = (deg: number, inset: number) => {
  const a = (deg * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(a) * (6 - inset), 0, -20 + Math.sin(a) * (6 - inset));
};

export interface HubHooks {
  play(cue: Cue, strength?: number): void;
  toast(text: string): void;
  calm: boolean;
  changed(load: Load, on: boolean): void;
  tryFuse(): boolean;
  lockerOpened(): void;
  takeFinder(): void;
  hasFinder(): boolean;
}

interface Breaker {
  load: Load;
  pivot: THREE.Group;
  handle: THREE.Mesh;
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
    const tag = labelPlate(load === "uv" ? "DO NOT" : LABEL[load].split(" ").slice(-1)[0].toUpperCase(), 0.44, 0.11, {
      bg: load === "uv" ? "#ff4d6d" : "#f3f2ee",
      fg: "#1a2138",
      size: 0.62,
    });
    tag.position.set(x, 1.17, 0.09);
    panel.add(tag);
    return { load, pivot, handle, angle: { value: grid.on[load] ? -0.6 : 0.6, vel: 0 } };
  });

  const fuseSocket = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8), new THREE.MeshLambertMaterial({ color: "#0a0e1f", flatShading: true }));
  fuseSocket.rotation.z = Math.PI / 2;
  fuseSocket.position.set(1.0, 0.95, 0.1);
  panel.add(fuseSocket);
  const fuse = new THREE.Group();
  const fuseGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 8), glowMaterial("#fff5dc"));
  const capA = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 8), glowMaterial("#ffcf3f"));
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
  const note = labelPlate("code? look up. way up.", 0.5, 0.13, { bg: "#fff5dc", fg: "#1a2138", size: 0.42 });
  note.position.set(0.52, 1.3, 0.052);
  note.rotation.z = 0.06;
  doorPivot.add(note);
  const digitsTex: THREE.CanvasTexture[] = [];
  const wheels = LOCKER_CODE.map((_, i) => {
    const tex = canvasTexture(64, 640, (g) => {
      g.fillStyle = "#f3f2ee";
      g.fillRect(0, 0, 64, 640);
      g.fillStyle = "#1a2138";
      g.font = "600 46px Fredoka, Nunito, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      for (let d = 0; d < 10; d++) g.fillText(String(d), 32, 640 - (d * 64 + 32));
    });
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 0.3);
    digitsTex.push(tex);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 12, 1, true), new THREE.MeshBasicMaterial({ map: tex }));
    m.rotation.z = Math.PI / 2;
    m.position.set(0.37 + i * 0.15, 1.05, 0.08);
    doorPivot.add(m);
    return { mesh: m, value: 0, shown: { value: 0, vel: 0 } };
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
      hooks.toast(`Overload! ${LABEL[b.load]} needs ${needLabel(b.load)}, and the reactor only has ${capacity(grid) - drawn(grid)} spare.`);
    } else {
      hooks.play("dead");
      b.angle.vel += -8;
      hooks.toast("Nothing. The DO NOT circuit has no fuse.");
    }
  };
  const needLabel = (load: Load) => (load === "gravity" ? "2 units" : "1 unit");

  const breakerTargets: Target[] = breakers.map((b) => ({
    id: `breaker-${b.load}`,
    label: () => `${LABEL[b.load]} · ${grid.on[b.load] ? "on" : "off"}`,
    verb: () => (grid.on[b.load] ? "Switch off" : "Switch on"),
    meshes: [b.handle],
    reach: 2.4,
    press: () => {
      flipBreaker(b);
      return null;
    },
  }));

  const targets: Target[] = [
    ...breakerTargets,
    {
      id: "fuse-socket",
      label: () => (grid.fuse ? "Fuse socket · fused" : "Fuse socket · empty"),
      verb: () => "Insert fuse",
      meshes: [fuseSocket, fuseTag],
      reach: 2.4,
      enabled: () => !grid.fuse,
      press: () => {
        if (!hooks.tryFuse()) {
          hooks.play("dead");
          hooks.toast("An empty fuse socket. It wants a fuse.");
        }
        return null;
      },
    },
    {
      id: "capacity",
      label: () => `Reactor output · ${drawn(grid)} of ${capacity(grid)} used`,
      verb: () => "Read",
      meshes: meterCells,
      press: () => null,
    },
    {
      id: "reactor",
      label: () => (grid.cell ? "Reactor · humming happily" : "Reactor · running on a tired cell"),
      verb: () => "Listen",
      meshes: [core.children[2]],
      press: () => {
        hooks.play("purr");
        return null;
      },
    },
    {
      id: "cell-socket",
      label: () => (grid.cell ? "Cell socket · fresh cell" : "Cell socket · empty, bring a fuel cell"),
      verb: () => "Inspect",
      meshes: [cellSocket, socketTag],
      press: () => {
        hooks.play("beep");
        return null;
      },
    },
    ...wheels.map(
      (w, i): Target => ({
        id: `locker-wheel-${i}`,
        label: () => "Locker combination",
        verb: () => "Roll",
        meshes: [w.mesh],
        reach: 2.2,
        enabled: () => swing.target === 0,
        press: () => {
          w.value = (w.value + 1) % 10;
          w.shown.vel += 14;
          hooks.play("click");
          if (wheels.every((x, k) => x.value === LOCKER_CODE[k])) {
            swing.target = 1.9;
            hooks.play("clunk");
            hooks.play("bolt");
            hooks.lockerOpened();
          }
          return null;
        },
      }),
    ),
    {
      id: "locker-door",
      label: () => (swing.target ? "Locker · open" : "Locker · three digit code"),
      verb: () => "Rattle",
      meshes: [lockerDoor, note],
      enabled: () => swing.target === 0,
      press: () => {
        swing.vel += 1.2;
        hooks.play("thud", 0.4);
        return null;
      },
    },
    {
      id: "star-finder",
      label: () => "Rolled star finder",
      verb: () => "Take",
      meshes: [finder],
      enabled: () => swing.value > 1 && !finderTaken,
      press: () => {
        finderTaken = true;
        finder.visible = false;
        hooks.takeFinder();
        return null;
      },
    },
  ];

  return {
    targets,
    panelPosition: panel.position,
    showFuse() {
      fuse.visible = true;
      fuseIn = 0;
      hooks.play("clunk", 0.6);
    },
    update(dt: number, time: number) {
      const k = 260;
      for (const b of breakers) {
        const target = grid.on[b.load] ? -0.6 : 0.6;
        b.angle.vel += (k * (target - b.angle.value) - 14 * b.angle.vel) * dt;
        b.angle.value += b.angle.vel * dt;
        if (hooks.calm) b.angle.value = target;
        b.pivot.rotation.x = b.angle.value;
      }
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
      if (fuseIn < 1 && fuse.visible) {
        fuseIn = Math.min(1, fuseIn + dt * 2.5);
        fuse.position.z = 0.16 + (1 - fuseIn) * 0.35;
      }
      wheels.forEach((w) => {
        const target = w.value;
        w.shown.vel += (200 * (target - w.shown.value) - 16 * w.shown.vel) * dt;
        w.shown.value += w.shown.vel * dt;
        if (w.value === 0 && w.shown.value > 5) w.shown.value -= 10;
        digitsTex[wheels.indexOf(w)].offset.y = w.shown.value / 10 - 0.15 + 0.05;
      });
      swing.vel += (40 * (swing.target - swing.value) - (hooks.calm ? 40 : 4.5) * swing.vel) * dt;
      swing.value += swing.vel * dt;
      doorPivot.rotation.y = -swing.value;
      sparks.step(dt, 6);
    },
    get tripping() {
      return tripFlash.t > 0;
    },
    dispose() {
      scene.remove(group);
      scene.remove(sparks.points);
    },
  };
}

export type HubView = ReturnType<typeof createHubView>;
