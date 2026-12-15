import { AdditiveBlending, BufferAttribute, CylinderGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, type Object3D } from "three";
import { color } from "../../../engine/style";
import { orient } from "../kit/art";
import { lampTrail } from "../kit/cues-trail";
import type { Builder, Spot } from "../kit/types";
import type { darkness } from "./lodestone-lamps";

type Dark = ReturnType<typeof darkness>;

const ignore = (o: Object3D) => void (o.raycast = () => undefined);

export function trail(b: Builder, dark: Dark, ground: Mesh, spots: Spot[], tint: string) {
  const ray = new Raycaster();
  ground.updateMatrixWorld();
  const placed = spots.map((s) => {
    ray.set(s.at.clone().addScaledVector(s.up, 2), s.up.clone().negate());
    const hit = ray.intersectObject(ground)[0];
    return { at: hit.point, up: hit.face!.normal.clone() };
  });
  lampTrail(b, placed, tint, dark.lamp("dusk", { glow: 0.04, rim: 0.3 }));
}

export function beckon(b: Builder, at: Spot, radius: number, height: number, tint: string) {
  const geo = new CylinderGeometry(radius * 0.8, radius, height, 6, 1, true).translate(0, height / 2, 0);
  const pos = geo.getAttribute("position");
  const base = color(tint);
  const fade = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) base.clone().multiplyScalar(1 - pos.getY(i) / height).toArray(fade, i * 3);
  geo.setAttribute("color", new BufferAttribute(fade, 3));
  const mat = new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
  const beam = new Mesh(geo, mat);
  orient(beam, at, 0.05);
  ignore(beam);
  b.add(beam);
  b.frame((_dt, t) => {
    mat.opacity = b.reduced ? 0.7 : 0.45 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2));
  });
  return { done: () => void (beam.visible = false) };
}
