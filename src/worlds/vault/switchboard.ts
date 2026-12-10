import * as THREE from "three";
import { palette } from "../../palette";
import type { Sound } from "./audio";
import { Builder, canvasTexture, color, hash, litMaterial } from "./geo";
import { ARCHIVE, aroundArchive, VERSION_ANGLES } from "./layout";
import { OPENING } from "./versionDoors";
import { archiveVersions, type DoorStyle } from "./versions";

export const BOARD_ANGLE = -126;
export const BOARD_WIDTH = 0.3 * archiveVersions.length + 0.2;

export type Flip = "on" | "off" | "trip" | "ring";

export function flipSwitch(order: readonly number[], v: number, count: number): { order: number[]; result: Flip } {
  if (order.includes(v)) return { order: order.filter((o) => o !== v), result: "off" };
  const next = [...order, v];
  if (next.length < count) return { order: next, result: "on" };
  return next.every((o, i) => o === i) ? { order: next, result: "ring" } : { order: [], result: "trip" };
}

const SLATE = color("#262c3d");
const BRASS = color("#c9a14a");
const IRON = color("#2b2f3a");
const OFF = new THREE.Color("#3a3326");
const ON = new THREE.Color("#ffd98a");

function plateTexture(text: string, w: number, h: number, size: number) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = "#e9dcc0";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#5c4512";
    g.lineWidth = 4;
    g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = "#2a1f0e";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `600 ${size}px Fredoka, Nunito, sans-serif`;
    g.fillText(text, w / 2, h / 2 + 2);
  });
}

const ICON = "#2a1f0e";

function iconTexture(style: DoorStyle) {
  return canvasTexture(128, 56, (g) => {
    g.fillStyle = "#e9dcc0";
    g.fillRect(0, 0, 128, 56);
    g.strokeStyle = "#5c4512";
    g.lineWidth = 4;
    g.strokeRect(3, 3, 122, 50);
    g.fillStyle = ICON;
    g.strokeStyle = ICON;
    g.lineWidth = 3;
    if (style === "template") {
      g.strokeRect(50, 10, 28, 36);
      for (let i = 0; i < 4; i++) g.fillRect(55, 16 + i * 7, i % 2 ? 12 : 18, 3);
    } else if (style === "blank") {
      g.strokeRect(50, 10, 28, 36);
    } else if (style === "dots") {
      for (let i = 0; i < 7; i++) {
        g.beginPath();
        g.arc(42 + hash(i, 3) * 44, 13 + hash(i, 5) * 30, 3.5, 0, Math.PI * 2);
        g.fill();
      }
    } else if (style === "slap") {
      g.fillRect(54, 26, 20, 18);
      [54, 59, 64, 69].forEach((x, i) => g.fillRect(x, 12 + (i === 1 || i === 2 ? -2 : 2), 4, 16));
      g.fillRect(74, 30, 7, 5);
    } else {
      g.beginPath();
      g.arc(64, 28, 17, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.beginPath();
        g.moveTo(64 + Math.cos(a) * 17, 28 + Math.sin(a) * 17);
        g.lineTo(64 + Math.cos(a + 2.2) * 6, 28 + Math.sin(a + 2.2) * 6);
        g.stroke();
      }
    }
  });
}

function bulb(glowTex: THREE.Texture, size: number) {
  const glass = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 0), new THREE.MeshBasicMaterial({ color: OFF.clone() }));
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: "#ffbf55", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  glow.scale.setScalar(size);
  const set = (k: number) => {
    (glass.material as THREE.MeshBasicMaterial).color.copy(OFF).lerp(ON, k);
    (glow.material as THREE.SpriteMaterial).opacity = k * 0.9;
  };
  return { glass, glow, set };
}

export function createSwitchboard(play: (s: Sound, k?: number) => void, glowTex: THREE.Texture) {
  const count = archiveVersions.length;
  const spot = aroundArchive(BOARD_ANGLE, ARCHIVE.r - 0.06);
  const group = new THREE.Group();
  const board = new THREE.Group();
  board.position.set(spot.x, 0, spot.z);
  board.rotation.y = spot.facing;
  group.add(board);

  const width = BOARD_WIDTH;
  const b = new Builder();
  b.box([-width / 2 - 0.05, 0.88, 0], [width / 2 + 0.05, 1.98, 0.06], BRASS.clone().multiplyScalar(0.75));
  b.box([-width / 2, 0.93, 0.06], [width / 2, 1.93, 0.09], SLATE);
  b.box([-0.08, 1.98, 0], [0.08, 3.35, 0.05], IRON);
  for (const x of [-0.04, 0.04]) b.box([x - 0.012, 1.98, 0.05], [x + 0.012, 3.35, 0.07], color(palette.berry).multiplyScalar(0.6));
  board.add(new THREE.Mesh(b.geometry(), litMaterial()));

  const title = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.16), new THREE.MeshLambertMaterial({ map: plateTexture("ARCHIVE LIGHTING", 360, 64, 34) }));
  title.position.set(0, 1.8, 0.095);
  board.add(title);

  const proxyMaterial = new THREE.MeshBasicMaterial({ visible: false });
  const layout = archiveVersions.map((_, i) => i).sort((a, c) => hash(a, 7.3) - hash(c, 7.3));
  const switches = layout.map((v, pos) => {
    const x = (pos - (count - 1) / 2) * 0.3;
    const base = new Builder();
    base.box([x - 0.06, 1.2, 0.09], [x + 0.06, 1.5, 0.13], IRON);
    base.box([x - 0.035, 1.47, 0.13], [x + 0.035, 1.5, 0.2], BRASS);
    board.add(new THREE.Mesh(base.geometry(), litMaterial()));
    const arm = new THREE.Group();
    arm.position.set(x, 1.35, 0.15);
    const ab = new Builder();
    ab.box([-0.012, 0, -0.012], [0.012, 0.17, 0.012], color("#c9c9d4"));
    ab.box([-0.045, 0.16, -0.025], [0.045, 0.2, 0.025], IRON);
    ab.cylinder([0, 0.2, 0], 0.025, 0.02, 0.05, 8, color("#1a1a1a"), { caps: true });
    arm.add(new THREE.Mesh(ab.geometry(), litMaterial()));
    board.add(arm);
    const tag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.09),
      new THREE.MeshLambertMaterial({ map: iconTexture(archiveVersions[v].style) }),
    );
    tag.position.set(x, 1.08, 0.1);
    board.add(tag);
    const lamp = bulb(glowTex, 0.32);
    lamp.glass.position.set(x, 1.62, 0.13);
    lamp.glow.position.set(x, 1.62, 0.16);
    board.add(lamp.glass, lamp.glow);
    const pick = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 0.3), proxyMaterial);
    pick.position.set(x, 1.33, 0.18);
    board.add(pick);
    return { v, arm, lamp, pick, angle: 2.3, level: 0, held: false };
  });

  const doorLamps = VERSION_ANGLES.slice(0, count).map((angle) => {
    const p = aroundArchive(angle, ARCHIVE.r);
    const holder = new THREE.Group();
    holder.position.set(p.x, 0, p.z);
    holder.rotation.y = p.facing;
    const cage = new Builder();
    const x = -OPENING.w / 2 - 0.2;
    cage.box([x - 0.07, OPENING.h + 0.28, 0], [x + 0.07, OPENING.h + 0.32, 0.16], IRON);
    cage.box([x - 0.015, OPENING.h + 0.32, 0.1], [x + 0.015, OPENING.h + 0.42, 0.13], IRON);
    holder.add(new THREE.Mesh(cage.geometry(), litMaterial()));
    const lamp = bulb(glowTex, 0.9);
    lamp.glass.position.set(x, OPENING.h + 0.48, 0.12);
    lamp.glow.position.set(x, OPENING.h + 0.48, 0.18);
    holder.add(lamp.glass, lamp.glow);
    group.add(holder);
    return { lamp, level: 0, chimed: false };
  });

  const lantern = new THREE.Group();
  const top = ARCHIVE.ceiling - 0.2;
  const stowed = 5.9;
  const lowered = 2.55;
  lantern.position.set(ARCHIVE.x, stowed, ARCHIVE.z);
  const lb = new Builder();
  lb.cylinder([0, -0.2, 0], 0.18, 0.18, 0.03, 6, IRON, { caps: true });
  lb.cylinder([0, 0.17, 0], 0.18, 0.06, 0.09, 6, IRON, { caps: true });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    lb.box([Math.cos(a) * 0.17 - 0.012, -0.18, Math.sin(a) * 0.17 - 0.012], [Math.cos(a) * 0.17 + 0.012, 0.17, Math.sin(a) * 0.17 + 0.012], IRON);
  }
  lb.ring([0, 0.3, 0], 0.03, 0.05, -0.01, 0.01, 8, IRON);
  lantern.add(new THREE.Mesh(lb.geometry(), litMaterial()));
  const flame = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, 0.34, 6),
    new THREE.MeshBasicMaterial({ color: "#3b3528", transparent: true, opacity: 0.85 }),
  );
  lantern.add(flame);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: "#ffcf3f", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  halo.scale.setScalar(2.6);
  lantern.add(halo);
  const chain = new THREE.Mesh(new THREE.BoxGeometry(0.025, 1, 0.025), new THREE.MeshLambertMaterial({ color: IRON }));
  group.add(lantern, chain);
  const light = new THREE.PointLight("#ffcf68", 0, 9, 1.6);
  lantern.add(light);
  const pick = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.6), proxyMaterial);
  lantern.add(pick);

  let order: number[] = [];
  let tripT = -1;
  let ringT = -1;
  let drained = false;
  let lanternLevel = 0;

  const setChain = () => {
    const len = top - (lantern.position.y + 0.32);
    chain.scale.y = Math.max(0.01, len);
    chain.position.set(ARCHIVE.x, lantern.position.y + 0.32 + len / 2, ARCHIVE.z);
  };
  setChain();

  return {
    group,
    switches,
    lantern: { pick },
    get lanternDown() {
      return ringT > 3.2 && !drained;
    },
    isOn: (pos: number) => order.includes(switches[pos].v),
    throwBy(pos: number, a: number): { taken: number; flip: Flip | null } {
      const s = switches[pos];
      if (tripT >= 0 || ringT >= 0) return { taken: 0, flip: null };
      s.held = true;
      const next = Math.max(0.2, Math.min(2.3, s.angle + a));
      const taken = next - s.angle;
      s.angle = next;
      const on = order.includes(s.v);
      const flip = on !== next < 1.25 ? this.flip(pos) : null;
      if (flip === "trip") s.held = false;
      return { taken, flip };
    },
    letGo(pos: number) {
      switches[pos].held = false;
    },
    flip(pos: number): Flip {
      const next = flipSwitch(order, switches[pos].v, count);
      play("bolt", 1.25);
      if (next.result === "trip") {
        order = [...order, switches[pos].v];
        tripT = 0;
      } else {
        order = next.order;
        if (next.result === "ring") ringT = 0;
      }
      return next.result;
    },
    drain() {
      drained = true;
      play("whoosh", 0.5);
    },
    restore(taken: boolean) {
      order = [...switches].map((sw) => sw.v).sort((a, b) => a - b);
      ringT = 10;
      drained = taken;
      for (const d of doorLamps) d.chimed = true;
    },
    get solved() {
      return ringT >= 0;
    },
    update(dt: number, time: number) {
      if (tripT >= 0) {
        tripT += dt;
        if (tripT > 0.25 && order.length) {
          order = [];
          play("bang", 1);
        }
        if (tripT > 0.9) tripT = -1;
      }
      for (const s of switches) {
        const on = order.includes(s.v);
        if (!s.held) s.angle += ((on ? 0.2 : 2.3) - s.angle) * (1 - Math.exp(-dt * 18));
        s.arm.rotation.x = s.angle;
        const want = on ? (tripT >= 0 ? 0.3 + 0.7 * Math.abs(Math.sin(time * 40)) : 1) : 0;
        s.level += (want - s.level) * (1 - Math.exp(-dt * 14));
        s.lamp.set(s.level);
      }
      doorLamps.forEach((d, i) => {
        const on = order.includes(i);
        const chase = ringT >= 0 ? Math.max(0, Math.min(1, (ringT - 0.6 - i * 0.18) * 4)) : 0;
        const pulse = ringT >= 0 && ringT > 2 ? 0.85 + 0.15 * Math.sin(time * 3 + i) : 1;
        const want = (ringT >= 0 ? Math.max(chase, on ? 0.6 : 0) : on ? 1 : 0) * pulse;
        if (chase > 0 && !d.chimed) {
          d.chimed = true;
          play("lamp", 0.7);
        }
        d.level += (want - d.level) * (1 - Math.exp(-dt * 10));
        d.lamp.set(d.level);
      });
      if (ringT >= 0) {
        const before = ringT;
        ringT += dt;
        if (before < 1.8 && ringT >= 1.8) play("chirp");
        if (before < 2.2 && ringT >= 2.2) play("slide");
        const u = Math.max(0, Math.min(1, (ringT - 2.2) / 1.0));
        lantern.position.y = stowed + (lowered - stowed) * (u * u * (3 - 2 * u));
        lantern.rotation.y = Math.sin(time * 0.8) * 0.15;
        setChain();
      }
      const want = ringT >= 1.8 && !drained ? 1 : 0;
      lanternLevel += (want - lanternLevel) * (1 - Math.exp(-dt * 3));
      (flame.material as THREE.MeshBasicMaterial).color.set("#3b3528").lerp(new THREE.Color("#ffe8a8"), lanternLevel);
      (halo.material as THREE.SpriteMaterial).opacity = lanternLevel * 0.95;
      light.intensity = lanternLevel * 3.2 * (0.94 + 0.06 * Math.sin(time * 9));
    },
  };
}

