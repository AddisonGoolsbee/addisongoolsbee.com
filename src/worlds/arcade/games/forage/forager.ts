import {
  BoxGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  MeshLambertMaterial,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  TorusGeometry,
  DoubleSide,
  FrontSide,
  type BufferGeometry,
  type Side,
  type Material,
} from "three";
import { CAP_HEX, type Traits } from "./traits";

export class Forager {
  readonly group = new Group();
  readonly light = new PointLight("#ffb05a", 0, 12, 1.6);
  private body = new Group();
  private legs: Mesh[] = [];
  private lantern = new Group();
  private glass: MeshBasicMaterial;
  private basket = new Group();
  private caps: Mesh[] = [];
  private geometries: BufferGeometry[] = [];
  private materials: Material[] = [];
  private capGeometry: BufferGeometry;
  private walk = 0;
  private crouch = 0;
  private shadowTexture: CanvasTexture;

  constructor() {
    const mat = (color: string, side: Side = FrontSide) => {
      const m = new MeshLambertMaterial({ color, flatShading: true, side });
      this.materials.push(m);
      return m;
    };
    const geo = <T extends BufferGeometry>(g: T) => {
      this.geometries.push(g);
      return g;
    };
    const add = (parent: Object3D, g: BufferGeometry, m: Material, x: number, y: number, z: number) => {
      const mesh = new Mesh(g, m);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };

    const leg = geo(new CylinderGeometry(0.075, 0.065, 0.5, 6));
    leg.translate(0, -0.25, 0);
    for (const side of [-1, 1]) {
      const l = add(this.group, leg, mat("#2b2f45"), side * 0.11, 0.52, 0);
      add(l, geo(new BoxGeometry(0.14, 0.09, 0.22)), mat("#3b2a1e"), 0, -0.5, 0.04);
      this.legs.push(l);
    }

    this.group.add(this.body);
    const coat = add(this.body, geo(new CylinderGeometry(0.17, 0.3, 0.62, 7)), mat("#1c8a7d"), 0, 0.8, 0);
    coat.scale.z = 0.8;
    add(this.body, geo(new TorusGeometry(0.15, 0.055, 5, 9)), mat("#ffcf3f"), 0, 1.1, 0).rotation.x = Math.PI / 2;
    add(this.body, geo(new SphereGeometry(0.16, 8, 6)), mat("#f0c9a6"), 0, 1.27, 0);
    add(this.body, geo(new CylinderGeometry(0.4, 0.42, 0.04, 10)), mat("#7a5230"), 0, 1.36, 0);
    add(this.body, geo(new CylinderGeometry(0.13, 0.17, 0.2, 8)), mat("#7a5230"), 0, 1.46, 0);
    add(this.body, geo(new CylinderGeometry(0.175, 0.175, 0.04, 8)), mat("#ffcf3f"), 0, 1.39, 0);
    for (const side of [-1, 1]) add(this.body, geo(new SphereGeometry(0.025, 5, 4)), mat("#1a2138"), side * 0.06, 1.29, 0.145);

    this.basket.position.set(-0.32, 0.72, 0.05);
    const wicker = mat("#b98a4a", DoubleSide);
    add(this.basket, geo(new CylinderGeometry(0.2, 0.14, 0.18, 9, 1, true)), wicker, 0, 0, 0);
    add(this.basket, geo(new CylinderGeometry(0.14, 0.14, 0.02, 9)), wicker, 0, -0.08, 0);
    const handle = add(this.basket, geo(new TorusGeometry(0.17, 0.015, 4, 12, Math.PI)), mat("#8a6234"), 0, 0.05, 0);
    handle.rotation.y = Math.PI / 2;
    this.body.add(this.basket);
    this.capGeometry = geo(new SphereGeometry(0.075, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2));

    this.glass = new MeshBasicMaterial({ color: "#ffd27a" });
    this.materials.push(this.glass);
    this.lantern.position.set(0.33, 0.68, 0.1);
    add(this.lantern, geo(new BoxGeometry(0.11, 0.15, 0.11)), this.glass, 0, 0, 0);
    add(this.lantern, geo(new ConeGeometry(0.1, 0.07, 4)), mat("#2a2a30"), 0, 0.11, 0).rotation.y = Math.PI / 4;
    add(this.lantern, geo(new BoxGeometry(0.13, 0.025, 0.13)), mat("#2a2a30"), 0, -0.085, 0);
    add(this.lantern, geo(new TorusGeometry(0.045, 0.01, 4, 8)), mat("#2a2a30"), 0, 0.17, 0);
    this.lantern.add(this.light);
    this.light.position.set(0, 0.05, 0.05);
    this.lantern.visible = false;
    this.body.add(this.lantern);

    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, "rgba(0,0,0,0.55)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    this.shadowTexture = new CanvasTexture(canvas);
    const shadowMat = new MeshBasicMaterial({ map: this.shadowTexture, transparent: true, depthWrite: false });
    this.materials.push(shadowMat);
    const shadow = add(this.group, geo(new PlaneGeometry(1, 1)), shadowMat, 0, 0.03, 0);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(0.9, 0.9, 1);
  }

  setLantern(on: boolean, glow: number) {
    this.lantern.visible = on;
    this.light.intensity = on ? glow : 0;
    this.glass.color.set("#ffd27a").multiplyScalar(0.6 + 0.4 * Math.min(1, glow / 6));
  }

  addToBasket(traits: Traits) {
    const i = this.caps.length;
    const m = new MeshLambertMaterial({ color: new Color(CAP_HEX[traits.color]), flatShading: true });
    this.materials.push(m);
    const cap = new Mesh(this.capGeometry, m);
    const a = i * 2.4;
    const r = Math.min(0.1, 0.03 * Math.sqrt(i + 1));
    cap.position.set(Math.cos(a) * r, 0.05 + Math.min(0.08, i * 0.008), Math.sin(a) * r);
    cap.rotation.set(Math.sin(a) * 0.4, a, Math.cos(a) * 0.4);
    this.basket.add(cap);
    this.caps.push(cap);
  }

  update(dt: number, speed: number, crouching: boolean, reduced: boolean, flicker: number) {
    this.walk += dt * speed * 3.1;
    const stride = Math.min(1, speed / 3);
    const swing = Math.sin(this.walk) * 0.6 * stride;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
    this.crouch += ((crouching ? 1 : 0) - this.crouch) * (1 - Math.exp(-dt * 8));
    const bob = reduced ? 0 : Math.abs(Math.cos(this.walk)) * 0.05 * stride;
    this.body.position.y = bob - this.crouch * 0.28;
    this.body.rotation.x = this.crouch * 0.35 + stride * 0.08;
    this.basket.rotation.z = reduced ? 0 : Math.sin(this.walk) * 0.12 * stride;
    this.lantern.rotation.z = reduced ? 0 : Math.sin(this.walk + 1) * 0.2 * stride;
    this.light.intensity *= flicker;
  }

  dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.shadowTexture.dispose();
    this.light.dispose();
  }
}
