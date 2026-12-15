import * as THREE from "three";
import { buildHatchShaft, HATCH_SHAFT } from "../../../engine/props/hatchShaft";
import { palette } from "../../../palette";
import { assemble, beam, chamferBox, lathe as spun, part, ring, rod, strut, tube } from "../../../engine/style/shapes";
import { HATCH, SPAWN, surfaceRadius } from "../terrain";
import { anyPerpendicular, cross, headingTowards, mulberry32, normalize, scale, tangent, type V3 } from "../vec";
import { col, faceted, ink, jitter, mix, radialTexture, shade, toon, type Tint } from "./look";

const m4 = new THREE.Matrix4();

export function frame(up: V3, fwd: V3) {
  const u = normalize(up);
  const f = normalize(tangent(fwd, u));
  const r = cross(f, u);
  m4.makeBasis(new THREE.Vector3(...r), new THREE.Vector3(...u), new THREE.Vector3(-f[0], -f[1], -f[2]));
  return new THREE.Quaternion().setFromRotationMatrix(m4);
}

export function plant(obj: THREE.Object3D, dir: V3, fwd: V3 = anyPerpendicular(dir), lift = 0) {
  const up = normalize(dir);
  const r = surfaceRadius(up) + lift;
  obj.position.set(up[0] * r, up[1] * r, up[2] * r);
  obj.quaternion.copy(frame(up, fwd));
  return obj;
}

export function rockGeometry(seed: number, radius: number, detail: number, color: Tint, bumps = 0.28) {
  const random = mulberry32(seed);
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.getAttribute("position");
  const seen = new Map<string, number>();
  const stretch = new THREE.Vector3(1 + (random() - 0.5) * 0.4, 0.75 + random() * 0.3, 1 + (random() - 0.5) * 0.4);
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
    let k = seen.get(key);
    if (k === undefined) {
      k = 1 + (random() - 0.5) * bumps;
      seen.set(key, k);
    }
    pos.setXYZ(i, pos.getX(i) * k * stretch.x * radius, pos.getY(i) * k * stretch.y * radius, pos.getZ(i) * k * stretch.z * radius);
  }
  return faceted(g, (c, f) => shade(color, jitter(seed + f * 1.7)));
}

export function withHull(mesh: THREE.Mesh, thickness: number) {
  const hull = new THREE.Mesh(mesh.geometry, ink());
  hull.scale.setScalar(1 + thickness);
  mesh.add(hull);
  return mesh;
}

const CRATERS: [V3, number][] = [
  [[0.5, 0.7, 0.5], 0.42],
  [[-0.8, 0.1, 0.55], 0.3],
  [[0.1, -0.6, -0.8], 0.36],
  [[-0.3, 0.5, -0.8], 0.22],
];

export function buildMoonlet(radius = 1.15) {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const pos = g.getAttribute("position");
  const v = new THREE.Vector3();
  const random = mulberry32(0x90d);
  const seen = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const key = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
    let r = seen.get(key);
    if (r === undefined) {
      r = 1 + (random() - 0.5) * 0.05;
      for (const [c, size] of CRATERS) {
        const d = v.angleTo(new THREE.Vector3(...normalize(c))) / size;
        if (d < 1) r -= 0.07 * (1 - d * d);
        else if (d < 1.45) r += 0.03 * Math.sin(((d - 1) / 0.45) * Math.PI);
      }
      seen.set(key, r);
    }
    v.multiplyScalar(r * radius);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const tone = (c: THREE.Vector3) => {
    const n = c.clone().normalize();
    const pit = CRATERS.some(([d, size]) => n.angleTo(new THREE.Vector3(...normalize(d))) < size * 0.9);
    return pit ? shade("gold-lo", 0.86) : shade("gold", 1);
  };
  const geometry = faceted(g, (c, f) => shade(tone(c), jitter(f * 0.7)));
  return withHull(new THREE.Mesh(geometry, toon({ vertexColors: true, glow: 0.12 })), 0.06);
}

function lathe(points: [number, number][], segments: number, color: Tint) {
  return faceted(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments), (c, f) => shade(color, jitter(f * 0.9)));
}

const BEAM_VERT = `
varying float vH;
varying float vDepth;
void main() {
  vH = uv.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const BEAM_FRAG = `
uniform float uTime;
uniform float uPulse;
uniform vec3 uColor;
uniform float uStrength;
uniform float uBase;
uniform vec2 uNear;
uniform float uFall;
varying float vH;
varying float vDepth;
void main() {
  float fade = pow(1.0 - vH, uFall) * clamp((vDepth - uNear.x) / uNear.y, 0.0, 1.0) * smoothstep(0.0, uBase, vH);
  float ripple = 0.75 + 0.25 * sin(vH * 60.0 - uTime * 3.0) * uPulse;
  gl_FragColor = vec4(uColor, fade * ripple * 0.5 * uStrength);
}`;

const BEAM_BASE = 1.5;

export function buildBeam(height: number, color = "#ffe39a", o: { near?: [number, number]; fall?: number } = {}) {
  const material = new THREE.ShaderMaterial({
    vertexShader: BEAM_VERT,
    fragmentShader: BEAM_FRAG,
    uniforms: { uTime: { value: 0 }, uPulse: { value: 1 }, uStrength: { value: 1 }, uBase: { value: Math.min(1, BEAM_BASE / height) }, uNear: { value: new THREE.Vector2(...(o.near ?? [3, 14])) }, uFall: { value: o.fall ?? 1.6 }, uColor: { value: new THREE.Color(color) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.25, height, 10, 1, true), material);
  beam.position.y = height / 2;
  return beam;
}

export const COLLAR: [number, number][] = [
  [0.96, 0.22],
  [1.08, 0.3],
  [1.32, 0.28],
  [1.55, -0.12],
  [1.85, -0.45],
];
export const COLLAR_SEGMENTS = 16;


const HINGE_Z = [-0.45, 0.45];
const KNUCKLE = 0.1;

function hatchLid() {
  const top = mix("dusk", "starlight", 0.3);
  const dark = mix("dusk", "ink", 0.3);
  const bolt = mix("dusk", "ink", 0.1);
  const parts = [
    part(spun([[0, 0], [0.97, 0], [1.02, 0.03], [1.02, 0.08], [0.96, 0.12], [0.86, 0.14], [0.3, 0.145], [0.2, 0.165], [0, 0.165]], 24, Math.PI / 24), top, { seed: 11 }),
    part(ring(0.9, 0.04, 4, 24), col("gold-deep"), { at: [0, -0.012, 0], rot: [Math.PI / 2, 0, 0], jitter: 0.03 }),
    part(chamferBox(1.7, 0.06, 0.12, 0.015), dark, { at: [0, -0.035, 0] }),
    part(chamferBox(0.12, 0.05, 1.7, 0.015), dark, { at: [0, -0.032, 0] }),
    part(rod(0.07, 0.05, 6), bolt, { at: [0, 0.19, 0] }),
    part(rod(0.045, 0.16, 8), bolt, { at: [0, 0.26, 0] }),
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    parts.push(part(chamferBox(0.56, 0.025, 0.06, 0.008), dark, { at: [Math.cos(a) * 0.52, 0.155, -Math.sin(a) * 0.52], rot: [0, a, 0], seed: i }));
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    if (Math.cos(a) > 0.8) continue;
    parts.push(part(rod(0.028, 0.03, 6, 0), bolt, { at: [Math.cos(a) * 0.91, 0.135, Math.sin(a) * 0.91], rot: [0, 0, 0.35 * Math.cos(a)], seed: i }));
  }
  const strap = mix("dusk", "ink", 0.15);
  for (const z of HINGE_Z) {
    for (const k of [-1, 1]) parts.push(part(rod(0.06, KNUCKLE - 0.006, 8), strap, { at: [0.98, 0, z + k * KNUCKLE], rot: [Math.PI / 2, 0, 0] }));
    parts.push(part(beam(new THREE.Vector3(0.98, 0.04, 0), new THREE.Vector3(0.88, 0.14, 0), 0.03, 0.3, 0.008), strap, { at: [0, 0, z] }));
    parts.push(part(beam(new THREE.Vector3(0.89, 0.155, 0), new THREE.Vector3(0.5, 0.155, 0), 0.025, 0.24, 0.008), strap, { at: [0, 0, z] }));
  }
  return assemble(parts);
}

function hatchHinges() {
  const strap = mix("dusk", "ink", 0.15);
  const parts: THREE.BufferGeometry[] = [];
  for (const z of HINGE_Z) {
    parts.push(part(rod(0.06, KNUCKLE - 0.006, 8), strap, { at: [0.98, 0.3, z], rot: [Math.PI / 2, 0, 0] }));
    parts.push(part(rod(0.012, KNUCKLE * 3 + 0.04, 6), col("gold-deep"), { at: [0.98, 0.3, z], rot: [Math.PI / 2, 0, 0] }));
    parts.push(part(chamferBox(0.28, 0.025, 0.1, 0.006), strap, { at: [1.16, 0.31, z] }));
  }
  return assemble(parts);
}

function handwheel() {
  const gold = col("gold");
  const deep = col("gold-deep");
  const parts = [
    part(ring(0.48, 0.045, 6, 28), gold, { at: [0, 0.04, 0], rot: [Math.PI / 2, 0, 0], jitter: 0.04 }),
    part(spun([[0, -0.08], [0.1, -0.08], [0.125, -0.045], [0.125, 0.04], [0.09, 0.085], [0, 0.085]], 10), deep, { jitter: 0.04 }),
  ];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    parts.push(part(strut(new THREE.Vector3(c * 0.1, 0, s * 0.1), new THREE.Vector3(c * 0.47, 0.04, s * 0.47), 0.026, 6), gold, { jitter: 0.04 }));
    parts.push(part(new THREE.IcosahedronGeometry(0.06, 0), deep, { at: [c * 0.48, 0.04, s * 0.48], jitter: 0.03 }));
  }
  return assemble(parts);
}

function lampPost() {
  const pole = mix("starlight", "dusk", 0.3);
  const dark = mix("dusk", "ink", 0.2);
  const parts = [
    part(spun([[0, -0.04], [0.17, -0.04], [0.18, -0.01], [0.15, 0.04], [0.075, 0.07], [0.06, 0.13], [0, 0.13]], 8, Math.PI / 8), dark),
    part(rod(0.045, 1.5, 8, 0.01, 0.033), pole, { at: [0, 0.85, 0] }),
    part(rod(0.052, 0.06, 8), dark, { at: [0, 0.55, 0] }),
    part(spun([[0, 1.58], [0.04, 1.58], [0.1, 1.65], [0.105, 1.69], [0, 1.69]], 8, Math.PI / 8), dark),
    part(spun([[0, 1.88], [0.115, 1.88], [0.12, 1.9], [0.05, 1.97], [0.02, 2.0], [0, 2.0]], 8, Math.PI / 8), dark),
    part(new THREE.IcosahedronGeometry(0.025, 0), col("gold-deep"), { at: [0, 2.02, 0] }),
  ];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    parts.push(part(strut(new THREE.Vector3(Math.cos(a) * 0.092, 1.68, Math.sin(a) * 0.092), new THREE.Vector3(Math.cos(a) * 0.1, 1.89, Math.sin(a) * 0.1), 0.012, 4), dark));
  }
  return assemble(parts);
}

export const WHEEL_GLOW = 0.08;
const SHAFT_CLEAR = HATCH_SHAFT.radius + 0.08;

export function buildHatch() {
  const group = new THREE.Group();
  const steel = mix("dusk", "ink", 0.15);
  const collar = new THREE.Mesh(lathe([[HATCH_SHAFT.radius, HATCH_SHAFT.lip], ...COLLAR], COLLAR_SEGMENTS, steel), toon({ vertexColors: true, side: THREE.DoubleSide }));
  group.add(collar);
  const apron = new THREE.Mesh(lathe([[2.2, -0.4], [0.96, -0.4]], 16, shade("paper-dim", 0.9)), toon({ vertexColors: true, side: THREE.DoubleSide }));
  group.add(apron);

  const shaft = buildHatchShaft(15.8);
  shaft.group.rotation.y = Math.PI;
  group.add(shaft.group);

  const pivot = new THREE.Group();
  pivot.position.set(0.98, 0.3, 0);
  group.add(pivot);
  const lid = new THREE.Group();
  lid.position.x = -0.98;
  pivot.add(lid);
  lid.add(new THREE.Mesh(hatchLid(), toon({ vertexColors: true })));

  const wheel = new THREE.Group();
  wheel.position.y = 0.32;
  lid.add(wheel);
  const wheelMat = toon({ vertexColors: true, glow: WHEEL_GLOW });
  wheel.add(new THREE.Mesh(handwheel(), wheelMat));
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.16, 16), new THREE.MeshBasicMaterial({ visible: false }));
  wheel.add(grip);
  group.add(new THREE.Mesh(hatchHinges(), toon({ vertexColors: true })));

  const mast = new THREE.Group();
  mast.position.set(-1.5, 0, 1.05);
  group.add(mast);
  mast.add(new THREE.Mesh(lampPost(), toon({ vertexColors: true })));
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2, 6), new THREE.MeshBasicMaterial({ visible: false }));
  post.position.y = 1;
  mast.add(post);
  const bulbMat = toon({ color: "gold", glow: 1.2 });
  const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 1), bulbMat);
  bulb.position.y = 1.78;
  mast.add(bulb);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialTexture([
        [0, "rgba(255,240,190,1)"],
        [0.25, "rgba(255,207,63,0.55)"],
        [1, "rgba(255,207,63,0)"],
      ]),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  halo.scale.setScalar(2.2);
  halo.position.y = 1.78;
  mast.add(halo);
  const beam = buildBeam(110);
  beam.position.y += 1.8;
  mast.add(beam);

  const random = mulberry32(0x4a7c);
  const mounds: [number, number][] = [
    [1.75, 1.1],
    [2.25, 0.8],
    [4.55, 1.0],
  ];
  for (const [angle, size] of mounds) {
    const mound = new THREE.Mesh(rockGeometry(Math.floor(random() * 1e6), size, 1, shade(mix("moon", "moonlit", 0.1), 0.97), 0.2), toon({ vertexColors: true }));
    mound.scale.y = 0.32;
    const pos = mound.geometry.getAttribute("position");
    const near = (r: number) => {
      let d = Infinity;
      for (let i = 0; i < pos.count; i++) d = Math.min(d, Math.hypot(pos.getX(i) + Math.cos(angle) * r, pos.getZ(i) + Math.sin(angle) * r));
      return d;
    };
    let r = 1.65;
    for (let k = 0; k < 3 && near(r) < SHAFT_CLEAR; k++) r += SHAFT_CLEAR - near(r);
    mound.position.set(Math.cos(angle) * r, -0.08, Math.sin(angle) * r);
    group.add(mound);
  }

  const away = scale(headingTowards(HATCH, SPAWN), -1);
  plant(group, HATCH, cross(normalize(HATCH), away));
  return { group, collar, shaft, pivot, wheel, wheelMat, mast, post, bulb: bulbMat, halo, beam: beam.material as THREE.ShaderMaterial, hingeDir: away };
}

export const LOGO = [
  "M1.62,21.53L7.89,5.75c0.02-0.05,0.09-0.05,0.11,0l8.01,20.36c0.02,0.05-0.04,0.1-0.09,0.07L3.34,17.72c-0.05-0.03-0.03-0.11,0.03-0.11l26.58-0.03c0.06,0,0.08,0.07,0.03,0.11l-12.63,8.49c-0.05,0.03-0.11-0.02-0.09-0.07l8.05-20.46c0.01-0.02,0.03-0.04,0.05-0.04h5.01",
  "M15.92,26.18c0,0,0.76,0.45,1.44,0",
];

export function drawLogo(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 32, size / 32);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const d of LOGO) ctx.stroke(new Path2D(d));
  ctx.restore();
}

function clothTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = palette.turquoise;
  ctx.fillRect(0, 0, 384, 256);
  drawLogo(ctx, 192, 124, 220, palette.moonlit);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.NoColorSpace;
  return { texture: t, redraw: () => (t.needsUpdate = true), canvas };
}

const wave = (x: number, y: number) => Math.sin(x * 7) * 0.05 * (x + 0.5) * (0.33 - y) * 1.5;

function flagFrame() {
  const pole = mix("starlight", "dusk", 0.15);
  const dark = mix("dusk", "ink", 0.2);
  const gold = col("gold");
  const goldDeep = col("gold-deep");
  const top = 2.1;
  return assemble([
    part(spun([[0, -0.25], [0.012, -0.2], [0.032, -0.08], [0.032, top + 0.02], [0.026, top + 0.05], [0, top + 0.05]], 8), pole, { seed: 1 }),
    part(spun([[0, -0.03], [0.075, -0.03], [0.085, 0.0], [0.05, 0.04], [0.036, 0.09], [0, 0.09]], 8), dark, { seed: 2 }),
    part(rod(0.04, 0.12, 8), dark, { at: [0, top, 0], seed: 3 }),
    part(rod(0.016, 1.06, 6), pole, { at: [0.55, top, 0], rot: [0, 0, Math.PI / 2], seed: 4 }),
    part(rod(0.024, 0.05, 6), dark, { at: [1.095, top, 0], rot: [0, 0, Math.PI / 2], seed: 5 }),
    part(spun([[0, 0], [0.018, 0], [0.012, 0.04]], 6), goldDeep, { at: [0, top + 0.05, 0] }),
    part(new THREE.IcosahedronGeometry(0.055, 1), gold, { at: [0, top + 0.12, 0], jitter: 0.03 }),
  ]);
}

function flagCloth() {
  const geo = new THREE.PlaneGeometry(1, 0.66, 10, 4);
  const p = geo.getAttribute("position");
  for (let i = 0; i < p.count; i++) p.setZ(i, wave(p.getX(i), p.getY(i)));
  geo.computeVertexNormals();
  return geo;
}

function flagHem() {
  const cloth = mix("turquoise", "ink", 0.15);
  const pts = (y: number) => Array.from({ length: 11 }, (_, i) => new THREE.Vector3(-0.5 + i / 10, y, wave(-0.5 + i / 10, y)));
  return assemble([part(tube(pts(0.33), 0.022, 20, 6), cloth, { jitter: 0.03 }), part(tube(pts(-0.33), 0.009, 20, 4), cloth, { jitter: 0.03 })]);
}

export const FLAG_CLOTH_Y = 2.1 - 0.33;

export function buildFlag() {
  const cloth = clothTexture();
  const frame = flagFrame();
  const cut = flagCloth();
  const hem = flagHem();
  const make = () => {
    const group = new THREE.Group();
    const sway = new THREE.Group();
    group.add(sway);
    const pole = new THREE.Mesh(frame, toon({ vertexColors: true }));
    sway.add(pole);
    const banner = new THREE.Mesh(cut, toon({ map: cloth.texture, side: THREE.DoubleSide }));
    banner.position.set(0.55, FLAG_CLOTH_Y, 0);
    banner.add(new THREE.Mesh(hem, toon({ vertexColors: true })));
    sway.add(banner);
    return { group, sway, pole, banner };
  };
  return { planted: make(), held: make(), cloth };
}


const PAD_SEGMENTS = 18;

function padDeck() {
  const steel = mix("dusk", "starlight", 0.2);
  const seam = mix("dusk", "ink", 0.35);
  const g = new THREE.LatheGeometry(
    [[0, 0.12], [0.34, 0.12], [0.4, 0.12], [0.9, 0.12], [1.1, 0.12], [1.25, 0.12], [1.5, 0.02], [1.6, -0.3]].map(([x, y]) => new THREE.Vector2(x, y)),
    PAD_SEGMENTS,
  );
  return faceted(g, (c, f) => {
    const r = Math.hypot(c.x, c.z);
    const sector = Math.floor(((Math.atan2(c.z, c.x) + Math.PI) / (Math.PI * 2)) * PAD_SEGMENTS);
    if (r < 0.34) return shade(seam, jitter(f));
    if (r < 0.4) return shade("gold-deep", 0.9);
    if (r > 1.28 && c.y > -0.05) return sector % 2 ? shade("gold-lo", 0.95) : shade("ink", 1.3);
    if (r > 1.28) return shade(seam, jitter(f));
    return shade(steel, (sector % 3 === 0 ? 0.9 : 1) * jitter(f * 0.9));
  });
}

function padTrim() {
  const bolt = mix("dusk", "ink", 0.2);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    parts.push(part(rod(0.03, 0.03, 6, 0), bolt, { at: [Math.cos(a) * 1.17, 0.13, Math.sin(a) * 1.17], seed: i }));
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const slope = Math.atan2(0.1, 0.25);
    parts.push(part(chamferBox(0.1, 0.05, 0.16, 0.012), mix("dusk", "ink", 0.3), { at: [Math.cos(a) * 1.36, 0.1, Math.sin(a) * 1.36], rot: [0, -a, -slope], seed: i }));
    parts.push(part(chamferBox(0.06, 0.02, 0.1, 0.006), col("lagoon"), { at: [Math.cos(a) * 1.365, 0.125, Math.sin(a) * 1.365], rot: [0, -a, -slope], jitter: 0.02 }));
  }
  return assemble(parts);
}

export function buildPlaque(texture: THREE.Texture) {
  const group = new THREE.Group();
  const post = mix("dusk", "ink", 0.1);
  group.add(
    new THREE.Mesh(
      assemble([
        part(spun([[0, -0.06], [0.13, -0.06], [0.14, 0.0], [0.08, 0.07], [0.05, 0.1], [0, 0.1]], 8, Math.PI / 8), mix("dusk", "ink", 0.3)),
        part(rod(0.045, 1.18, 8), post, { at: [0, 0.65, 0] }),
        part(rod(0.056, 0.05, 8), mix("dusk", "ink", 0.3), { at: [0, 0.86, 0.0] }),
      ]),
      toon({ vertexColors: true }),
    ),
  );
  const panel = new THREE.Group();
  panel.position.set(0, 1.02, 0.075);
  panel.rotation.x = -0.15;
  group.add(panel);
  panel.add(new THREE.Mesh(assemble([part(chamferBox(1.1, 0.6, 0.06, 0.015), mix("dusk", "ink", 0.2)), part(chamferBox(0.08, 0.16, 0.05, 0.01), post, { at: [0, -0.12, -0.045] })]), toon({ vertexColors: true })));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), toon({ map: texture, glow: 0.35 }));
  face.position.z = 0.034;
  panel.add(face);
  return { group, face };
}

export function plinth(width: number, height: number) {
  const top = mix("crystal", "starlight", 0.55);
  const foot = mix("crystal", "dusk", 0.35);
  return assemble([
    part(chamferBox(width, height - 0.06, width, 0.04), top, { at: [0, 0.03, 0], jitter: 0.05 }),
    part(chamferBox(width + 0.08, 0.08, width + 0.08, 0.025), foot, { at: [0, -height / 2 + 0.04, 0], jitter: 0.04 }),
  ]);
}

export function buildPad(toward: THREE.Vector3) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(padDeck(), toon({ vertexColors: true }));
  group.add(base);
  group.add(new THREE.Mesh(padTrim(), toon({ vertexColors: true })));
  const ringMat = toon({ color: "turquoise", glow: 0.5 });
  const gap = Math.PI / 4;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 6, 28, Math.PI * 2 - gap), ringMat);
  const piece = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 6, 4, gap), ringMat);
  piece.rotation.z = Math.PI * 2 - gap;
  ring.add(piece);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.16;
  group.add(ring);
  const aim = new THREE.Group();
  group.add(aim);
  const beam = buildBeam(toward.length(), palette.turquoise);
  beam.scale.set(0.9, 1, 0.9);
  aim.add(beam);
  const point = (worldUp: THREE.Quaternion) => aim.quaternion.copy(worldUp.clone().invert()).multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), toward.clone().normalize()));
  return { group, base, ring: ringMat, piece, point, beam: beam.material as THREE.ShaderMaterial };
}

export function plaqueTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const draw = () => {
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = palette.moonlit;
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, 488, 232);
    ctx.fillStyle = palette.ink;
    ctx.textAlign = "center";
    ctx.font = "600 104px Fredoka";
    ctx.fillText("Jugs", 256, 132);
    ctx.font = "italic 500 46px Nunito";
    ctx.fillText("Addison Goolsbee", 256, 200);
  };
  draw();
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.NoColorSpace;
  return { texture: t, redraw: () => (draw(), (t.needsUpdate = true)) };
}

