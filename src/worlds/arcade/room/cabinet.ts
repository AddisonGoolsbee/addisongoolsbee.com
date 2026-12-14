import * as THREE from "three";
import { lathe } from "../../../engine/style/shapes";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { palette } from "../../../palette";
import type { ArcadeMeta } from "../types";
import { createAttract, type ScreenMode } from "./attract";
import { lockTagTexture, marqueeTexture } from "./textures";

type P = [number, number];

const BODY: P[] = [
  [-0.42, 0], [0.32, 0], [0.32, 0.86], [0.5, 0.96], [0.5, 1.02], [0.2, 1.1], [0.08, 1.8],
  [0.22, 1.86], [0.24, 2.16], [0.14, 2.22], [-0.42, 2.22],
];
const SIDE: P[] = [
  [-0.44, 0], [0.34, 0], [0.34, 0.86], [0.53, 0.955], [0.53, 1.035], [0.3, 1.12], [0.27, 1.86],
  [0.27, 2.19], [0.16, 2.27], [-0.44, 2.27],
];
const ART: P[] = [[-0.36, 0.08], [-0.1, 0.08], [0.3, 1.0], [0.24, 1.9], [0.08, 1.9], [0.1, 1.05]];
const BODY_W = 0.76;
const SIDE_W = 0.05;

export const SCREEN = { width: 0.64, height: 0.48, tilt: Math.atan2(0.12, 0.7) };
const SCREEN_CENTER = new THREE.Vector3(0, 1.45, 0.14);
const SCREEN_NORMAL = new THREE.Vector3(0, Math.sin(SCREEN.tilt), Math.cos(SCREEN.tilt));
export const RETURN = { y: 0.3, z: 0.33 };
export const CABINET_SIZE: [number, number, number] = [0.86, 2.27, 0.97];
export const CABINET_CENTER: [number, number, number] = [0, 1.135, 0.045];

const shape = (points: P[]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));

function extrude(points: P[], width: number) {
  const geo = new THREE.ExtrudeGeometry(shape(points), { depth: width, bevelEnabled: false });
  geo.rotateY(-Math.PI / 2);
  geo.translate(width / 2, 0, 0);
  return geo;
}

const tint = (a: string, b: string, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k);
const at = (x: number, y: number, z: number, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(1, 1, 1));

const bulbClock = { value: 0 };
export const tickBulbs = (time: number) => (bulbClock.value = time);

function bulbMaterial(dot: THREE.Texture) {
  const rate = { value: 5 };
  const material = new THREE.PointsMaterial({ size: 0.035, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = bulbClock;
    shader.uniforms.rate = rate;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float order;\nuniform float time;\nuniform float rate;")
      .replace(
        "#include <color_vertex>",
        "#include <color_vertex>\nfloat lit = step(mod(floor(order / 2.0) + floor(time * rate), 3.0), 0.5);\nvColor.rgb = mix(vColor.rgb * 0.18, vec3(1.0, 0.95, 0.85), lit);",
      );
  };
  material.customProgramCacheKey = () => "arcade-bulbs";
  return { material, rate };
}

function drape() {
  const [w, h] = CABINET_SIZE;
  const back = -0.49;
  const front = (u: number) => (u > 0.45 ? 0.33 + (0.6 - 0.33) * ((1 - u) / 0.55) : 0.6);
  const g = new THREE.BoxGeometry(w + 0.1, h + 0.05, 1, 8, 14, 8).translate(0, (h + 0.05) / 2, 0.5);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const u = v.y / (h + 0.05);
    const flare = 1 + 0.08 * (1 - u) ** 3;
    v.z = back + v.z * (front(u) - back);
    const mid = (front(u) + back) / 2;
    const angle = Math.atan2(v.z - mid, v.x);
    const fold = 0.04 * Math.sin(angle * 9 + u * 3) * (1.15 - u) ** 2;
    const r = Math.hypot(v.x, v.z - mid) || 1;
    v.x = v.x * flare + (v.x / r) * fold;
    v.z = mid + (v.z - mid) * flare + ((v.z - mid) / r) * fold;
    if (u > 0.99) v.y -= 0.05 * (v.x / (w / 2)) ** 2;
    if (u < 0.01) v.y += 0.03 * (1 + Math.sin(angle * 5));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function padlock() {
  const gold = new THREE.MeshBasicMaterial({ color: palette.gold });
  const ink = new THREE.MeshBasicMaterial({ color: palette.ink });
  const group = new THREE.Group();
  group.name = "lock";
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.05), gold);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.14, 0.04), ink);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.014, 6, 14, Math.PI), ink);
  shackle.position.y = 0.06;
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.016, 10), ink);
  hole.position.set(0, 0.008, 0.026);
  const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.03), ink);
  slit.position.set(0, -0.016, 0.026);
  const string = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.1, 0.006), ink);
  string.position.set(0, -0.11, 0.01);
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36), new THREE.MeshBasicMaterial({ map: lockTagTexture(), toneMapped: false }));
  tag.position.set(0.2, -0.34, 0.02);
  tag.rotation.z = -0.06;
  group.add(rim, body, shackle, hole, slit, string, tag);
  group.position.set(-0.17, 1.72, 0.64);
  group.rotation.x = -0.12;
  group.scale.setScalar(1.2);
  return group;
}

const LIT = ["screen", "marquee", "bulbs", "halo", "spill"];
const smooth = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

export function cabinetParts() {
  const plain = (geo: THREE.BufferGeometry) => {
    const flat = geo.index ? geo.toNonIndexed() : geo;
    flat.deleteAttribute("uv");
    return flat;
  };
  const side = extrude(SIDE, SIDE_W);
  const art = new THREE.ShapeGeometry(shape(ART)).rotateY(-Math.PI / 2);
  const bulbs: number[] = [];
  for (let i = 0; i < 9; i++) {
    const x = -0.36 + (i / 8) * 0.72;
    bulbs.push(x, 2.155, 0.25, x, 1.865, 0.232);
  }
  return {
    body: plain(extrude(BODY, BODY_W)),
    side: plain(side),
    edges: new THREE.EdgesGeometry(side, 25),
    art: plain(art),
    screen: new THREE.PlaneGeometry(SCREEN.width, SCREEN.height),
    bezel: plain(new THREE.PlaneGeometry(SCREEN.width + 0.06, SCREEN.height + 0.06)),
    strip: plain(new THREE.BoxGeometry(BODY_W, 0.025, 0.02)),
    stickBase: plain(lathe([[0, -0.006], [0.04, -0.006], [0.042, 0], [0.036, 0.006], [0.012, 0.008], [0, 0.008]], 8)),
    shaft: plain(new THREE.CylinderGeometry(0.009, 0.009, 0.08, 6)),
    knob: plain(new THREE.IcosahedronGeometry(0.03, 1)),
    button: plain(lathe([[0, -0.01], [0.024, -0.01], [0.024, 0.006], [0.019, 0.01], [0, 0.011]], 8)),
    buttonRing: plain(lathe([[0.023, -0.004], [0.034, -0.004], [0.034, 0], [0.029, 0.004], [0.023, 0.004]], 8)),
    door: plain(new THREE.PlaneGeometry(0.22, 0.3)),
    slot: plain(new THREE.PlaneGeometry(0.1, 0.02)),
    recess: plain(new THREE.PlaneGeometry(0.08, 0.05)),
    glint: new THREE.CircleGeometry(0.012, 10),
    lid: new THREE.BoxGeometry(0.086, 0.054, 0.008),
    marquee: new THREE.PlaneGeometry(0.74, 0.28),
    pool: new THREE.PlaneGeometry(2.4, 2),
    panel: new THREE.BoxGeometry(SIDE_W + 0.024, 2.29, 0.99),
    bulbs: new THREE.Float32BufferAttribute(bulbs, 3),
    order: new THREE.Float32BufferAttribute(Array.from({ length: bulbs.length / 3 }, (_, i) => i), 1),
    lambert: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    basic: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    lines: new THREE.LineBasicMaterial({ vertexColors: true }),
    lidMat: new THREE.MeshLambertMaterial({ color: "#3a4160", flatShading: true }),
    glintMat: new THREE.MeshBasicMaterial({ color: "#d8dde8" }),
    proxy: new THREE.MeshBasicMaterial({ visible: false }),
    sheet: drape(),
    sheetMat: new THREE.MeshLambertMaterial({ color: "#8f897e", flatShading: true }),
    lock: padlock(),
  };
}

export type Parts = ReturnType<typeof cabinetParts>;

export interface Kit {
  glow: THREE.Texture;
  dot: THREE.Texture;
  parts: Parts;
}

function painted(pieces: [THREE.BufferGeometry, THREE.Color, THREE.Matrix4][]) {
  return mergeGeometries(
    pieces.map(([geo, color, matrix]) => {
      const g = geo.clone().applyMatrix4(matrix);
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
      g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      return g;
    }),
  );
}

export function buildCabinet(meta: ArcadeMeta, kit: Kit, veiled: boolean, strip: boolean) {
  const p = kit.parts;
  const group = new THREE.Group();
  const accent = new THREE.Color(meta.accent);
  const sideColor = tint(meta.accent, "#05070f", 0.74);
  const panelColor = new THREE.Color("#0c0f22");
  const sx = (s: number) => s * (BODY_W + SIDE_W) * 0.5;
  const stick = (x: number, y: number) => at(-0.19, 1.052, 0.38, 0.26).multiply(at(x, y, 0));
  const screenAt = at(0, 0, 0, -SCREEN.tilt).setPosition(SCREEN_CENTER.clone().addScaledVector(SCREEN_NORMAL, 0.002));
  const shell = new THREE.Mesh(
    painted([
      [p.body, tint("#0f1226", meta.accent, 0.08), new THREE.Matrix4()],
      [p.side, sideColor, at(sx(-1), 0, 0)],
      [p.side, sideColor, at(sx(1), 0, 0)],
      [p.stickBase, panelColor, stick(0, 0)],
      [p.shaft, panelColor, stick(0, 0.04)],
      [p.knob, accent, stick(0, 0.09)],
      ...[0, 1, 2].map((i): [THREE.BufferGeometry, THREE.Color, THREE.Matrix4] => [p.buttonRing, panelColor, at(i * 0.09, 1.058 - i * 0.004, 0.36 - i * 0.012, 0.26)]),
      [p.door, panelColor, at(0, 0.5, 0.322)],
    ]),
    p.lambert,
  );
  const art = sideColor.clone().lerp(accent, 0.85);
  const face = new THREE.Mesh(
    painted([
      [p.art, art, at(-(BODY_W / 2 + SIDE_W + 0.003), 0, 0)],
      [p.art, art, at(BODY_W / 2 + SIDE_W + 0.003, 0, 0)],
      [p.bezel, new THREE.Color("#020308"), screenAt],
      [p.strip, accent, at(0, 0.04, 0.33)],
      ...[meta.accent, "#ffcf3f", "#e8edff"].map((c, i): [THREE.BufferGeometry, THREE.Color, THREE.Matrix4] => [p.button, new THREE.Color(c), at(i * 0.09, 1.058 - i * 0.004, 0.36 - i * 0.012, 0.26)]),
      [p.slot, new THREE.Color("#ff6b3d"), at(0, 0.58, 0.324)],
      [p.recess, new THREE.Color("#010205"), at(0, RETURN.y - 0.025, 0.3235)],
    ]),
    p.basic,
  );
  const edgeColors = new Float32Array(p.edges.attributes.position.count * 3);
  for (let i = 0; i < edgeColors.length; i += 3) accent.toArray(edgeColors, i);
  const edgeGeo = p.edges.clone();
  edgeGeo.setAttribute("color", new THREE.BufferAttribute(edgeColors, 3));
  const edges = new THREE.LineSegments(mergeGeometries([edgeGeo.clone().translate(sx(-1), 0, 0), edgeGeo.translate(sx(1), 0, 0)]), p.lines);
  group.add(shell, face, edges);

  const panels = [-1, 1].map((s) => {
    const panel = new THREE.Mesh(p.panel, p.proxy);
    panel.position.set(sx(s), 1.135, 0.045);
    group.add(panel);
    return panel;
  });

  const attract = createAttract(meta, strip);
  const screen = new THREE.Mesh(p.screen, new THREE.MeshBasicMaterial({ map: attract.texture, toneMapped: false }));
  screen.position.copy(SCREEN_CENTER).addScaledVector(SCREEN_NORMAL, 0.004);
  screen.rotation.x = -SCREEN.tilt;
  screen.name = "screen";
  const marquee = new THREE.Mesh(p.marquee, new THREE.MeshBasicMaterial({ map: veiled ? null : marqueeTexture(meta.title, meta.accent), toneMapped: false }));
  marquee.name = "marquee";
  marquee.position.set(0, 2.01, 0.236);
  marquee.rotation.x = 0.066;
  group.add(screen, marquee);

  const bulbGeo = new THREE.BufferGeometry();
  bulbGeo.setAttribute("position", p.bulbs);
  bulbGeo.setAttribute("order", p.order);
  const bulbColors = new Float32Array(p.bulbs.count * 3);
  for (let i = 0; i < bulbColors.length; i += 3) accent.toArray(bulbColors, i);
  bulbGeo.setAttribute("color", new THREE.BufferAttribute(bulbColors, 3));
  const bulb = bulbMaterial(kit.dot);
  const bulbs = new THREE.Points(bulbGeo, bulb.material);
  bulbs.name = "bulbs";
  group.add(bulbs);

  const glint = new THREE.Mesh(p.glint, p.glintMat);
  glint.position.set(0.018, RETURN.y - 0.036, 0.3238);
  glint.visible = false;
  const flap = new THREE.Group();
  flap.position.set(0, RETURN.y, RETURN.z);
  const lid = new THREE.Mesh(p.lid, p.lidMat);
  lid.position.y = -0.027;
  flap.add(lid);
  group.add(glint, flap);

  const glow = (opacity: number) => new THREE.SpriteMaterial({ map: kit.glow, color: accent, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity });
  const halo = new THREE.Sprite(glow(0.5));
  halo.position.set(0, 2.02, 0.42);
  halo.scale.set(1.6, 0.75, 1);
  const spill = new THREE.Sprite(glow(0.25));
  spill.position.copy(SCREEN_CENTER).addScaledVector(SCREEN_NORMAL, 0.1);
  spill.scale.set(1.3, 1.1, 1);
  halo.name = "halo";
  spill.name = "spill";
  const sheet = new THREE.Mesh(p.sheet, p.sheetMat);
  sheet.name = "sheet";
  sheet.visible = veiled;
  const lock = p.lock.clone();
  sheet.add(lock);
  group.add(halo, spill, sheet);
  for (const name of LIT) group.getObjectByName(name)!.visible = !veiled;

  const pool = new THREE.Mesh(
    p.pool,
    new THREE.MeshBasicMaterial({ map: kit.glow, color: accent, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4 }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.012, 0.75);

  const phase = meta.id.length;
  const twins: THREE.Object3D[] = [];
  const each = (name: string, fn: (o: THREE.Object3D) => void) => {
    for (const root of [group, ...twins]) fn(root.getObjectByName(name)!);
  };
  let dark = veiled;
  let covered = veiled;
  let lift = -1;
  let calm = false;
  let party = -Infinity;
  let rattled = -Infinity;
  const rattle = (time: number) => {
    const t = time - rattled;
    const k = Math.max(0, 1 - t / 0.5);
    const shake = Math.sin(t * 60) * 0.04 * k;
    sheet.position.set(0, 0.05 * Math.sin(Math.min(1, t / 0.5) * Math.PI), 0);
    sheet.rotation.set(0, 0, shake);
    lock.rotation.z = shake * 4;
    each("sheet", (o) => {
      o.position.copy(sheet.position);
      o.rotation.copy(sheet.rotation);
    });
    each("lock", (o) => (o.rotation.z = lock.rotation.z));
  };
  const ceremony = (time: number) => {
    const t = time - lift;
    const span = calm ? 0.6 : 1.6;
    if (dark && t >= (calm ? 0 : 0.45)) {
      dark = false;
      marquee.material.map = marqueeTexture(meta.title, meta.accent);
      marquee.material.needsUpdate = true;
      for (const name of LIT) each(name, (o) => (o.visible = true));
      attract.glitch(time + 1.1);
    }
    const e = calm ? 0 : smooth((t - 0.25) / 1.05);
    const shake = calm || t > 0.35 ? 0 : Math.sin(t * 70) * 0.025;
    sheet.position.set(0, 1.8 * e, -0.5 * e);
    sheet.rotation.set(-0.75 * e, 0, shake);
    sheet.scale.set(1 + 0.25 * e, 1 - 0.3 * e, 1 + 0.25 * e);
    lock.scale.setScalar(calm ? 0 : p.lock.scale.x * Math.max(0, 1 - smooth(t / 0.3)) * (1 + 0.3 * Math.sin(Math.min(1, t / 0.3) * Math.PI)));
    (sheet.material as THREE.MeshLambertMaterial).opacity = 1 - smooth((t - span * 0.45) / (span * 0.55));
    if (t >= span) {
      (sheet.material as THREE.Material).dispose();
      sheet.material = p.sheetMat;
      sheet.visible = false;
      covered = false;
      lift = -1;
    }
    each("lock", (o) => o.scale.copy(lock.scale));
    each("sheet", (o) => {
      o.position.copy(sheet.position);
      o.rotation.copy(sheet.rotation);
      o.scale.copy(sheet.scale);
      o.visible = sheet.visible;
      (o as THREE.Mesh).material = sheet.material;
    });
  };
  return {
    group,
    pool,
    screen,
    screenCenter: SCREEN_CENTER,
    screenNormal: SCREEN_NORMAL,
    panels,
    flap,
    glint,
    drawnAt: -Infinity,
    get veiled() {
      return covered;
    },
    get dark() {
      return dark;
    },
    mirror(root: THREE.Object3D) {
      twins.push(root);
    },
    rattle(time: number) {
      if (covered && lift < 0) rattled = time;
    },
    unveil(time: number, reduced: boolean) {
      if (!covered || lift >= 0) return;
      lift = time;
      calm = reduced;
      party = time + 3;
      sheet.material = new THREE.MeshLambertMaterial({ color: p.sheetMat.color, flatShading: true, transparent: true });
    },
    setShowcase: attract.setShowcase,
    glitch: attract.glitch,
    glitching: attract.glitching,
    draw(time: number, mode: ScreenMode, best: number | null, enter: number) {
      attract.draw(time, mode, best, enter);
      this.drawnAt = time;
    },
    animate(time: number, focus: number, near: number) {
      if (lift >= 0) ceremony(time);
      else if (covered && time - rattled < 0.6) rattle(time);
      const flicker = 0.9 + 0.1 * Math.sin(time * 13 + phase);
      halo.material.opacity = (0.3 + focus * 0.35) * flicker * (1 - near);
      spill.material.opacity = (0.14 + focus * 0.16) * flicker * (1 - near);
      (pool.material as THREE.MeshBasicMaterial).opacity = dark ? 0 : (0.28 + focus * 0.32) * flicker;
      bulb.rate.value = time < party ? 18 : focus > 0.5 ? 10 : 5;
    },
  };
}

export type Cabinet = ReturnType<typeof buildCabinet>;
