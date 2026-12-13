import { Matrix4, Quaternion, Sphere, Vector3 } from "three";
import { link, parts } from "./math";

export interface PortalSpec {
  id: string;
  at: Matrix4;
  to: Matrix4;
  size: [number, number];
  from: string;
  into: string;
  travel?: boolean;
  open?: () => boolean;
  fill?: string;
}

const centre = new Vector3();

export class Portal {
  readonly id: string;
  readonly at = new Matrix4();
  readonly to = new Matrix4();
  readonly inverse = new Matrix4();
  readonly link = new Matrix4();
  readonly back = new Matrix4();
  readonly toInverse = new Matrix4();
  readonly rotation = new Quaternion();
  readonly sphere = new Sphere();
  readonly width: number;
  readonly height: number;
  scale = 1;
  from: string;
  into: string;
  travel: boolean;
  fill: string;
  pair: Portal | null = null;
  open: () => boolean;
  shown = true;

  constructor(spec: PortalSpec) {
    this.id = spec.id;
    this.width = spec.size[0];
    this.height = spec.size[1];
    this.from = spec.from;
    this.into = spec.into;
    this.travel = spec.travel ?? true;
    this.fill = spec.fill ?? "#05070f";
    this.open = spec.open ?? (() => true);
    this.place(spec.at, spec.to);
  }

  place(at: Matrix4, to = this.to) {
    this.at.copy(at);
    this.to.copy(to);
    this.update();
  }

  update() {
    this.inverse.copy(this.at).invert();
    this.toInverse.copy(this.to).invert();
    link(this.at, this.to, this.link);
    this.back.copy(this.link).invert();
    this.scale = parts(this.link, this.rotation);
    const k = parts(this.at, new Quaternion());
    this.sphere.center.copy(centre.set(0, this.height / 2, 0).applyMatrix4(this.at));
    this.sphere.radius = Math.hypot(this.width, this.height) * 0.5 * k;
  }
}
