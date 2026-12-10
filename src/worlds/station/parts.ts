import * as THREE from "three";
import { Builder, canvasTexture, color } from "./geo";

export const meshOf = (b: Builder) => new THREE.Mesh(b.flatGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));

export const glowMaterial = (hex: string, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color: hex, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });

export function labelPlate(text: string, w: number, h: number, opts: { bg?: string; fg?: string; size?: number } = {}) {
  const px = 512;
  const tex = canvasTexture(Math.round(w * px), Math.round(h * px), (g) => {
    g.fillStyle = opts.bg ?? "#1a2138";
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    g.fillStyle = opts.fg ?? "#f3f2ee";
    g.font = `600 ${Math.round((opts.size ?? 0.5) * h * px)}px Fredoka, Nunito, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, g.canvas.width / 2, g.canvas.height / 2 + px / 64);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
}

export function wheelMesh(radius: number, spokes: number, rim: string, hubHex: string) {
  const b = new Builder();
  const sides = 14;
  const t = radius * 0.13;
  const rimCol = color(rim);
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    b.tube([0, Math.cos(a0) * radius, Math.sin(a0) * radius], [0, Math.cos(a1) * radius, Math.sin(a1) * radius], t, 5, rimCol);
  }
  for (let s = 0; s < spokes; s++) {
    const a = (s / spokes) * Math.PI * 2;
    b.tube([0, 0, 0], [0, Math.cos(a) * radius, Math.sin(a) * radius], t * 0.6, 5, rimCol.clone().multiplyScalar(0.8));
  }
  b.tube([-0.08, 0, 0], [0.1, 0, 0], radius * 0.22, 8, color(hubHex));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    b.box([-0.04, Math.cos(a) * radius - t * 1.3, Math.sin(a) * radius - t * 1.3], [t * 1.6, Math.cos(a) * radius + t * 1.3, Math.sin(a) * radius + t * 1.3], color("#ffcf3f"));
  }
  return meshOf(b);
}

export function emberTexture() {
  return canvasTexture(32, 32, (g) => {
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, "rgba(255,255,255,0.95)");
    grad.addColorStop(0.5, "rgba(255,255,255,0.35)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
  });
}

export class Puffs {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private next = 0;

  constructor(
    readonly count: number,
    tint: string,
    size: number,
    texture: THREE.Texture,
    private readonly drag = 1.4,
  ) {
    this.pos = new Float32Array(count * 3).fill(-999);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.points = new THREE.Points(
      g,
      new THREE.PointsMaterial({ color: tint, size, map: texture, transparent: true, opacity: 0.7, depthWrite: false, sizeAttenuation: true }),
    );
    this.points.frustumCulled = false;
  }

  emit(at: THREE.Vector3, vel: THREE.Vector3, spread: number, life: number) {
    const i = this.next;
    this.next = (this.next + 1) % this.count;
    this.pos.set([at.x, at.y, at.z], i * 3);
    this.vel.set([vel.x + (Math.random() - 0.5) * spread, vel.y + (Math.random() - 0.5) * spread, vel.z + (Math.random() - 0.5) * spread], i * 3);
    this.life[i] = life * (0.7 + Math.random() * 0.6);
  }

  step(dt: number, gravity = 0) {
    const k = Math.exp(-this.drag * dt);
    let any = false;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[i * 3 + 1] = -999;
        continue;
      }
      this.vel[i * 3] *= k;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - gravity * dt;
      this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    }
    if (any) this.points.geometry.getAttribute("position").needsUpdate = true;
  }
}
