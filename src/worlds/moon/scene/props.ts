import * as THREE from "three";
import { buildHatchShaft, HATCH_SHAFT } from "../../../engine/props/hatchShaft";
import { palette } from "../../../palette";
import { HATCH, SPAWN, surfaceRadius } from "../terrain";
import { anyPerpendicular, cross, headingTowards, mulberry32, normalize, scale, tangent, type V3 } from "../vec";
import { faceted, ink, jitter, mix, radialTexture, shade, toon, type Tint } from "./look";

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

export function buildMoonlet() {
  const g = rockGeometry(0x90d, 1, 0, "gold", 0.45);
  return withHull(new THREE.Mesh(g, toon({ vertexColors: true, glow: 0.12 })), 0.1);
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
varying float vH;
varying float vDepth;
void main() {
  float fade = pow(1.0 - vH, 1.6) * clamp((vDepth - 3.0) / 14.0, 0.0, 1.0) * smoothstep(0.0, uBase, vH);
  float ripple = 0.75 + 0.25 * sin(vH * 60.0 - uTime * 3.0) * uPulse;
  gl_FragColor = vec4(uColor, fade * ripple * 0.5 * uStrength);
}`;

const BEAM_BASE = 1.5;

export function buildBeam(height: number, color = "#ffe39a") {
  const material = new THREE.ShaderMaterial({
    vertexShader: BEAM_VERT,
    fragmentShader: BEAM_FRAG,
    uniforms: { uTime: { value: 0 }, uPulse: { value: 1 }, uStrength: { value: 1 }, uBase: { value: Math.min(1, BEAM_BASE / height) }, uColor: { value: new THREE.Color(color) } },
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
  const plate = new THREE.Mesh(lathe([[0, 0.14], [0.85, 0.14], [1.02, 0.07], [1.02, 0], [0, 0]], 16, mix("dusk", "starlight", 0.3)), toon({ vertexColors: true }));
  lid.add(plate);
  const gasket = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.05, 4, 16), toon({ color: "gold-deep" }));
  gasket.rotation.x = Math.PI / 2;
  gasket.position.y = -0.01;
  lid.add(gasket);
  for (const angle of [0, Math.PI / 2]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.12), toon({ color: mix("dusk", "ink", 0.3) }));
    brace.rotation.y = angle;
    brace.position.y = -0.03;
    lid.add(brace);
  }
  const boltGeo = new THREE.IcosahedronGeometry(0.045, 0);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const bolt = new THREE.Mesh(boltGeo, toon({ color: "dusk" }));
    bolt.position.set(Math.cos(a) * 0.9, 0.15, Math.sin(a) * 0.9);
    lid.add(bolt);
  }

  const wheel = new THREE.Group();
  wheel.position.y = 0.32;
  lid.add(wheel);
  const goldMat = toon({ color: "gold", glow: 0.08 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.055, 5, 14), goldMat);
  ring.rotation.x = Math.PI / 2;
  wheel.add(ring);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.05, 0.07), goldMat);
    spoke.rotation.y = (i / 3) * Math.PI;
    wheel.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.12, 8), toon({ color: "gold-deep" }));
  wheel.add(hub);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.16, 16), new THREE.MeshBasicMaterial({ visible: false }));
  wheel.add(grip);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 6), toon({ color: "dusk" }));
  stem.position.y = 0.22;
  lid.add(stem);
  for (const z of [-0.45, 0.45]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.32, 8), toon({ color: "dusk" }));
    hinge.rotation.x = Math.PI / 2;
    hinge.position.set(0.98, 0.3, z);
    group.add(hinge);
  }

  const mast = new THREE.Group();
  mast.position.set(-1.5, 0, 1.05);
  group.add(mast);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.7, 6), toon({ color: mix("starlight", "dusk", 0.3) }));
  pole.position.y = 0.85;
  mast.add(pole);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2, 6), new THREE.MeshBasicMaterial({ visible: false }));
  post.position.y = 1;
  mast.add(post);
  const bulbMat = toon({ color: "gold", glow: 1.2 });
  const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 1), bulbMat);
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
    mound.position.set(Math.cos(angle) * 1.65, -0.08, Math.sin(angle) * 1.65);
    group.add(mound);
  }

  const away = scale(headingTowards(HATCH, SPAWN), -1);
  plant(group, HATCH, cross(normalize(HATCH), away));
  return { group, collar, shaft, pivot, wheel, mast, post, bulb: bulbMat, halo, beam: beam.material as THREE.ShaderMaterial, hingeDir: away };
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

export function buildFlag() {
  const cloth = clothTexture();
  const make = () => {
    const group = new THREE.Group();
    const sway = new THREE.Group();
    group.add(sway);
    const poleMat = toon({ color: mix("starlight", "dusk", 0.15) });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.4, 6), poleMat);
    pole.position.y = 1.2 - 0.25;
    sway.add(pole);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 5), poleMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0.5, 2.1, 0);
    sway.add(bar);
    const geo = new THREE.PlaneGeometry(1, 0.66, 8, 3);
    const p = geo.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 7) * 0.05 * (p.getX(i) + 0.5));
    geo.computeVertexNormals();
    const flag = new THREE.Mesh(geo, toon({ map: cloth.texture, side: THREE.DoubleSide }));
    flag.position.set(0.5, 2.1 - 0.33, 0);
    sway.add(flag);
    const knob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), toon({ color: "gold", glow: 0.2 }));
    knob.position.y = 2.17;
    sway.add(knob);
    return { group, sway };
  };
  return { planted: make(), held: make(), cloth };
}

export function buildPad(toward: THREE.Vector3) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(lathe([[0, 0.12], [1.25, 0.12], [1.5, 0.02], [1.6, -0.3]], 18, mix("dusk", "starlight", 0.2)), toon({ vertexColors: true }));
  group.add(base);
  const ringMat = toon({ color: "turquoise", glow: 0.5 });
  const gap = Math.PI / 4;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 4, 21, Math.PI * 2 - gap), ringMat);
  const piece = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 4, 3, gap), ringMat);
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

