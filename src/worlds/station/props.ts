import * as THREE from "three";
import { box, capsule, sphere, type Body, type BodyOptions, type World } from "../../engine/physics3d";
import { CELL_CRATE, CRATES, cellMesh, crateMesh } from "./bayView";
import { Builder, canvasTexture, color } from "./geo";
import type { V3 } from "./layout";
import { labelPlate, meshOf } from "./parts";

export interface Prop {
  body: Body;
  object: THREE.Object3D;
  label: string;
  kind: "weight" | "crate" | "cell" | "light" | "thing";
  crate?: number;
}

const v = (p: V3) => new THREE.Vector3(...p);

const LOG = ["SHIFT LOG  day 212", "", "filter swapped", "sprout watered", "arm still sulking", "lamp left on (again)", "moon looks closer?"];

function logTexture() {
  return canvasTexture(420, 560, (g) => {
    g.fillStyle = "#fff8e6";
    g.fillRect(0, 0, 420, 560);
    g.strokeStyle = "#c9d6ee";
    g.lineWidth = 3;
    for (let y = 120; y < 560; y += 60) {
      g.beginPath();
      g.moveTo(24, y + 14);
      g.lineTo(396, y + 14);
      g.stroke();
    }
    g.fillStyle = "#1a2138";
    g.textBaseline = "alphabetic";
    LOG.forEach((line, i) => {
      g.font = `${i ? 500 : 700} ${i ? 34 : 36}px Fredoka, Nunito, sans-serif`;
      g.fillText(line, 28, 80 + i * 60);
    });
  });
}

export class Props {
  readonly list: Prop[] = [];
  private byBody = new Map<Body, Prop>();

  constructor(
    private readonly world: World,
    private readonly scene: THREE.Scene,
  ) {}

  add(object: THREE.Object3D, o: BodyOptions, label: string, kind: Prop["kind"], crate?: number) {
    const body = this.world.add(o);
    this.scene.add(object);
    object.position.copy(body.position);
    object.quaternion.copy(body.quaternion);
    this.world.bind(body, object);
    const prop: Prop = { body, object, label, kind, crate };
    this.list.push(prop);
    this.byBody.set(body, prop);
    return prop;
  }

  of(body: Body) {
    return this.byBody.get(body);
  }

  remove(prop: Prop) {
    this.world.unbind(prop.object);
    this.world.remove(prop.body);
    this.scene.remove(prop.object);
    this.list.splice(this.list.indexOf(prop), 1);
    this.byBody.delete(prop.body);
  }

  weight(pos: V3, hex: string) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshLambertMaterial({ color: hex, flatShading: true }));
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 4, 12), new THREE.MeshLambertMaterial({ color: "#1a2138", flatShading: true }));
    m.add(band);
    return this.add(m, { shape: sphere(0.2), position: v(pos), mass: 1.6, restitution: 0.25, friction: 0.6 }, "Weight", "weight");
  }

  boxThing(pos: V3, size: V3, hex: string, label: string, mass: number, extra: Partial<BodyOptions> = {}) {
    const b = new Builder();
    b.box([-size[0] / 2, -size[1] / 2, -size[2] / 2], [size[0] / 2, size[1] / 2, size[2] / 2], color(hex), 0, 0.05);
    return this.add(meshOf(b), { shape: box(...size), position: v(pos), mass, ...extra }, label, "thing");
  }

  clipboard(pos: V3) {
    const size: V3 = [0.22, 0.016, 0.3];
    const b = new Builder();
    b.box([-0.11, -0.008, -0.15], [0.11, 0.008, 0.15], color("#c88a3a"), 0, 0.05);
    b.box([-0.05, 0.008, -0.155], [0.05, 0.022, -0.12], color("#b9bdc9"));
    const board = meshOf(b);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.25), new THREE.MeshLambertMaterial({ map: logTexture() }));
    sheet.rotation.x = -Math.PI / 2;
    sheet.position.set(0, 0.0095, 0.012);
    board.add(sheet);
    return this.add(board, { shape: box(...size), position: v(pos), mass: 0.4 }, "Clipboard", "thing");
  }

  helmetBox(pos: V3) {
    const s = 0.26;
    const b = new Builder();
    b.box([-s / 2, -s / 2, -s / 2], [s / 2, s / 2, s / 2], color("#f3f2ee"), 0, 0.05);
    b.box([-s / 2 - 0.003, s / 2 - 0.05, -s / 2 - 0.003], [s / 2 + 0.003, s / 2 - 0.035, s / 2 + 0.003], color("#2fc6b3"));
    const m = meshOf(b);
    for (const side of [1, -1]) {
      const plate = labelPlate("HELMET", 0.18, 0.05, { bg: "#ff4d6d", fg: "#fff5dc", size: 0.7 });
      plate.position.set(0, -0.02, (side * s) / 2 + side * 0.002);
      plate.rotation.y = side > 0 ? 0 : Math.PI;
      m.add(plate);
    }
    return this.add(m, { shape: box(s, s, s), position: v(pos), mass: 1.2 }, "Helmet box", "thing");
  }

  ball(pos: V3, hex: string, label: string, radius: number, mass: number) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), new THREE.MeshLambertMaterial({ color: hex, flatShading: true }));
    return this.add(m, { shape: sphere(radius), position: v(pos), mass, restitution: 0.55 }, label, "light");
  }

  crates(cellTaken: boolean) {
    return CRATES.map((spec) => {
      const mesh = crateMesh(spec);
      const drift = new THREE.Vector3(Math.sin(spec.n * 1.7), Math.cos(spec.n * 2.3) * 0.6, Math.sin(spec.n * 3.1)).multiplyScalar(0.18);
      const spin = new THREE.Vector3(Math.sin(spec.n), Math.cos(spec.n * 1.3), Math.sin(spec.n * 0.7)).multiplyScalar(0.12);
      const open = spec.n === CELL_CRATE && cellTaken;
      if (open) mesh.getObjectByName("latch")!.visible = false;
      return this.add(
        mesh,
        {
          shape: box(...spec.size),
          position: v(spec.pos),
          density: spec.n === CELL_CRATE ? 260 : 120,
          velocity: drift,
          angular: spin,
          linearDamping: 0.01,
          angularDamping: 0.02,
          restitution: 0.35,
          friction: 0.4,
        },
        "Crate",
        "crate",
        spec.n,
      );
    });
  }

  cell(pos: THREE.Vector3, vel: THREE.Vector3) {
    return this.add(cellMesh(), { shape: capsule(0.19, 0.6), position: pos, velocity: vel, mass: 7, restitution: 0.2, linearDamping: 0.01 }, "Fuel cell", "cell");
  }
}
