import {
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RingGeometry,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferAttribute,
} from "three";
import type { Spawn } from "./forest";
import { buildBase, buildMushroom, PART, type MushroomModel } from "./mushroom";
import { Spring } from "./spring";
import { BRUISE_HEX, type Traits } from "./traits";

export interface Press {
  id: number;
  x: number;
  y: number;
  z: number;
  normal: Vector3;
  age: number;
  before: string;
  after: string;
}

export interface PressResult {
  id: number;
  before: string;
  after: string;
  bruise: Traits["bruise"];
}

let pressId = 0;

const TOP = 0.32;
const UNDER = -1.38;
const SETTLE = 2.2;
const FACING = new Vector3(0, 0, 1);

export class Inspector {
  readonly canvas: HTMLCanvasElement;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(28, 1, 0.05, 50);
  private pivot = new Group();
  private material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
  private mesh: Mesh | null = null;
  private base: Mesh | null = null;
  private baseScale: Spring;
  private model: MushroomModel | null = null;
  private traits: Traits | null = null;
  private presses: Press[] = [];
  private marker = new Group();
  private markerMaterials = [
    new MeshBasicMaterial({ color: "#1a2138", transparent: true, depthTest: false, depthWrite: false, side: DoubleSide }),
    new MeshBasicMaterial({ color: "#fffdf6", transparent: true, depthTest: false, depthWrite: false, side: DoubleSide }),
  ];
  private markerSpring: Spring;
  private markerSize = 1;
  private markerNormal = new Vector3();
  private shadow: Mesh;
  private shadowTexture: CanvasTexture;
  private raycaster = new Raycaster();
  readonly yaw: Spring;
  readonly pitch: Spring;
  private scale: Spring;
  private lift = 0;
  private zoom: Spring;
  private distance = 1;
  private outro: { t: number; pick: boolean; done: () => void } | null = null;
  private idle = 0;
  private dpr = 1;

  constructor(private reduced: boolean) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.canvas = this.renderer.domElement;
    this.scene.add(this.pivot);
    this.scene.add(new HemisphereLight("#fff6e6", "#5c4a3a", 1.25));
    const key = new DirectionalLight("#ffe6c2", 2.5);
    key.position.set(-2.5, 3.5, 3);
    const rim = new DirectionalLight("#a9c8ff", 1.4);
    rim.position.set(2.5, 1.2, -3);
    const fill = new DirectionalLight("#ffd9a8", 0.5);
    fill.position.set(2, -1.5, 2);
    this.scene.add(key, rim, fill);
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, "rgba(40,30,20,0.42)");
    g.addColorStop(1, "rgba(40,30,20,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    this.shadowTexture = new CanvasTexture(c);
    this.shadowTexture.colorSpace = SRGBColorSpace;
    this.shadow = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: this.shadowTexture, transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.shadow);
    this.yaw = Spring.make(0, reduced, 90, 12);
    this.pitch = Spring.make(TOP, reduced, 90, 11);
    this.scale = Spring.make(1, reduced, 200, 13);
    this.baseScale = Spring.make(1, reduced, 160, 10);
    this.zoom = Spring.make(1, reduced, 70, 11);
    this.markerSpring = Spring.make(0, reduced, 140, 9);
    this.marker.add(new Mesh(new RingGeometry(0.86, 1.12, 40), this.markerMaterials[0]), new Mesh(new RingGeometry(0.92, 1.04, 40), this.markerMaterials[1]));
    for (const ring of this.marker.children) ring.renderOrder = 2;
    this.marker.visible = false;
  }

  setSize(width: number, height: number, dpr: number) {
    this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(Math.max(1, width), Math.max(1, height), false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  private load(traits: Traits, variant: number, size: number) {
    this.clear();
    this.traits = traits;
    this.model = buildMushroom(traits, variant, size, "inspect", false);
    const mesh = new Mesh(this.model.geometry, this.material);
    const centre = this.model.height * 0.48;
    mesh.position.y = -centre;
    this.base = new Mesh(buildBase(traits, variant, size), this.material);
    this.base.position.y = -centre;
    this.pivot.add(mesh, this.base);
    mesh.add(this.marker);
    this.marker.visible = false;
    this.mesh = mesh;
    const reach = Math.max(this.model.height * 0.62, this.model.radius * 1.75);
    this.distance = reach / Math.sin((this.camera.fov * Math.PI) / 360);
    this.place(1);
    this.shadow.position.y = -centre - 0.02;
    this.shadow.scale.setScalar(this.model.radius * 5);
  }

  private place(zoom: number) {
    const d = this.distance * zoom;
    this.camera.position.set(0, d * 0.2, d);
    this.camera.lookAt(0, 0, 0);
  }

  show(spawn: Spawn, presses: Press[]) {
    this.load(spawn.traits, spawn.variant, 1);
    this.presses = presses;
    this.yaw.x = this.yaw.target = -0.5;
    this.yaw.v = this.reduced ? 0 : 2.5;
    this.pitch.x = this.pitch.target = TOP;
    this.pitch.v = 0;
    this.baseScale.x = this.baseScale.target = 1;
    this.zoom.x = this.zoom.target = 1;
    this.baseScale.v = 0;
    this.scale.x = this.reduced ? 1 : 0.6;
    this.scale.target = 1;
    this.scale.v = 0;
    this.lift = 0;
    this.outro = null;
    this.idle = 0;
    this.recolor();
    const last = presses[presses.length - 1];
    if (last) this.mark(last, false);
  }

  get underside() {
    return this.pitch.target < -0.8;
  }

  turnOver() {
    this.pitch.target = this.underside ? TOP : UNDER;
    this.yaw.v += this.reduced ? 0 : 1.2;
    this.idle = 0;
  }

  drag(dx: number, dy: number) {
    this.yaw.target += dx * 0.011;
    this.pitch.target = Math.max(-1.9, Math.min(0.7, this.pitch.target + dy * 0.011));
    this.idle = 0;
  }

  pressAt(ndc: Vector2) {
    if (!this.mesh || !this.model) return false;
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.mesh, false)[0];
    if (!hit || hit.faceIndex === undefined) return false;
    const part = this.model.parts[hit.faceIndex * 3];
    if (part === PART.base) return false;
    const normal = hit.face!.normal.clone();
    const towardCamera = this.raycaster.ray.direction.clone().transformDirection(this.mesh.matrixWorld.clone().invert()).negate();
    if (normal.dot(towardCamera) < 0) normal.negate();
    this.addPress(this.mesh.worldToLocal(hit.point.clone()), normal);
    return true;
  }

  pressCentre() {
    if (!this.mesh || !this.model) return false;
    this.pivot.updateMatrixWorld();
    const point = this.mesh.localToWorld(this.underside ? this.undersidePoint() : new Vector3(0, this.model.height * 0.4, 0)).project(this.camera);
    return this.pressAt(new Vector2(point.x, point.y));
  }

  private undersidePoint() {
    const local = new Raycaster(new Vector3(this.model!.radius * 0.55, -this.model!.height, 0), new Vector3(0, 1, 0));
    local.ray.applyMatrix4(this.mesh!.matrixWorld);
    return this.mesh!.worldToLocal(local.intersectObject(this.mesh!, false)[0].point);
  }

  private addPress(p: Vector3, normal: Vector3) {
    const before = this.surfaceColor(p);
    const after = this.traits!.bruise === "none" ? before.clone() : before.clone().lerp(new Color(BRUISE_HEX[this.traits!.bruise]), 0.95);
    const press = { id: ++pressId, x: p.x, y: p.y, z: p.z, normal, age: 0, before: before.getStyle(), after: after.getStyle() };
    this.presses.push(press);
    this.mark(press, true);
    this.scale.v -= this.reduced ? 0 : 1.6;
    this.idle = 0;
  }

  private surfaceColor(p: Vector3) {
    const model = this.model!;
    const pos = model.geometry.getAttribute("position") as BufferAttribute;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const part = model.parts[i];
      if (part === PART.base || part === PART.spot) continue;
      const d = (pos.getX(i) - p.x) ** 2 + (pos.getY(i) - p.y) ** 2 + (pos.getZ(i) - p.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return new Color(model.base[best * 3], model.base[best * 3 + 1], model.base[best * 3 + 2]);
  }

  private mark(press: Press, fresh: boolean) {
    const r = this.model!.radius;
    this.markerNormal.copy(press.normal);
    this.marker.quaternion.setFromUnitVectors(FACING, press.normal);
    this.marker.position.set(press.x, press.y, press.z).addScaledVector(press.normal, r * 0.05);
    this.markerSize = r * 0.32;
    this.marker.visible = true;
    this.markerSpring.x = fresh && !this.reduced ? 0 : 1;
    this.markerSpring.v = 0;
    this.markerSpring.target = 1;
  }

  private updateMarker(dt: number) {
    this.marker.scale.setScalar(Math.max(0.001, this.markerSpring.step(dt)) * this.markerSize);
    this.pivot.updateMatrixWorld();
    const at = this.marker.getWorldPosition(new Vector3());
    const normal = this.markerNormal.clone().transformDirection(this.mesh!.matrixWorld);
    const toCamera = this.camera.position.clone().sub(at);
    const reach = toCamera.length();
    const facing = normal.dot(toCamera.normalize());
    this.raycaster.set(this.camera.position, toCamera.negate());
    const blocker = this.raycaster.intersectObject(this.mesh!, false)[0];
    const hidden = blocker && blocker.distance < reach - this.model!.radius * 0.12;
    const opacity = hidden ? 0 : Math.min(1, Math.max(0, (facing - 0.05) * 5));
    for (const m of this.markerMaterials) m.opacity = opacity;
  }

  get result(): PressResult | null {
    const last = this.presses[this.presses.length - 1];
    return last && this.traits ? { id: last.id, before: last.before, after: last.after, bruise: this.traits.bruise } : null;
  }

  leave(pick: boolean, done: () => void) {
    this.outro = { t: 0, pick, done };
    if (pick) {
      this.scale.target = 0;
      this.scale.v = this.reduced ? 0 : 3;
    } else {
      this.scale.target = 0;
    }
  }

  private recolor() {
    if (!this.model || !this.traits) return;
    const color = this.model.geometry.getAttribute("color") as BufferAttribute;
    const pos = this.model.geometry.getAttribute("position") as BufferAttribute;
    const arr = color.array as Float32Array;
    arr.set(this.model.base);
    const bruise = this.traits.bruise;
    const tint = new Color(BRUISE_HEX[bruise]);
    const R = this.model.radius;
    for (const press of this.presses) {
      const grow = Math.min(1, press.age / 0.9);
      const ease = 1 - Math.pow(1 - grow, 3);
      const radius = bruise === "none" ? R * 0.16 : R * (0.12 + 0.3 * ease);
      const strength = bruise === "none" ? 0.4 * Math.max(0, 1 - press.age / 1.2) : 0.95 * ease;
      if (strength <= 0) continue;
      for (let i = 0; i < pos.count; i++) {
        const part = this.model.parts[i];
        if (part === PART.base || part === PART.spot) continue;
        const d = Math.hypot(pos.getX(i) - press.x, pos.getY(i) - press.y, pos.getZ(i) - press.z);
        if (d > radius) continue;
        const w = strength * (1 - (d / radius) ** 4);
        const j = i * 3;
        arr[j] += (tint.r - arr[j]) * w;
        arr[j + 1] += (tint.g - arr[j + 1]) * w;
        arr[j + 2] += (tint.b - arr[j + 2]) * w;
      }
    }
    color.needsUpdate = true;
  }

  update(dt: number, time: number) {
    if (!this.mesh || !this.model) return;
    this.idle += dt;
    let animating = false;
    for (const p of this.presses) {
      if (p.age < SETTLE) animating = true;
      p.age += dt;
    }
    if (animating) this.recolor();
    const sway = this.reduced || this.idle < 1.5 ? 0 : Math.sin(time * 0.7) * 0.18 * Math.min(1, this.idle - 1.5);
    this.pivot.rotation.set(this.pitch.step(dt), this.yaw.step(dt) + sway, 0, "XYZ");
    const s = Math.max(0.001, this.scale.step(dt));
    if (this.outro) {
      this.outro.t += dt;
      if (this.outro.pick) this.lift += dt * 2.2;
      if (this.outro.t > (this.outro.pick ? 0.5 : 0.28)) {
        const done = this.outro.done;
        this.outro = null;
        done();
        return;
      }
    }
    this.pivot.scale.setScalar(s);
    if (this.marker.visible) this.updateMarker(dt);
    this.baseScale.target = this.pitch.x < -0.55 ? 0 : 1;
    const b = Math.max(0.001, this.baseScale.step(dt));
    this.base?.scale.setScalar(b);
    this.zoom.target = this.pitch.x < -0.55 ? 0.78 : 1;
    this.place(this.zoom.step(dt));
    if (this.base) this.base.visible = b > 0.01;
    this.pivot.position.y = this.lift * this.model.radius * 2;
    (this.shadow.material as MeshBasicMaterial).opacity = Math.min(1, s, b + 0.35);
    this.renderer.render(this.scene, this.camera);
  }

  thumbnail(traits: Traits, variant: number, px: number) {
    this.load(traits, variant, 1);
    this.place(1);
    this.pivot.rotation.set(0.38, -0.55, 0);
    this.pivot.scale.setScalar(1);
    this.pivot.position.y = 0;
    (this.shadow.material as MeshBasicMaterial).opacity = 1;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(px, px, false);
    this.camera.aspect = 1;
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    const url = this.canvas.toDataURL("image/png");
    this.clear();
    this.renderer.setPixelRatio(this.dpr);
    return url;
  }

  clear() {
    this.mesh?.remove(this.marker);
    if (this.mesh) this.pivot.remove(this.mesh);
    if (this.base) {
      this.pivot.remove(this.base);
      this.base.geometry.dispose();
    }
    this.model?.geometry.dispose();
    this.mesh = null;
    this.base = null;
    this.model = null;
    this.traits = null;
  }

  dispose() {
    this.clear();
    for (const child of this.marker.children) (child as Mesh).geometry.dispose();
    for (const m of this.markerMaterials) m.dispose();
    this.material.dispose();
    this.shadow.geometry.dispose();
    (this.shadow.material as MeshBasicMaterial).dispose();
    this.shadowTexture.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
