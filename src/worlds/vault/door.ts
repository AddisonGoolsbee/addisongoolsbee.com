import * as THREE from "three";
import { assemble, chamferBox, lathe, part, rod, type RGB } from "../../engine/style/shapes";
import { Builder, canvasTexture, color, litMaterial } from "./geo";
import { DOOR } from "./layout";
import { POSITIONS } from "./lock";
import { palette } from "../../palette";
import { clues } from "./puzzle";

export type DoorEvent = "bolt" | "hiss" | "ratchet" | "swing" | "settle" | "open";

const STEEL = color("#5d6680");
const STEEL_DARK = color("#363d52");
const STEEL_HI = color("#8e97ad");
const BRASS = color("#c9a24a");
const BRASS_DARK = color("#8a6a24");
const TEAL = color("#1f8f86");
const CREAM = color(palette.moonlit);

export const OPEN_ANGLE = (100 * Math.PI) / 180;
const HEAVY = 0.45;
const AJAR = 0.07;
const BOLT_ANGLES = [0, 60, 120, 180, 240, 300].map((d) => (d * Math.PI) / 180);
const BOLT_TRAVEL = 0.42;
const WINDOW_COLORS = clues.map((c) => palette[c.color]);

const tone = (c: THREE.Color, k = 1): RGB => [c.r * k, c.g * k, c.b * k];

const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

function dialFace() {
  return canvasTexture(512, 512, (g) => {
    g.translate(256, 256);
    const grad = g.createRadialGradient(-60, -80, 20, 0, 0, 256);
    grad.addColorStop(0, "#fffdf6");
    grad.addColorStop(1, "#d9d2bd");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, 256, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = palette.ink;
    g.fillStyle = palette.ink;
    for (let n = 0; n < POSITIONS; n++) {
      g.save();
      g.rotate((-n * 2 * Math.PI) / POSITIONS);
      const major = n % 5 === 0;
      g.lineWidth = major ? 9 : 5;
      g.beginPath();
      g.moveTo(0, -248);
      g.lineTo(0, major ? -196 : -218);
      g.stroke();
      if (major) {
        g.font = "600 62px Fredoka, Nunito, sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(String(n), 0, -150);
      }
      g.restore();
    }
    g.fillStyle = palette.turquoise;
    g.beginPath();
    g.arc(0, 0, 70, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = palette.gold;
    g.beginPath();
    g.arc(0, 0, 22, 0, Math.PI * 2);
    g.fill();
  });
}

type TumblerState = "set" | "live" | "empty" | "wrong" | "right";

class TumblerWindow {
  readonly texture: THREE.CanvasTexture;
  private readonly g: CanvasRenderingContext2D;
  private key = "";

  constructor(private readonly tint: string) {
    this.texture = canvasTexture(160, 112, () => {});
    this.g = (this.texture.image as HTMLCanvasElement).getContext("2d")!;
  }

  show(value: number | null, state: TumblerState) {
    const key = `${value}:${state}`;
    if (key === this.key) return;
    this.key = key;
    const g = this.g;
    g.fillStyle = state === "wrong" ? "#c4243c" : state === "right" ? "#1f8a5a" : "#0a0e1f";
    g.fillRect(0, 0, 160, 112);
    g.fillStyle = "rgba(255,255,255,0.07)";
    g.fillRect(0, 0, 160, 40);
    g.fillStyle = this.tint;
    g.fillRect(0, 100, 160, 12);
    g.font = "600 76px Fredoka, Nunito, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#fff3d6";
    g.globalAlpha = state === "live" ? 0.72 : state === "empty" ? 0.3 : 1;
    const text = value === null ? "··" : String(value).padStart(2, "0");
    g.fillText(text, 80, 56);
    g.globalAlpha = 1;
    this.texture.needsUpdate = true;
  }
}

export class VaultDoor {
  readonly pivot = new THREE.Group();
  readonly body = new THREE.Group();
  readonly wheel = new THREE.Group();
  readonly dial = new THREE.Group();
  private readonly bolts: THREE.Object3D[] = [];
  private readonly windows = WINDOW_COLORS.map((c) => new TumblerWindow(c));
  private rattleT = -1;
  private nudgeT = -1;
  private seq = -1;
  private ajarT = -1;
  private fired = new Set<string>();
  private wheelSpin = 0;
  private spinFrom = 0;
  wheelHeld: number | null = null;
  private dialShown = 0;
  private dialVel = 0;
  private dialTarget = 0;
  angle = 0;
  open = false;
  free = false;

  constructor(private readonly emit: (e: DoorEvent, i?: number) => void) {
    const frontZ = DOOR.z + DOOR.depth / 2;
    this.pivot.position.set(DOOR.hingeX, DOOR.y, frontZ);
    this.body.position.set(-DOOR.hingeX, 0, 0);
    this.pivot.add(this.body);

    const b = new Builder();
    b.cylinder([0, 0, -DOOR.depth], DOOR.r, DOOR.r, DOOR.depth - 0.04, 28, STEEL, { axis: "z", caps: true, spin: Math.PI / 28 });
    b.ring([0, 0, 0], 1.66, DOOR.r - 0.02, -0.06, 0.04, 28, STEEL_HI, STEEL);
    b.ring([0, 0, 0], 1.2, 1.3, -0.04, 0.025, 28, TEAL);
    b.ring([0, 0, 0], 0.5, 0.64, -0.04, 0.1, 18, BRASS, BRASS_DARK);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      b.cylinder([Math.cos(a) * 1.83, Math.sin(a) * 1.83, 0.03], 0.05, 0.035, 0.05, 6, BRASS, { axis: "z", caps: true });
    }
    const front: THREE.BufferGeometry[] = [];
    for (const [i, x] of [-0.42, 0, 0.42].entries()) {
      front.push(part(chamferBox(0.44, 0.29, 0.36, 0.025), tone(STEEL_DARK), { at: [x, 1.255, 0.14], jitter: 0.03 }));
      front.push(part(chamferBox(0.42, 0.05, 0.38, 0.012), tone(color(WINDOW_COLORS[i])), { at: [x, 1.42, 0.15], jitter: 0.02 }));
    }
    front.push(part(chamferBox(0.1, 0.16, 0.31, 0.02), tone(BRASS), { at: [0, 0.7, 0.205] }));
    for (const a of BOLT_ANGLES) {
      const at = (r: number, z: number): [number, number, number] => [Math.cos(a) * r, Math.sin(a) * r, z];
      front.push(part(chamferBox(0.38, 0.26, 0.15, 0.03), tone(STEEL_DARK), { at: at(1.42, 0.055), rot: [0, 0, a], jitter: 0.03 }));
      for (const r of [1.3, 1.54]) front.push(part(rod(0.03, 0.03, 6, 0), tone(STEEL_HI), { at: at(r, 0.14), rot: [Math.PI / 2, 0, 0] }));
    }
    b.add(assemble(front));
    const back = -DOOR.depth - 0.001;
    b.ring([0, 0, back], 0.3, 1.75, -0.05, 0, 24, BRASS_DARK, BRASS_DARK);
    b.cylinder([0, 0, back - 0.2], 0.42, 0.42, 0.2, 12, BRASS, { axis: "z", caps: true });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      b.box([Math.cos(a) * 0.46 - 0.05, Math.sin(a) * 0.46 - 0.05, back - 0.2], [Math.cos(a) * 0.46 + 0.05, Math.sin(a) * 0.46 + 0.05, back - 0.02], BRASS);
    }
    for (const a of BOLT_ANGLES) {
      const c = Math.cos(a);
      const s = Math.sin(a);
      for (let k = 0; k < 5; k++) {
        const r = 0.5 + k * 0.28;
        b.box([c * r - 0.07, s * r - 0.07, back - 0.12], [c * r + 0.07, s * r + 0.07, back - 0.02], k % 2 ? STEEL_HI : STEEL);
      }
      b.cylinder([c * 1.95, s * 1.95, back - 0.18], 0.12, 0.12, 0.18, 8, STEEL_HI, { axis: "z", caps: true });
    }
    const bodyMesh = new THREE.Mesh(b.geometry(), litMaterial());
    this.body.add(bodyMesh);

    for (const [i, x] of [-0.42, 0, 0.42].entries()) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.26), new THREE.MeshBasicMaterial({ map: this.windows[i].texture }));
      pane.position.set(x, 1.255, 0.325);
      this.body.add(pane);
    }

    for (const a of BOLT_ANGLES) {
      const arm = new THREE.Group();
      arm.rotation.z = a;
      const bb = new Builder();
      bb.add(
        assemble([
          part(chamferBox(1.05, 0.17, 0.11, 0.02), tone(STEEL_HI), { at: [0.525, 0, 0.075], jitter: 0.03 }),
          part(chamferBox(0.13, 0.2, 0.15, 0.025), tone(BRASS), { at: [1.015, 0, 0.075] }),
          part(chamferBox(0.7, 0.06, 0.03, 0), tone(STEEL), { at: [0.45, 0, 0.14] }),
        ]),
      );
      const bolt = new THREE.Mesh(bb.geometry(), litMaterial());
      bolt.position.x = 1.38;
      arm.add(bolt);
      this.body.add(arm);
      this.bolts.push(bolt);
    }

    const w = new Builder();
    w.cylinder([0, 0, 0], 0.5, 0.46, 0.2, 14, BRASS, { axis: "z", caps: true });
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const steps = 6;
      for (let k = 0; k < steps; k++) {
        const r0 = 0.45 + (k / steps) * 0.55;
        const r1 = 0.45 + ((k + 1) / steps) * 0.55;
        const half = 0.065;
        const p = (r: number, o: number, z: number): [number, number, number] => [c * r - s * o, s * r + c * o, z];
        const col = k % 2 ? BRASS : BRASS_DARK.clone().lerp(BRASS, 0.5);
        w.quad(p(r0, -half, 0.16), p(r1, -half, 0.16), p(r1, half, 0.16), p(r0, half, 0.16), col);
        w.quad(p(r0, half, 0.04), p(r1, half, 0.04), p(r1, half, 0.16), p(r0, half, 0.16), BRASS_DARK);
        w.quad(p(r0, -half, 0.16), p(r1, -half, 0.16), p(r1, -half, 0.04), p(r0, -half, 0.04), BRASS_DARK);
        if (k === steps - 1) w.cylinder([c * 1.02, s * 1.02, 0.04], 0.085, 0.07, 0.34, 8, CREAM, { axis: "z", caps: true });
      }
    }
    w.ring([0, 0, 0], 0.94, 1.08, 0.02, 0.2, 28, BRASS, BRASS_DARK);
    const wheelMesh = new THREE.Mesh(w.geometry(), litMaterial());
    this.wheel.add(wheelMesh);
    this.wheel.position.z = 0.06;
    this.body.add(this.wheel);

    const hidden = new THREE.MeshBasicMaterial({ visible: false });
    const wheelHit = new THREE.Mesh(new THREE.RingGeometry(0.46, 1.12, 24), hidden);
    wheelHit.position.z = 0.25;
    this.wheel.add(wheelHit);

    const d = new Builder();
    d.cylinder([0, 0, 0], 0.42, 0.4, 0.12, 40, color("#d8cfb4"), { axis: "z", spin: 0 });
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      if (i % 2) d.box([Math.cos(a) * 0.41 - 0.015, Math.sin(a) * 0.41 - 0.015, 0.01], [Math.cos(a) * 0.41 + 0.015, Math.sin(a) * 0.41 + 0.015, 0.11], BRASS_DARK);
    }
    d.cylinder([0, 0, 0.12], 0.12, 0.1, 0.12, 10, BRASS, { axis: "z", caps: true });
    const dialBody = new THREE.Mesh(d.geometry(), litMaterial());
    this.dial.add(dialBody);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.395, 48), new THREE.MeshLambertMaterial({ map: dialFace() }));
    face.position.z = 0.121;
    this.dial.add(face);
    this.dial.position.z = 0.27;
    this.body.add(this.dial);
    const dialPick = new THREE.Mesh(new THREE.CircleGeometry(0.44, 32), hidden);
    dialPick.position.z = 0.25;
    this.dial.add(dialPick);

    const h = new Builder();
    const hinge: THREE.BufferGeometry[] = [];
    for (const y of [-1.25, 0, 1.25]) {
      hinge.push(part(lathe([[0, -0.3], [0.13, -0.3], [0.17, -0.27], [0.17, -0.2], [0.155, -0.18], [0.155, 0.18], [0.17, 0.2], [0.17, 0.27], [0.13, 0.3], [0.04, 0.3], [0.04, 0.36], [0, 0.36]], 8, Math.PI / 8), tone(BRASS_DARK), { at: [0, y, 0.02] }));
      hinge.push(part(chamferBox(0.6, 0.32, 0.2, 0.03), tone(STEEL_DARK), { at: [-0.4, y, 0], jitter: 0.03 }));
      for (const dy of [-0.09, 0.09]) hinge.push(part(rod(0.03, 0.03, 6, 0), tone(STEEL_HI), { at: [-0.5, y + dy, 0.105], rot: [Math.PI / 2, 0, 0] }));
    }
    h.add(assemble(hinge));
    this.pivot.add(new THREE.Mesh(h.geometry(), litMaterial()));
  }

  setOpen() {
    this.open = true;
    this.free = true;
    this.angle = OPEN_ANGLE;
    this.pivot.rotation.y = -OPEN_ANGLE;
    for (const bolt of this.bolts) bolt.position.x = 1.38 - BOLT_TRAVEL;
  }

  setDial(shown: number) {
    this.dialTarget = shown;
  }

  showTumblers(entered: readonly number[], live: number, flash?: "wrong" | "right" | "empty") {
    this.windows.forEach((w, i) => {
      if (flash) w.show(entered[i] ?? (i === entered.length ? live : null), flash);
      else if (i < entered.length) w.show(entered[i], "set");
      else if (i === entered.length) w.show(live, "live");
      else w.show(null, "empty");
    });
  }

  rattle() {
    this.rattleT = 0;
  }

  nudge() {
    this.nudgeT = 0;
  }

  unlock() {
    this.seq = 0;
    this.spinFrom = this.wheelSpin;
    this.wheelHeld = null;
    this.fired.clear();
  }

  get busy() {
    return this.seq >= 0 || this.rattleT >= 0;
  }

  private once(key: string, at: number, fn: () => void) {
    if (this.seq >= at && !this.fired.has(key)) {
      this.fired.add(key);
      fn();
    }
  }

  update(dt: number) {
    const k = 260;
    const damp = 2 * Math.sqrt(k) * 0.55;
    this.dialVel += ((this.dialTarget - this.dialShown) * k - this.dialVel * damp) * dt;
    this.dialShown += this.dialVel * dt;
    this.dial.rotation.z = (-this.dialShown * 2 * Math.PI) / POSITIONS;
    if (this.seq < 0 && this.rattleT < 0 && this.nudgeT < 0) {
      if (this.wheelHeld !== null) this.wheelSpin = -this.wheelHeld;
      else this.wheelSpin *= Math.exp(-dt * 9);
      this.wheel.rotation.z = this.wheelSpin;
    }

    if (this.nudgeT >= 0) {
      this.nudgeT += dt;
      const u = Math.min(1, this.nudgeT / 0.45);
      this.wheel.rotation.z = this.wheelSpin - Math.sin(u * Math.PI) * 0.22;
      if (u >= 1) {
        this.nudgeT = -1;
        this.wheel.rotation.z = this.wheelSpin;
      }
    }
    if (this.rattleT >= 0) {
      this.rattleT += dt;
      const u = this.rattleT;
      const fade = Math.max(0, 1 - u / 1.1);
      this.wheel.rotation.z = this.wheelSpin + Math.sin(u * 55) * 0.2 * fade;
      this.body.position.x = -DOOR.hingeX + Math.sin(u * 83) * 0.03 * fade;
      if (u > 1.1) {
        this.rattleT = -1;
        this.wheel.rotation.z = this.wheelSpin;
        this.body.position.x = -DOOR.hingeX;
      }
    }

    if (this.ajarT >= 0) {
      this.ajarT += dt;
      const a = AJAR * ease(this.ajarT / 0.7);
      if (a > this.angle) {
        this.angle = a;
        this.pivot.rotation.y = -a;
      }
      if (this.ajarT >= 0.7) this.ajarT = -1;
    }
    if (this.seq < 0) return;
    this.seq += dt;
    const s = this.seq;
    this.bolts.forEach((bolt, i) => {
      const start = 0.08 + i * 0.18;
      this.once(`bolt${i}`, start, () => this.emit("bolt", i));
      const u = ease((s - start) / 0.16);
      bolt.position.x = 1.38 - BOLT_TRAVEL * (u + Math.sin(Math.min(1, Math.max(0, (s - start - 0.16) / 0.2)) * Math.PI) * 0.06);
    });
    const tHiss = 0.08 + this.bolts.length * 0.18 + 0.2;
    this.once("hiss", tHiss, () => this.emit("hiss"));
    const seal = ease((s - tHiss) / 0.4);
    const tSpin = tHiss + 0.35;
    this.once("ratchet", tSpin, () => this.emit("ratchet"));
    const spinU = Math.max(0, Math.min(1, (s - tSpin) / 1.4));
    this.wheelSpin = this.spinFrom - Math.PI * 2.5 * (spinU * spinU * (3 - 2 * spinU));
    this.wheel.rotation.z = this.wheelSpin;
    this.body.position.z = 0.04 * seal;
    if (s > tSpin + 1.5) {
      this.seq = -1;
      this.free = true;
      this.ajarT = 0;
    }
  }

  swing(delta: number) {
    if (!this.free || this.open) return 0;
    const next = Math.max(0, Math.min(OPEN_ANGLE, this.angle + delta * HEAVY));
    const taken = next - this.angle;
    this.angle = next;
    this.pivot.rotation.y = -next;
    if (next > 0.03 && !this.fired.has("swing")) {
      this.fired.add("swing");
      this.emit("swing");
    }
    if (next >= OPEN_ANGLE) {
      this.open = true;
      this.emit("settle");
      this.emit("open");
    }
    return taken;
  }
}
