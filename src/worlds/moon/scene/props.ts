import * as THREE from "three";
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
varying float vH;
varying float vDepth;
void main() {
  float fade = pow(1.0 - vH, 1.6) * clamp((vDepth - 3.0) / 14.0, 0.0, 1.0);
  float ripple = 0.75 + 0.25 * sin(vH * 60.0 - uTime * 3.0) * uPulse;
  gl_FragColor = vec4(uColor, fade * ripple * 0.5 * uStrength);
}`;

export function buildBeam(height: number, color = "#ffe39a") {
  const material = new THREE.ShaderMaterial({
    vertexShader: BEAM_VERT,
    fragmentShader: BEAM_FRAG,
    uniforms: { uTime: { value: 0 }, uPulse: { value: 1 }, uStrength: { value: 1 }, uColor: { value: new THREE.Color(color) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.25, height, 10, 1, true), material);
  beam.position.y = height / 2;
  return beam;
}

export function buildHatch() {
  const group = new THREE.Group();
  const steel = mix("dusk", "ink", 0.15);
  const collar = new THREE.Mesh(
    lathe(
      [
        [0.96, -0.6],
        [0.96, 0.22],
        [1.08, 0.3],
        [1.32, 0.28],
        [1.55, -0.12],
        [1.85, -0.45],
      ],
      16,
      steel,
    ),
    toon({ vertexColors: true, side: THREE.DoubleSide }),
  );
  group.add(collar);
  const apron = new THREE.Mesh(lathe([[2.2, -0.4], [0.96, -0.4]], 16, shade("paper-dim", 0.9)), toon({ vertexColors: true, side: THREE.DoubleSide }));
  group.add(apron);

  const depth = 16;
  const shaftGeo = new THREE.CylinderGeometry(0.96, 0.96, depth, 16, 6, true);
  const sp = shaftGeo.getAttribute("position");
  const shaftColors = new Float32Array(sp.count * 3);
  const top = shade("dusk", 1.1);
  for (let i = 0; i < sp.count; i++) {
    const k = Math.pow((sp.getY(i) + depth / 2) / depth, 3.5);
    shaftColors.set([top[0] * k, top[1] * k, top[2] * k], i * 3);
  }
  shaftGeo.setAttribute("color", new THREE.BufferAttribute(shaftColors, 3));
  const shaft = new THREE.Mesh(shaftGeo, toon({ vertexColors: true, lit: false, side: THREE.BackSide }));
  shaft.position.y = 0.2 - depth / 2;
  group.add(shaft);

  const rungGeo = new THREE.BoxGeometry(0.06, 0.06, 0.55);
  for (let i = 0; i < 14; i++) {
    const k = Math.pow(1 - i / 14, 2.5);
    const rung = new THREE.Mesh(rungGeo, toon({ color: shade("gold", 0.25 + 0.75 * k), lit: false, glow: 0 }));
    rung.position.set(0.86, -0.15 - i * 0.42, 0);
    group.add(rung);
  }
  const deep = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialTexture([
        [0, "rgba(255,220,140,0.9)"],
        [1, "rgba(255,207,63,0)"],
      ]),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.5,
    }),
  );
  deep.scale.setScalar(1.6);
  deep.position.y = -depth + 1.2;
  group.add(deep);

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
  return { group, collar, shaft, pivot, wheel, bulb: bulbMat, halo, beam: beam.material as THREE.ShaderMaterial, hingeDir: away };
}

function clothTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = palette.turquoise;
  ctx.fillRect(0, 0, 384, 256);
  ctx.fillStyle = palette.moonlit;
  ctx.beginPath();
  ctx.arc(150, 128, 70, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.turquoise;
  ctx.beginPath();
  ctx.arc(182, 108, 64, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.gold;
  ctx.beginPath();
  ctx.arc(262, 78, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = "600 64px Fredoka";
  ctx.fillStyle = palette.moonlit;
  ctx.textAlign = "center";
  ctx.fillText("AG", 285, 205);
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

export function buildPad() {
  const group = new THREE.Group();
  const base = new THREE.Mesh(lathe([[0, 0.12], [1.25, 0.12], [1.5, 0.02], [1.6, -0.3]], 18, mix("dusk", "starlight", 0.2)), toon({ vertexColors: true }));
  group.add(base);
  const ringMat = toon({ color: "gold", glow: 0.5 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 4, 24), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.16;
  group.add(ring);
  const spring = new THREE.Group();
  group.add(spring);
  const chevronMat = toon({ color: "gold", glow: 0.7 });
  const chevron = new THREE.Shape();
  chevron.moveTo(-0.32, 0);
  chevron.lineTo(0, 0.28);
  chevron.lineTo(0.32, 0);
  chevron.lineTo(0.32, -0.12);
  chevron.lineTo(0, 0.16);
  chevron.lineTo(-0.32, -0.12);
  const chevronGeo = new THREE.ShapeGeometry(chevron);
  const chevrons = [0, 1, 2].map((i) => {
    const c = new THREE.Mesh(chevronGeo, chevronMat);
    c.position.y = 0.5 + i * 0.42;
    spring.add(c);
    const back = c.clone();
    back.rotation.y = Math.PI / 2;
    spring.add(back);
    return [c, back];
  });
  const beam = buildBeam(6);
  beam.scale.set(1.9, 1, 1.9);
  group.add(beam);
  return { group, base, ring: ringMat, chevrons: chevrons.flat(), spring, beam: beam.material as THREE.ShaderMaterial };
}

export function jugGeometry() {
  const profile: [number, number][] = [
    [0, 0],
    [0.24, 0],
    [0.27, 0.03],
    [0.27, 0.2],
    [0.25, 0.22],
    [0.27, 0.25],
    [0.27, 0.4],
    [0.22, 0.47],
    [0.08, 0.5],
    [0.07, 0.56],
    [0.085, 0.58],
    [0.085, 0.62],
    [0, 0.62],
  ];
  return new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x * 1.7, y * 1.7)),
    10,
  ).toNonIndexed();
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
    ctx.font = "italic 600 44px Nunito";
    ctx.fillText("Untitled (Jugs)", 256, 92);
    ctx.font = "500 30px Nunito";
    ctx.fillText("Addison Goolsbee", 256, 146);
    ctx.fillStyle = palette.muted;
    ctx.font = "500 24px Nunito";
    ctx.fillText("five gallon water jugs, far side", 256, 196);
  };
  draw();
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.NoColorSpace;
  return { texture: t, redraw: () => (draw(), (t.needsUpdate = true)) };
}

