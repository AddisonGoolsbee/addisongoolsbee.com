import { AdditiveBlending, BufferAttribute, CircleGeometry, Color, CylinderGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, type Object3D } from "three";
import { color, faceted } from "../../../engine/style";
import { orient } from "../kit/art";
import type { Builder, Spot } from "../kit/types";
import type { darkness } from "./lodestone-lamps";

type Dark = ReturnType<typeof darkness>;

const ignore = (o: Object3D) => void (o.raycast = () => undefined);

export function trail(b: Builder, dark: Dark, ground: Mesh, spots: Spot[], tint: string) {
  const foot = faceted(new CylinderGeometry(0.18, 0.22, 0.06, 6).translate(0, 0.03, 0));
  const post = faceted(new CylinderGeometry(0.05, 0.065, 0.3, 6).translate(0, 0.21, 0));
  const cap = faceted(new CylinderGeometry(0.09, 0.14, 0.14, 6).translate(0, 0.43, 0));
  const pool = new CircleGeometry(0.5, 6).rotateX(-Math.PI / 2).translate(0, 0.03, 0);
  const footMat = dark.lamp("dusk", { glow: 0.04, rim: 0.3 });
  const lit = color(tint);
  const dim = lit.clone().multiplyScalar(0.55);
  const ray = new Raycaster();
  ground.updateMatrixWorld();
  const lamps = spots.map((s) => {
    ray.set(s.at.clone().addScaledVector(s.up, 2), s.up.clone().negate());
    const hit = ray.intersectObject(ground)[0];
    const at = { at: hit.point, up: hit.face!.normal.clone() };
    const capMat = new MeshBasicMaterial({ color: lit.clone() });
    const poolMat = new MeshBasicMaterial({ color: lit, transparent: true, opacity: 0.2, blending: AdditiveBlending, depthWrite: false });
    const meshes = [new Mesh(foot, footMat), new Mesh(post, footMat), new Mesh(cap, capMat), new Mesh(pool, poolMat)];
    for (const m of meshes) {
      orient(m, at, -0.01);
      ignore(m);
      b.add(m);
    }
    return { capMat, poolMat };
  });
  const shade = new Color();
  b.frame((_dt, t) => {
    lamps.forEach((l, i) => {
      const k = b.reduced ? 0.6 : 0.5 + 0.5 * Math.sin(t * 1.8 - i * 0.7);
      l.capMat.color.copy(shade.copy(dim).lerp(lit, k));
      l.poolMat.opacity = 0.08 + 0.14 * k;
    });
  });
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
