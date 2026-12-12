import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Mesh, Points, ShaderMaterial } from "three";
import { color, hash, paint, rock, stars, withOutline } from "../../engine/style";
import type { Kit } from "./kit/art";
import { MOON } from "./layout";

const DUST_VERT = `
attribute float aSize;
attribute vec3 aColor;
varying vec3 vColor;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * 300.0 / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const DUST_FRAG = `
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(vColor * a * 0.16, 1.0);
}`;

export function createBackdrop(kit: Kit) {
  const group = new Group();
  const far = stars(1600, 700, 7);
  const near = stars(500, 380, 3);
  (near.material as { size: number }).size = 2.2;
  group.add(far, near);

  const g = rock(MOON.radius, 2.3, 3, 0.03, 1);
  paint(g, "moon", 0.05, (c) => {
    const k = Math.sin(c.x * 0.31) * Math.sin(c.y * 0.27 + 1) * Math.sin(c.z * 0.29 + 2);
    return k > 0.35 ? color("paper-dim") : k < -0.5 ? color("#e6d6a8") : null;
  });
  const moon = withOutline(new Mesh(g, kit.lit));
  moon.position.copy(MOON.center);
  group.add(moon);

  const n = 90;
  const pos = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const tint = new Float32Array(n * 3);
  const tints = ["portal", "lagoon", "plum", "crystal"].map((t) => color(t));
  for (let i = 0; i < n; i++) {
    const band = (hash(i, 1, 2) - 0.5) * 0.5;
    const a = hash(2, i, 5) * Math.PI * 2;
    const r = 260 + hash(i, 7, 3) * 160;
    pos.set([Math.cos(a) * r, band * r + Math.sin(a * 3) * 30, Math.sin(a) * r], i * 3);
    size[i] = 90 + hash(i, 9, 9) * 160;
    const c = tints[i % tints.length];
    tint.set([c.r, c.g, c.b], i * 3);
  }
  const dg = new BufferGeometry();
  dg.setAttribute("position", new BufferAttribute(pos, 3));
  dg.setAttribute("aSize", new BufferAttribute(size, 1));
  dg.setAttribute("aColor", new BufferAttribute(tint, 3));
  const dust = new Points(dg, new ShaderMaterial({ vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  dust.frustumCulled = false;
  group.add(dust);
  far.frustumCulled = near.frustumCulled = false;
  return { group, moon };
}
