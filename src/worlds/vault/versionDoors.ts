import * as THREE from "three";
import type { Motion } from "../../engine/interact";
import { palette } from "../../palette";
import type { Sound } from "./audio";
import { Builder, canvasTexture, color, hash, litMaterial } from "./geo";
import type { ArchiveVersion, DoorStyle } from "./versions";

export const OPENING = { w: 1.4, h: 2.6, depth: 1.5 };

export interface DoorGrip {
  object: THREE.Object3D;
  motion: Motion;
  move(amount: number): number;
  start?(): void;
  end?(): void;
}

export interface DoorLeaf {
  object: THREE.Object3D;
  size: [number, number, number];
  center: [number, number, number];
  gone?: () => boolean;
}

export interface VersionDoor {
  version: ArchiveVersion;
  group: THREE.Group;
  progress: number;
  grip: DoorGrip;
  shove?: number;
  leaves: DoorLeaf[];
  shut(): void;
  update(dt: number, t: number): void;
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const AXIS = { up: new THREE.Vector3(0, 1, 0), left: new THREE.Vector3(-1, 0, 0), inward: new THREE.Vector3(0, 0, -1) };

type Emit = (s: Sound, intensity?: number) => void;

class Spring {
  v = 0;
  constructor(
    public x: number,
    private k: number,
    private c: number,
  ) {}
  step(target: number, dt: number) {
    const n = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += ((target - this.x) * this.k - this.v * this.c) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

function labelTexture(v: ArchiveVersion) {
  return canvasTexture(512, 176, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 176);
    grad.addColorStop(0, "#2a2410");
    grad.addColorStop(1, "#161208");
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 176);
    g.strokeStyle = "#c9a24a";
    g.lineWidth = 6;
    g.strokeRect(8, 8, 496, 160);
    g.textAlign = "center";
    g.fillStyle = palette.gold;
    g.font = "600 64px Fredoka, Nunito, sans-serif";
    g.fillText(`v${v.version}`, 256, 72);
    g.fillStyle = "#f3f2ee";
    let size = 28;
    g.font = `700 ${size}px Nunito, sans-serif`;
    while (g.measureText(v.description).width > 460) {
      size -= 1;
      g.font = `700 ${size}px Nunito, sans-serif`;
    }
    g.fillText(v.description, 256, 114);
    g.fillStyle = "#c9b98a";
    g.font = "800 20px Nunito, sans-serif";
    g.fillText(v.date.toUpperCase(), 256, 150);
  });
}

function beyondTexture(style: DoorStyle, bg: string) {
  return canvasTexture(256, 384, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 384);
    const r = (i: number, k = 0) => hash(i, k, style.length);
    if (style === "template") {
      const syntax = ["#e06c75", "#98c379", "#61afef", "#e5c07b", "#c678dd"];
      for (let i = 0; i < 46; i++) {
        g.fillStyle = syntax[i % syntax.length];
        g.globalAlpha = 0.55;
        g.fillRect(10 + Math.floor(r(i) * 4) * 14, 10 + i * 8, 30 + r(i, 1) * 120, 4);
      }
      g.globalAlpha = 1;
      g.fillStyle = "#ffffff";
      g.fillRect(60, 120, 136, 150);
      g.fillStyle = "#ff7043";
      g.fillRect(74, 240, 56, 16);
      g.fillStyle = "#c8c8c8";
      for (let i = 0; i < 6; i++) g.fillRect(140, 136 + i * 14, 46, 5);
    } else if (style === "blank") {
      g.fillStyle = "#111111";
      for (let i = 0; i < 4; i++) g.fillRect(28 + (i === 3 ? 40 : 0), 150 + i * 22, i === 3 ? 120 : 200, 9);
    } else if (style === "cipher") {
      g.font = "600 18px monospace";
      g.fillStyle = "rgba(127,226,131,0.35)";
      for (let y = 0; y < 22; y++)
        for (let x = 0; x < 12; x++) g.fillText("0123456789abcdef"[Math.floor(r(x * 31 + y) * 16)], 8 + x * 21, 20 + y * 17);
    } else {
      for (let i = 0; i < 70; i++) {
        g.fillStyle = style === "dots" ? "rgba(255,245,220,0.8)" : "rgba(232,237,255,0.9)";
        g.beginPath();
        g.arc(r(i) * 256, r(i, 1) * 384, style === "dots" ? 1.5 + r(i, 2) * 2.5 : 0.6 + r(i, 2) * 1.4, 0, Math.PI * 2);
        g.fill();
      }
      if (style === "dots") {
        g.fillStyle = palette.turquoise;
        g.fillRect(0, 330, 256, 54);
      } else {
        g.fillStyle = palette.gold;
        g.beginPath();
        g.roundRect(58, 220, 140, 44, 22);
        g.fill();
      }
    }
  });
}

function shell(v: ArchiveVersion, frame: THREE.Color) {
  const group = new THREE.Group();
  const { w, h, depth } = OPENING;
  const bg = color(v.beyond);
  const a = new Builder();
  const side = bg.clone().multiplyScalar(0.7);
  a.quad([-w / 2, 0, 0], [-w / 2, 0, -depth], [-w / 2, h, -depth], [-w / 2, h, 0], side);
  a.quad([w / 2, 0, -depth], [w / 2, 0, 0], [w / 2, h, 0], [w / 2, h, -depth], side);
  a.quad([-w / 2, h, 0], [-w / 2, h, -depth], [w / 2, h, -depth], [w / 2, h, 0], side.clone().multiplyScalar(0.8));
  a.quad([-w / 2, 0.005, -depth], [-w / 2, 0.005, 0], [w / 2, 0.005, 0], [w / 2, 0.005, -depth], side.clone().multiplyScalar(0.9));
  group.add(new THREE.Mesh(a.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true })));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: beyondTexture(v.style, v.beyond) }));
  back.position.set(0, h / 2, -depth);
  group.add(back);

  const f = new Builder();
  const jamb = 0.2;
  f.box([-w / 2 - jamb, 0, -0.05], [-w / 2, h + jamb, 0.16], frame, { jitter: 0.04 });
  f.box([w / 2, 0, -0.05], [w / 2 + jamb, h + jamb, 0.16], frame, { jitter: 0.04 });
  f.box([-w / 2, h, -0.05], [w / 2, h + jamb, 0.16], frame, { jitter: 0.04 });
  const frameMesh = new THREE.Mesh(f.geometry(), litMaterial());
  group.add(frameMesh);

  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.43), new THREE.MeshLambertMaterial({ map: labelTexture(v) }));
  label.position.set(0, h + 0.5, 0.06);
  group.add(label);
  return { group };
}

function slab(b: Builder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, col: THREE.Color) {
  b.box([x0, y0, z0], [x1, y1, z1], col);
}

function templateDoor(v: ArchiveVersion, emit: Emit): VersionDoor {
  const { group } = shell(v, color("#1d2230"));
  const { w, h } = OPENING;
  const deco = new Builder();
  const syntax = ["#e06c75", "#98c379", "#61afef", "#e5c07b"].map(color);
  for (let i = 0; i < 12; i++) {
    const y = 0.25 + i * 0.22;
    for (const side of [-1, 1]) {
      const x = side * (w / 2 + 0.1);
      const len = 0.05 + hash(i, side) * 0.08;
      deco.box([x - len, y, 0.16], [x + len, y + 0.03, 0.18], syntax[(i + (side > 0 ? 1 : 0)) % 4], { glow: 0.6 });
    }
  }
  group.add(new THREE.Mesh(deco.geometry(), litMaterial()));
  const hinge = new THREE.Group();
  hinge.position.set(-w / 2, 0, -0.02);
  const b = new Builder();
  slab(b, 0, w, 0.01, h - 0.01, -0.05, 0.02, color("#f4f4f2"));
  slab(b, 0.12, 0.62, 1.55, 2.3, 0.02, 0.03, color("#9aa0a8"));
  for (let i = 0; i < 6; i++) slab(b, 0.72, 1.25, 2.2 - i * 0.12, 2.24 - i * 0.12, 0.02, 0.03, color("#c4c7cc"));
  slab(b, 0.18, 0.72, 0.98, 1.16, 0.02, 0.07, color("#ff7043"));
  slab(b, 1.18, 1.3, 1.0, 1.12, 0.02, 0.1, color("#d0d3d8"));
  hinge.add(new THREE.Mesh(b.geometry(), litMaterial()));
  group.add(hinge);
  const spring = new Spring(0, 7, 3.4);
  let held = false;
  let crooked = 0;
  let creaked = false;
  const door: VersionDoor = {
    version: v,
    group,
    progress: 0,
    grip: {
      object: hinge,
      motion: { kind: "turn", axis: AXIS.up, center: hinge.position.clone() },
      move(a) {
        const next = clamp(spring.x + a, 0, 1.75);
        const taken = next - spring.x;
        spring.x = next;
        spring.v = 0;
        if (!creaked && next > 0.1) {
          creaked = true;
          emit("creak", 0.7);
        }
        return taken;
      },
      start: () => (held = true),
      end: () => (held = false),
    },
    shove: 1.3,
    leaves: [{ object: hinge, size: [w, h, 0.07], center: [w / 2, h / 2, -0.015] }],
    shut() {
      held = false;
      spring.v = -4;
    },
    update(dt) {
      if (!held) spring.step(0, dt);
      if (spring.x < 0.05) creaked = false;
      if (spring.x < 0) {
        spring.x = 0;
        if (spring.v < -0.8) {
          emit("bang", Math.min(1, -spring.v / 3));
          crooked = Math.min(0.05, crooked + 0.012);
        }
        spring.v *= -0.3;
      }
      hinge.rotation.y = spring.x;
      hinge.rotation.z = -crooked * Math.min(1, spring.x * 3);
      door.progress = spring.x / 1.75;
    },
  };
  return door;
}

function blankDoor(v: ArchiveVersion, emit: Emit): VersionDoor {
  const { group } = shell(v, color("#f7f7f5"));
  const { w, h } = OPENING;
  const leaf = new THREE.Group();
  const b = new Builder();
  slab(b, -w / 2, w / 2, 0.01, h - 0.01, -0.12, -0.06, color("#ffffff"));
  leaf.add(new THREE.Mesh(b.geometry(), litMaterial()));
  const note = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.18),
    new THREE.MeshBasicMaterial({
      transparent: true,
      map: canvasTexture(512, 84, (g) => {
        g.fillStyle = "#111111";
        g.font = "500 34px sans-serif";
        g.textAlign = "center";
        g.fillText("come check back soon", 256, 52);
      }),
    }),
  );
  note.position.set(0, 1.62, -0.055);
  leaf.add(note);
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.025), new THREE.MeshBasicMaterial({ color: "#111111" }));
  bar.position.set(0, 1.45, -0.054);
  bar.scale.x = 0.001;
  leaf.add(bar);
  group.add(leaf);
  const travel = w + 0.05;
  let open = 0;
  let closing = false;
  let slid = false;
  const door: VersionDoor = {
    version: v,
    group,
    progress: 0,
    grip: {
      object: leaf,
      motion: { kind: "slide", axis: AXIS.left },
      move(m) {
        closing = false;
        const next = clamp(open + m / travel, 0, 1);
        const taken = (next - open) * travel;
        open = next;
        if (!slid && Math.abs(taken) > 0.01) {
          slid = true;
          emit("slide");
        }
        return taken;
      },
      end: () => (slid = false),
    },
    leaves: [{ object: leaf, size: [w, h, 0.06], center: [0, h / 2, -0.09] }],
    shut() {
      closing = true;
      emit("slide");
    },
    update(dt) {
      if (closing) open = Math.max(0, open - dt * 3);
      bar.scale.x = Math.max(0.001, open * 0.9);
      bar.position.x = -0.45 + open * 0.45;
      leaf.position.x = -open * travel;
      door.progress = open;
    },
  };
  return door;
}

function dotsDoor(v: ArchiveVersion, emit: Emit, glow: THREE.Texture): VersionDoor {
  const { group } = shell(v, color("#1e293b"));
  const { w, h } = OPENING;
  const panel = new THREE.Group();
  group.add(panel);
  const leaves = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set((side * w) / 2, 0, -0.02);
    const b = new Builder();
    const x0 = side < 0 ? 0 : -w / 2;
    const x1 = side < 0 ? w / 2 : 0;
    slab(b, x0 + 0.01, x1 - 0.01, 0.01, h - 0.01, -0.06, 0.02, color("#1e293b"));
    slab(b, x0 + 0.01, x1 - 0.01, 0.01, 0.42, 0.02, 0.04, color(palette.turquoise));
    slab(b, side < 0 ? x1 - 0.12 : x0 + 0.06, side < 0 ? x1 - 0.06 : x0 + 0.12, 1.0, 1.35, 0.02, 0.08, color("#c9a24a"));
    pivot.add(new THREE.Mesh(b.geometry(), litMaterial()));
    panel.add(pivot);
    return { pivot, side, x0, x1 };
  });
  const n = 46;
  const home = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) home.set([(hash(i) - 0.5) * (w - 0.1), 0.55 + hash(i, 1) * (h - 0.7), 0.05], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(home.slice(), 3));
  const dots = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ size: 0.09, map: glow, color: "#fff5dc", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  group.add(dots);
  const push = 0.6;
  let a = 0;
  let closing = false;
  let thumped = false;
  let drift = 0;
  const door: VersionDoor = {
    version: v,
    group,
    progress: 0,
    grip: {
      object: panel,
      motion: { kind: "slide", axis: AXIS.inward },
      move(m) {
        closing = false;
        const next = clamp(a + (m / push) * 1.45, 0, 1.45);
        const taken = ((next - a) / 1.45) * push;
        a = next;
        if (!thumped && a > 0.05) {
          thumped = true;
          emit("thump", 0.8);
        }
        return taken;
      },
    },
    shove: 0.5,
    leaves: leaves.map((l) => ({ object: l.pivot, size: [w / 2 - 0.02, h, 0.08] as [number, number, number], center: [(l.x0 + l.x1) / 2, h / 2, -0.02] as [number, number, number] })),
    shut() {
      closing = true;
      emit("whoosh", 0.8);
    },
    update(dt, t) {
      if (closing) a = Math.max(0, a - dt * 3);
      if (a < 0.02) thumped = false;
      for (const l of leaves) l.pivot.rotation.y = -l.side * a;
      const want = a > 0.9;
      drift = Math.max(0, Math.min(1, drift + (want ? dt / 2.2 : -dt / 0.6)));
      const pos = geo.getAttribute("position") as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      for (let i = 0; i < n; i++) {
        const lift = drift * drift * (1.4 + hash(i, 4) * 2.2);
        arr[i * 3] = home[i * 3] + Math.sin(t * 0.8 + i) * 0.08 * drift + Math.sign(home[i * 3]) * drift * 0.5;
        arr[i * 3 + 1] = home[i * 3 + 1] + lift;
        arr[i * 3 + 2] = home[i * 3 + 2] + drift * 0.35;
      }
      pos.needsUpdate = true;
      (dots.material as THREE.PointsMaterial).opacity = 1 - drift * 0.85;
      door.progress = Math.min(1, a / 1.3);
    },
  };
  return door;
}

function slapDoor(v: ArchiveVersion, emit: Emit, glow: THREE.Texture): VersionDoor {
  const { group } = shell(v, color("#1b2333"));
  const { w, h } = OPENING;
  const shutter = new THREE.Group();
  const slats: THREE.Mesh[] = [];
  const count = 9;
  for (let i = 0; i < count; i++) {
    const b = new Builder();
    const sh = h / count;
    slab(b, -w / 2, w / 2, 0, sh - 0.015, -0.07, 0.0, color(i % 2 ? "#1b2333" : "#222c40"));
    slab(b, -w / 2, w / 2, sh - 0.03, sh - 0.015, 0.0, 0.01, color("#3a4763"));
    const slat = new THREE.Mesh(b.geometry(), litMaterial());
    slat.position.y = i * sh;
    shutter.add(slat);
    slats.push(slat);
  }
  const hand = new THREE.Group();
  const hb = new Builder();
  const gold = color(palette.gold);
  hb.box([-0.2, -0.24, 0], [0.2, 0.16, 0.08], gold);
  [-0.15, -0.05, 0.05, 0.15].forEach((x, i) => hb.box([x - 0.04, 0.16, 0.0], [x + 0.04, 0.4 + (i === 1 || i === 2 ? 0.05 : 0), 0.07], gold));
  hb.box([0.2, -0.12, 0], [0.34, -0.03, 0.07], gold);
  hb.box([-0.21, -0.25, 0.08], [0.21, 0.17, 0.09], color("#e0b02c"));
  hand.add(new THREE.Mesh(hb.geometry(), litMaterial()));
  hand.position.set(0, 1.25, 0.02);
  shutter.add(hand);
  group.add(shutter);
  const sparks = new THREE.BufferGeometry();
  const sn = 26;
  const dirs = Float32Array.from({ length: sn * 3 }, (_, i) => (hash(i, 7) - 0.5) * (i % 3 === 2 ? 1 : 2.4));
  sparks.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(sn * 3), 3));
  const sparkMat = new THREE.PointsMaterial({ size: 0.12, map: glow, color: palette.gold, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const sparkPts = new THREE.Points(sparks, sparkMat);
  group.add(sparkPts);
  const lift = new Spring(0, 45, 6.5);
  const depth = 0.24;
  let pressed = 0;
  let clapT = -1;
  let upT = -1;
  const door: VersionDoor = {
    version: v,
    group,
    progress: 0,
    grip: {
      object: hand,
      motion: { kind: "slide", axis: AXIS.inward },
      move(m) {
        if (upT >= 0) return 0;
        const next = clamp(pressed + m, 0, depth);
        const taken = next - pressed;
        pressed = next;
        if (pressed >= depth - 0.02) {
          clapT = 0;
          upT = 0;
        }
        return taken;
      },
    },
    leaves: [{ object: slats[0], size: [w, h, 0.08], center: [0, h / 2, -0.035] }],
    shut() {
      if (upT >= 0) upT = 7;
    },
    update(dt) {
      if (upT >= 0) {
        if (upT < 0.45 && upT + dt >= 0.45) emit("slide");
        upT += dt;
        if (upT > 7 && upT - dt <= 7) emit("whoosh", 0.6);
        if (upT > 7 && lift.x < 0.02) upT = -1;
      }
      pressed = upT >= 0 ? pressed : Math.max(0, pressed - dt * 0.6);
      hand.position.z = 0.3 - pressed;
      hand.rotation.x = -(1 - pressed / depth) * 0.25;
      if (clapT >= 0) {
        if (clapT < 0.18 && clapT + dt >= 0.18) emit("clap");
        clapT += dt;
        const u = Math.max(0, clapT - 0.18);
        const p = sparks.getAttribute("position") as THREE.BufferAttribute;
        const arr = p.array as Float32Array;
        for (let i = 0; i < sn; i++) {
          arr[i * 3] = dirs[i * 3] * u;
          arr[i * 3 + 1] = 1.35 + dirs[i * 3 + 1] * u - u * u * 1.6;
          arr[i * 3 + 2] = 0.3 + Math.abs(dirs[i * 3 + 2]) * u;
        }
        p.needsUpdate = true;
        sparkMat.opacity = u > 0 ? Math.max(0, 1 - u / 0.9) : 0;
        if (u > 1) clapT = -1;
      }
      const up = lift.step(upT >= 0.45 && upT <= 7 ? 1 : 0, dt);
      const sh = h / count;
      slats.forEach((s, i) => {
        s.position.y = i * sh + up * (h - 0.05) + Math.max(0, up) * i * 0.012;
        s.visible = s.position.y < h + 0.15;
      });
      hand.visible = 1.25 + up * h < h;
      hand.position.y = 1.25 + up * (h - 0.05);
      door.progress = Math.min(1, up / 0.85);
    },
  };
  return door;
}

function cipherDoor(v: ArchiveVersion, emit: Emit): VersionDoor {
  const { group } = shell(v, color("#202a3c"));
  const { w, h } = OPENING;
  const R = 0.68;
  const cy = 1.3;
  const plate = new Builder();
  const steel = color("#2c3a55");
  const segs = 24;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const sq = (a: number): [number, number, number] => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const kx = w / 2 / Math.abs(c || 1e-6);
      const ky = (s > 0 ? h - cy : cy) / Math.abs(s || 1e-6);
      const k = Math.min(kx, ky);
      return [c * k, cy + s * k, 0.01];
    };
    const ci = (a: number): [number, number, number] => [Math.cos(a) * R, cy + Math.sin(a) * R, 0.01];
    plate.quad(ci(a0), sq(a0), sq(a1), ci(a1), steel.clone().multiplyScalar(0.9 + 0.2 * hash(i)));
  }
  plate.ring([0, cy, 0], R, R + 0.12, 0.01, 0.07, segs, color("#7fe283"), color("#2c3a55"));
  group.add(new THREE.Mesh(plate.geometry(), litMaterial()));
  const blades: THREE.Group[] = [];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * R, cy + Math.sin(a) * R, -0.02 - i * 0.004);
    const b = new Builder();
    const p0: [number, number, number] = [0, 0, 0];
    const a1 = a + (Math.PI * 2) / n + 0.35;
    const p1: [number, number, number] = [Math.cos(a1) * R - Math.cos(a) * R, Math.sin(a1) * R - Math.sin(a) * R, 0];
    const p2: [number, number, number] = [-Math.cos(a) * R * 1.05, -Math.sin(a) * R * 1.05, 0];
    const tone = color(i % 2 ? "#26324a" : "#2f3d5a");
    b.tri(p0, p1, p2, tone);
    b.tri(p0, p2, p1, tone.clone().multiplyScalar(0.8));
    b.box([p2[0] * 0.5 - 0.02, p2[1] * 0.5 - 0.02, 0], [p2[0] * 0.5 + 0.02, p2[1] * 0.5 + 0.02, 0.01], color("#7fe283"), { glow: 0.8 });
    pivot.add(new THREE.Mesh(b.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
    group.add(pivot);
    blades.push(pivot);
  }
  const glyphTex = canvasTexture(256, 256, () => {});
  const glyphCtx = (glyphTex.image as HTMLCanvasElement).getContext("2d")!;
  const glyphs = new THREE.Mesh(
    new THREE.CircleGeometry(R * 0.98, 32),
    new THREE.MeshBasicMaterial({ map: glyphTex, transparent: true, depthWrite: false }),
  );
  glyphs.position.set(0, cy, 0.02);
  group.add(glyphs);
  const target = `v${v.version}`;
  let solved = 0;
  let last = -1;
  const draw = (t: number) => {
    const tick = Math.floor(t * 12);
    if (tick === last) return;
    last = tick;
    const g = glyphCtx;
    g.clearRect(0, 0, 256, 256);
    g.font = "600 30px monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const chars = "0123456789abcdef#$%&";
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < 7; x++) {
        const centerRow = y === 3 && x >= 2 && x < 2 + target.length;
        const settled = centerRow && solved > (x - 2 + 1) / (target.length + 1);
        g.fillStyle = settled ? palette.gold : `rgba(127,226,131,${centerRow ? 0.9 : 0.45})`;
        g.fillText(settled ? target[x - 2] : chars[Math.floor(hash(x, y, tick) * chars.length)], 26 + x * 34, 26 + y * 34);
      }
    glyphTex.needsUpdate = true;
  };
  draw(0);
  let k = 0;
  let closing = false;
  let was = false;
  const twist = 1.25;
  const door: VersionDoor = {
    version: v,
    group,
    progress: 0,
    grip: {
      object: glyphs,
      motion: { kind: "turn", axis: AXIS.inward, center: new THREE.Vector3(0, cy, 0) },
      move(a) {
        closing = false;
        const next = clamp(k + a / twist, 0, 1);
        const taken = (next - k) * twist;
        k = next;
        return taken;
      },
    },
    leaves: [{ object: group, size: [w, h, 0.08], center: [0, h / 2, -0.02], gone: () => door.progress > 0.85 }],
    shut() {
      closing = true;
    },
    update(dt, t) {
      if (closing) k = Math.max(0, k - dt * 2);
      solved = Math.min(1.2, k * 2.4);
      const go = k > 0.5;
      if (go !== was) emit("iris", go ? 1 : 0.6);
      was = go;
      blades.forEach((p) => (p.rotation.z = -k * twist));
      (glyphs.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k * 1.6);
      glyphs.visible = k < 0.62;
      if (glyphs.visible) draw(t);
      door.progress = Math.min(1, k / 0.9);
    },
  };
  return door;
}

export function createVersionDoor(v: ArchiveVersion, emit: Emit, glow: THREE.Texture): VersionDoor {
  if (v.style === "template") return templateDoor(v, emit);
  if (v.style === "blank") return blankDoor(v, emit);
  if (v.style === "dots") return dotsDoor(v, emit, glow);
  if (v.style === "slap") return slapDoor(v, emit, glow);
  return cipherDoor(v, emit);
}
