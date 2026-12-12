import { BoxGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PointLight, SphereGeometry, TorusGeometry, type Object3D } from "three";
import { toon } from "../../../../engine/style";
import { CAP_HEX, type Traits } from "./traits";

export class Basket {
  readonly group = new Group();
  private caps: Mesh[] = [];
  private cap = new SphereGeometry(0.075, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2);

  constructor() {
    const wicker = toon("#b98a4a");
    wicker.side = DoubleSide;
    const wall = new Mesh(new CylinderGeometry(0.2, 0.14, 0.18, 9, 1, true), wicker);
    const floor = new Mesh(new CylinderGeometry(0.14, 0.14, 0.02, 9), wicker);
    floor.position.y = -0.08;
    const handle = new Mesh(new TorusGeometry(0.17, 0.015, 4, 12, Math.PI), toon("#8a6234"));
    handle.position.y = 0.05;
    handle.rotation.y = Math.PI / 2;
    this.group.add(wall, floor, handle);
    this.group.scale.setScalar(0.6);
  }

  add(traits: Traits) {
    const i = this.caps.length;
    const cap = new Mesh(this.cap, toon(new Color(CAP_HEX[traits.color])));
    const a = i * 2.4;
    const r = Math.min(0.1, 0.03 * Math.sqrt(i + 1));
    cap.position.set(Math.cos(a) * r, 0.05 + Math.min(0.08, i * 0.008), Math.sin(a) * r);
    cap.rotation.set(Math.sin(a) * 0.4, a, Math.cos(a) * 0.4);
    this.group.add(cap);
    this.caps.push(cap);
  }

  get count() {
    return this.caps.length;
  }
}

export class Lantern {
  readonly group = new Group();
  readonly light = new PointLight("#ffb05a", 0, 12, 1.6);
  private glass = new MeshBasicMaterial({ color: "#ffd27a" });

  constructor(parent: Object3D) {
    const metal = toon("#2a2a30");
    const add = (mesh: Mesh, y: number) => {
      mesh.position.y = y;
      this.group.add(mesh);
      return mesh;
    };
    add(new Mesh(new BoxGeometry(0.11, 0.15, 0.11), this.glass), 0);
    add(new Mesh(new ConeGeometry(0.1, 0.07, 4), metal), 0.11).rotation.y = Math.PI / 4;
    add(new Mesh(new BoxGeometry(0.13, 0.025, 0.13), metal), -0.085);
    add(new Mesh(new TorusGeometry(0.045, 0.01, 4, 8), metal), 0.17);
    this.group.add(this.light);
    this.light.position.set(0, 0.05, 0.05);
    this.group.position.set(-0.3, -0.34, -0.62);
    this.group.visible = false;
    parent.add(this.group);
  }

  set(on: boolean, glow: number, reach: number, sway: number) {
    this.group.visible = on;
    this.light.intensity = on ? glow : 0;
    this.light.distance = reach;
    this.glass.color.set("#ffd27a").multiplyScalar(0.6 + 0.4 * Math.min(1, glow / 6));
    this.group.rotation.z = sway;
  }
}
