import { BufferGeometry, Group, Mesh, Quaternion, Vector3 } from "three";
import { box, type World } from "../../../engine/physics3d";
import { hash, rock, toon, withOutline } from "../../../engine/style";
import { assemble, lathe, part, rgb } from "../../../engine/style/shapes";
import { fern, swayMaterial, swayUniforms } from "../house/garden";
import { POND } from "../house/layout";
import { mix } from "../house/tint";

export const POTS: [number, number, number][] = [
  [-4.9, 3.6, 0.9],
  [-5.6, 2.5, 0.55],
  [5.4, 1.2, 0.75],
  [3.6, -4.9, 0.8],
];

export function createFarGarden(world: World) {
  const group = new Group();
  const sway = swayUniforms();
  const stone = toon("#ffffff", { vertexColors: true });
  const statics: BufferGeometry[] = [];
  const plants: BufferGeometry[] = [];
  const clay = rgb("#c46f45");
  const clayLo = rgb("#86452b");
  for (const [x, z, s] of POTS) {
    const h = 0.42 * s;
    statics.push(part(lathe([[0, 0], [0.2 * s, 0], [0.26 * s, h * 0.85], [0.29 * s, h], [0.25 * s, h], [0, h * 0.9]], 9), clay, { at: [x, 0, z], jitter: 0.06 }));
    statics.push(part(lathe([[0, 0], [0.24 * s, 0], [0, 0.01]], 9), clayLo, { at: [x, h * 0.9, z] }));
    plants.push(...fern(new Vector3(x, h * 0.9, z), x * 3 + z, 7, 0.55 + 0.25 * s));
    world.add({ shape: box(0.5 * s, h, 0.5 * s), kind: "static", position: new Vector3(x, h / 2, z) });
  }
  statics.push(part(lathe([[POND.radius - 0.05, -0.02], [POND.radius + 0.18, -0.02], [POND.radius + 0.16, POND.rim - 0.06], [POND.radius - 0.05, POND.rim - 0.08]], 32), mix("moonlit-lo", "dusk", 0.62), { at: [POND.x, 0, POND.z], jitter: 0.05 }));
  for (let i = 0; i < 12; i++) {
    const a = (i / 20) * Math.PI * 2 + 0.1 * hash(i, 8, 8) + 0.6;
    const s = 0.2 + 0.08 * hash(i, 9, 9);
    statics.push(part(rock(s, i * 1.3 + 7, 1, 0.28, 0.58), mix("moonlit-lo", "dusk", 0.25 + 0.3 * hash(i, 1, 4)), { at: [POND.x + Math.cos(a) * (POND.radius + 0.05), POND.rim - s * 0.45, POND.z + Math.sin(a) * (POND.radius + 0.05)], rot: [0, a, 0], jitter: 0.08, seed: i }));
  }
  for (let i = 0; i < 5; i++) {
    const a = -1.1 - i * 0.22;
    const s = 0.2 + 0.05 * hash(i, 3, 3);
    statics.push(part(rock(s, i + 30, 1, 0.28, 0.58), mix("moonlit-lo", "dusk", 0.4), { at: [POND.x + Math.cos(a) * (POND.radius + 0.9 + 0.2 * i), s * 0.4, POND.z + Math.sin(a) * (POND.radius + 0.9)], jitter: 0.08, seed: i }));
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    world.add({ shape: box(0.85, POND.rim, 0.36), kind: "static", position: new Vector3(POND.x + Math.cos(a) * (POND.radius + 0.08), POND.rim / 2, POND.z + Math.sin(a) * (POND.radius + 0.08)), quaternion: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -a + Math.PI / 2) });
  }
  group.add(withOutline(new Mesh(assemble(statics), stone)), new Mesh(assemble(plants), swayMaterial(sway)));
  return {
    group,
    frame(now: number, level: number) {
      sway.uTime.value = now;
      sway.uShake.value = level;
    },
  };
}
