import { AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, Points, ShaderMaterial, Vector3 } from "three";
import { frameOf } from "../../engine/portals";
import { color, faceted, hash, painting, stars, withOutline } from "../../engine/style";
import { isCraterFloor, surfaceRadius } from "../moon/terrain";
import { halo, orient, type Kit } from "./kit/art";
import { MOON } from "./layout";
import { MOON_TURN } from "./sky";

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

function* moonOf(kit: Kit) {
  const g = new IcosahedronGeometry(1, 14);
  const pos = g.getAttribute("position");
  const d = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    d.multiplyScalar(surfaceRadius([d.x, d.y, d.z]));
    pos.setXYZ(i, d.x, d.y, d.z);
  }
  yield;
  const flat = faceted(g);
  yield;
  const crater = color("paper-dim").multiplyScalar(0.9);
  const moon = withOutline(new Mesh(yield* painting(flat, "moon", 0.05, (c) => (isCraterFloor(c.clone().normalize().toArray()) ? crater : null)), kit.lit));
  moon.position.copy(MOON.center);
  moon.quaternion.copy(MOON_TURN);

  const pad = frameOf("moon-pad", "galaxy");
  const spot = { at: new Vector3(...pad.origin), up: new Vector3(...pad.up) };
  const ring = halo("gold", 1.7, 0.8);
  orient(ring, spot, 0.15).rotateX(Math.PI / 2);
  const beam = new Mesh(new CylinderGeometry(0.5, 1.6, 26, 8, 1, true).translate(0, 13, 0), new MeshBasicMaterial({ color: color("gold"), transparent: true, opacity: 0.12, blending: AdditiveBlending, depthWrite: false }));
  orient(beam, spot);
  return [moon, ring, beam];
}

export function* growBackdrop(kit: Kit) {
  const group = new Group();
  const far = stars(1600, 700, 7);
  const near = stars(500, 380, 3);
  (near.material as { size: number }).size = 2.2;
  group.add(far, near);
  yield;

  const moon = yield* moonOf(kit);
  group.add(...moon);
  yield;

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
