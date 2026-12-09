import { Group, LatheGeometry, Mesh, MeshLambertMaterial, Vector2 } from "three";
import type { Forest } from "./forest";
import { Spring } from "./spring";

const SHELL: [number, number][] = [
  [0, 0], [0.27, 0], [0.3, 0.04], [0.3, 0.1], [0.285, 0.13], [0.3, 0.16], [0.3, 0.3], [0.285, 0.33], [0.3, 0.36], [0.3, 0.47],
  [0.26, 0.56], [0.15, 0.63], [0.075, 0.67], [0.075, 0.75],
];
const WATER: [number, number][] = [[0, 0.02], [0.27, 0.02], [0.28, 0.06], [0.28, 0.36], [0, 0.36]];
const CAP: [number, number][] = [[0, 0.74], [0.085, 0.74], [0.088, 0.81], [0, 0.81]];

const lathe = (points: [number, number][], segments: number) => new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), segments);

export class Jug {
  readonly group = new Group();
  private rock: Spring;
  private meshes: Mesh[];

  constructor(forest: Forest, height: number, reduced: boolean) {
    const shell = new Mesh(lathe(SHELL, 14), new MeshLambertMaterial({ color: "#bfe8ff", transparent: true, opacity: 0.42, flatShading: true, depthWrite: false }));
    const water = new Mesh(lathe(WATER, 14), new MeshLambertMaterial({ color: "#3fa2f5", transparent: true, opacity: 0.6, flatShading: true }));
    const cap = new Mesh(lathe(CAP, 10), new MeshLambertMaterial({ color: "#2f6fd6", flatShading: true }));
    water.renderOrder = 0;
    shell.renderOrder = 1;
    this.meshes = [water, shell, cap];
    this.group.add(...this.meshes);
    this.group.scale.setScalar(1.15);
    this.group.position.set(forest.jug.x, height, forest.jug.z);
    this.group.rotation.y = forest.jug.yaw;
    this.rock = Spring.make(0, reduced, 60, 3);
  }

  bump(strength: number) {
    this.rock.v += strength;
  }

  update(dt: number) {
    this.group.rotation.z = this.rock.step(dt) * 0.25;
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      (mesh.material as MeshLambertMaterial).dispose();
    }
  }
}
