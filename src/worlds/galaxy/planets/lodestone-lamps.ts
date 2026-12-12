import { Vector3 } from "three";
import { lampMaterial, type LampMaterial } from "../kit/art";
import type { Builder } from "../kit/types";

export function darkness(b: Builder, center: Vector3, near: number) {
  const eye = new Vector3();
  const on = { value: 1 };
  const lights = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const made = new Map<string, LampMaterial>();
  const share = (m: LampMaterial) => {
    m.uniforms.uLamp.value = eye;
    m.uniforms.uLamps.value = lights;
    m.uniforms.uOn = on;
    return m;
  };
  const lamp = (tint: string, o: Parameters<typeof lampMaterial>[1] = {}) => {
    const key = `${tint}|${o.vertexColors ? 1 : 0}|${o.glow ?? 0}|${o.base ?? 0}|${o.rim ?? 0}`;
    let m = made.get(key);
    if (!m) made.set(key, (m = share(lampMaterial(tint, o))));
    return m;
  };
  b.frame((dt) => {
    b.character.eye(b.world.alpha, eye).addScaledVector(b.character.up, 0.4);
    const target = b.character.body.position.distanceTo(center) < near ? 1 : 0;
    on.value += (target - on.value) * Math.min(1, dt * 3);
  });
  return { lamp, lights };
}
