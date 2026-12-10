import { Color, type BufferAttribute, type Vector3 } from "three";
import { PART, type MushroomModel } from "./mushroom";
import { BRUISE_HEX, type Traits } from "./traits";

const SETTLE = 2.2;

interface Press {
  x: number;
  y: number;
  z: number;
  age: number;
}

export class Bruises {
  private presses: Press[] = [];

  constructor(
    private model: MushroomModel,
    private bruise: Traits["bruise"],
  ) {}

  press(local: Vector3) {
    this.presses.push({ x: local.x, y: local.y, z: local.z, age: 0 });
  }

  update(dt: number) {
    let fresh = false;
    for (const p of this.presses) {
      if (p.age < SETTLE) fresh = true;
      p.age += dt;
    }
    if (fresh) this.paint();
  }

  private paint() {
    const { model, bruise } = this;
    const color = model.geometry.getAttribute("color") as BufferAttribute;
    const pos = model.geometry.getAttribute("position") as BufferAttribute;
    const arr = color.array as Float32Array;
    arr.set(model.base);
    const tint = new Color(BRUISE_HEX[bruise]);
    const R = model.radius;
    for (const p of this.presses) {
      const ease = 1 - Math.pow(1 - Math.min(1, p.age / 0.9), 3);
      const radius = bruise === "none" ? R * 0.2 : R * (0.15 + 0.35 * ease);
      const strength = bruise === "none" ? 0.4 * Math.max(0, 1 - p.age / 1.2) : 0.95 * ease;
      if (strength <= 0) continue;
      for (let i = 0; i < pos.count; i++) {
        const part = model.parts[i];
        if (part === PART.base || part === PART.spot) continue;
        const d = Math.hypot(pos.getX(i) - p.x, pos.getY(i) - p.y, pos.getZ(i) - p.z);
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
}
