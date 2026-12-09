import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  type Camera,
} from "three";
import type { Forest } from "./forest";
import { mulberry, range } from "./rng";

function glowTexture(inner: string, outer: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner);
  g.addColorStop(0.25, outer);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

function shaftTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const v = ctx.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, "rgba(255,236,190,0)");
  v.addColorStop(0.25, "rgba(255,236,190,0.55)");
  v.addColorStop(0.85, "rgba(255,226,170,0.8)");
  v.addColorStop(1, "rgba(255,226,170,0)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, 64, 256);
  ctx.globalCompositeOperation = "destination-in";
  const h = ctx.createLinearGradient(0, 0, 64, 0);
  h.addColorStop(0, "rgba(0,0,0,0)");
  h.addColorStop(0.5, "rgba(0,0,0,1)");
  h.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = h;
  ctx.fillRect(0, 0, 64, 256);
  return new CanvasTexture(canvas);
}

const SHAFTS = 26;
const MOTES = 140;
const FIREFLIES = 90;
const BOX_X = 15;
const BOX_Z = 11;

export class Atmosphere {
  readonly group = new Group();
  private shafts: Mesh[] = [];
  private shaftMaterial: MeshBasicMaterial;
  private motes: Points;
  private fireflies: Points;
  private moteSeeds: Float32Array;
  private flySeeds: Float32Array;
  private textures: CanvasTexture[];
  private flyColor = new Color("#d9ff7a");

  constructor(forest: Forest, private reduced: boolean) {
    const rng = mulberry(forest.seed + 303);
    const shaft = shaftTexture();
    const mote = glowTexture("rgba(255,244,214,1)", "rgba(255,226,160,0.5)");
    const fly = glowTexture("rgba(250,255,210,1)", "rgba(200,255,110,0.45)");
    this.textures = [shaft, mote, fly];

    this.shaftMaterial = new MeshBasicMaterial({ map: shaft, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.3 });
    const plane = new PlaneGeometry(1, 1);
    plane.translate(0, 0.5, 0);
    for (let i = 0; i < SHAFTS; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * 30;
      const mesh = new Mesh(plane, this.shaftMaterial);
      mesh.position.set(Math.cos(a) * d, -0.2, Math.sin(a) * d);
      mesh.scale.set(range(rng, 1.6, 3.6), range(rng, 16, 22), 1);
      mesh.rotation.order = "YXZ";
      mesh.userData.phase = rng() * 10;
      this.shafts.push(mesh);
      this.group.add(mesh);
    }

    const box = (count: number, lo: number, hi: number) => {
      const positions = new Float32Array(count * 3);
      const seeds = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        seeds.set([rng() * BOX_X * 2, range(rng, lo, hi), rng() * BOX_Z * 2, rng() * 100], i * 4);
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
      geometry.setAttribute("color", new Float32BufferAttribute(new Float32Array(count * 3), 3));
      return { geometry, seeds };
    };

    const m = box(MOTES, 0.3, 4);
    this.moteSeeds = m.seeds;
    this.motes = new Points(m.geometry, new PointsMaterial({ map: mote, size: 0.09, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexColors: true }));
    const f = box(FIREFLIES, 0.25, 2.4);
    this.flySeeds = f.seeds;
    this.fireflies = new Points(f.geometry, new PointsMaterial({ map: fly, size: 0.7, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexColors: true }));
    for (const p of [this.motes, this.fireflies]) p.frustumCulled = false;
    this.group.add(this.motes, this.fireflies);
  }

  update(time: number, sun: number, cx: number, cz: number, camera: Camera) {
    const still = this.reduced ? 0 : 1;
    this.shaftMaterial.opacity = 0.26 * sun;
    for (const shaft of this.shafts) {
      shaft.visible = sun > 0.02;
      shaft.rotation.y = Math.atan2(camera.position.x - shaft.position.x, camera.position.z - shaft.position.z);
      shaft.rotation.z = 0.32;
      shaft.rotation.x = 0;
    }

    const wrap = (v: number, size: number, centre: number) => centre - size + ((((v - (centre - size)) % (size * 2)) + size * 2) % (size * 2));

    const mp = this.motes.geometry.getAttribute("position") as Float32BufferAttribute;
    const mc = this.motes.geometry.getAttribute("color") as Float32BufferAttribute;
    for (let i = 0; i < MOTES; i++) {
      const [sx, sy, sz, ph] = this.moteSeeds.subarray(i * 4, i * 4 + 4);
      const x = wrap(sx + Math.sin(time * 0.13 + ph) * 1.2 * still + time * 0.05 * still, BOX_X, cx);
      const z = wrap(sz + Math.cos(time * 0.11 + ph) * 1.2 * still, BOX_Z, cz);
      mp.setXYZ(i, x, sy + Math.sin(time * 0.3 + ph) * 0.3 * still, z);
      const k = sun * (0.45 + 0.4 * Math.sin(time * 0.8 + ph));
      mc.setXYZ(i, k, k * 0.92, k * 0.75);
    }
    mp.needsUpdate = true;
    mc.needsUpdate = true;

    const night = Math.max(0, 1 - sun * 1.6);
    this.fireflies.visible = night > 0.01;
    const fp = this.fireflies.geometry.getAttribute("position") as Float32BufferAttribute;
    const fc = this.fireflies.geometry.getAttribute("color") as Float32BufferAttribute;
    for (let i = 0; i < FIREFLIES; i++) {
      const [sx, sy, sz, ph] = this.flySeeds.subarray(i * 4, i * 4 + 4);
      const drift = still * 1.6;
      const x = wrap(sx + Math.sin(time * 0.37 + ph) * drift + Math.sin(time * 0.11 + ph * 2) * drift, BOX_X, cx);
      const z = wrap(sz + Math.cos(time * 0.29 + ph) * drift, BOX_Z, cz);
      fp.setXYZ(i, x, sy + Math.sin(time * 0.7 + ph) * 0.35 * still, z);
      const blink = Math.pow(Math.max(0, Math.sin(time * (0.9 + (ph % 1.3)) + ph)), 3);
      const k = night * (this.reduced ? 0.6 : blink);
      fc.setXYZ(i, this.flyColor.r * k, this.flyColor.g * k, this.flyColor.b * k);
    }
    fp.needsUpdate = true;
    fc.needsUpdate = true;
  }

  dispose() {
    this.shafts[0]?.geometry.dispose();
    this.shaftMaterial.dispose();
    for (const p of [this.motes, this.fireflies]) {
      p.geometry.dispose();
      (p.material as PointsMaterial).dispose();
    }
    this.textures.forEach((t) => t.dispose());
  }
}
