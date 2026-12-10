import * as THREE from "three";
import type { ArcadeMeta } from "../types";
import { createAttract, type ScreenMode } from "./attract";
import { marqueeTexture } from "./textures";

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

export const SCREEN = { width: 0.64, height: 0.52, tilt: Math.atan2(0.12, 0.7) };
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

export interface Kit {
  glow: THREE.Texture;
  dot: THREE.Texture;
}

export function buildCabinet(meta: ArcadeMeta, kit: Kit) {
  const group = new THREE.Group();
  const accent = new THREE.Color(meta.accent);

  const body = new THREE.Mesh(
    extrude(BODY, BODY_W),
    new THREE.MeshLambertMaterial({ color: tint("#0f1226", meta.accent, 0.08), flatShading: true }),
  );
  group.add(body);

  const sideMat = new THREE.MeshLambertMaterial({ color: tint(meta.accent, "#05070f", 0.74), flatShading: true });
  const edgeGeo = new THREE.EdgesGeometry(extrude(SIDE, SIDE_W), 25);
  const edgeMat = new THREE.LineBasicMaterial({ color: accent });
  const sideGeo = extrude(SIDE, SIDE_W);
  const artGeo = new THREE.ShapeGeometry(shape(ART));
  artGeo.rotateY(-Math.PI / 2);
  const artMat = new THREE.MeshBasicMaterial({ color: accent, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
  const panels = [-1, 1].map((s) => {
    const panel = new THREE.Group();
    const side = new THREE.Mesh(sideGeo, sideMat);
    side.position.x = s * (BODY_W + SIDE_W) * 0.5;
    const edges = new THREE.LineSegments(edgeGeo, edgeMat);
    edges.raycast = () => undefined;
    side.add(edges);
    const art = new THREE.Mesh(artGeo, artMat);
    art.position.x = s * (BODY_W / 2 + SIDE_W + 0.003);
    panel.add(side, art);
    group.add(panel);
    return panel;
  });

  const attract = createAttract(meta);
  const screenMat = new THREE.MeshBasicMaterial({ map: attract.texture, toneMapped: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.width, SCREEN.height), screenMat);
  screen.position.copy(SCREEN_CENTER).addScaledVector(SCREEN_NORMAL, 0.004);
  screen.rotation.x = -SCREEN.tilt;
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.width + 0.06, SCREEN.height + 0.06), new THREE.MeshBasicMaterial({ color: "#020308" }));
  bezel.position.copy(SCREEN_CENTER).addScaledVector(SCREEN_NORMAL, 0.002);
  bezel.rotation.x = -SCREEN.tilt;
  const strip = new THREE.Mesh(new THREE.BoxGeometry(BODY_W, 0.025, 0.02), new THREE.MeshBasicMaterial({ color: accent }));
  strip.position.set(0, 0.04, 0.33);
  group.add(bezel, screen, strip);

  const marqueeTex = marqueeTexture(meta.title, meta.tagline, meta.accent);
  const marqueeMat = new THREE.MeshBasicMaterial({ map: marqueeTex, toneMapped: false });
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.28), marqueeMat);
  marquee.position.set(0, 2.01, 0.236);
  marquee.rotation.x = 0.066;
  group.add(marquee);

  const bulbPositions: number[] = [];
  for (let i = 0; i < 9; i++) {
    const x = -0.36 + (i / 8) * 0.72;
    bulbPositions.push(x, 2.155, 0.25, x, 1.865, 0.232);
  }
  const bulbGeo = new THREE.BufferGeometry();
  bulbGeo.setAttribute("position", new THREE.Float32BufferAttribute(bulbPositions, 3));
  const bulbColors = new Float32Array(bulbPositions.length);
  bulbGeo.setAttribute("color", new THREE.BufferAttribute(bulbColors, 3));
  const bulbs = new THREE.Points(
    bulbGeo,
    new THREE.PointsMaterial({ size: 0.035, map: kit.dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  bulbs.raycast = () => undefined;
  group.add(bulbs);

  const panelMat = new THREE.MeshLambertMaterial({ color: "#0c0f22", flatShading: true });
  const stick = new THREE.Group();
  stick.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.012, 8), panelMat));
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.08, 6), panelMat);
  shaft.position.y = 0.04;
  const knob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.03, 0), new THREE.MeshLambertMaterial({ color: accent, flatShading: true }));
  knob.position.y = 0.09;
  stick.add(shaft, knob);
  stick.position.set(-0.19, 1.052, 0.38);
  stick.rotation.x = 0.26;
  group.add(stick);
  const buttonGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.02, 10);
  const buttonColors = [meta.accent, "#ffcf3f", "#e8edff"];
  buttonColors.forEach((color, i) => {
    const button = new THREE.Mesh(buttonGeo, new THREE.MeshBasicMaterial({ color }));
    button.position.set(0.0 + i * 0.09, 1.058 - i * 0.004, 0.36 - i * 0.012);
    button.rotation.x = 0.26;
    group.add(button);
  });

  const coin = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.3), new THREE.MeshLambertMaterial({ color: "#0c0f22" }));
  coin.position.set(0, 0.5, 0.322);
  const slotMat = new THREE.MeshBasicMaterial({ color: "#ff6b3d" });
  const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.02), slotMat);
  slot.position.set(0, 0.58, 0.324);
  group.add(slot);
  group.add(coin);
  const recess = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.05), new THREE.MeshBasicMaterial({ color: "#010205" }));
  recess.position.set(0, RETURN.y - 0.025, 0.3235);
  const glint = new THREE.Mesh(new THREE.CircleGeometry(0.012, 10), new THREE.MeshBasicMaterial({ color: "#d8dde8" }));
  glint.position.set(0.018, RETURN.y - 0.036, 0.3238);
  glint.visible = false;
  const flap = new THREE.Group();
  flap.position.set(0, RETURN.y, RETURN.z);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.054, 0.008), new THREE.MeshLambertMaterial({ color: "#3a4160", flatShading: true }));
  lid.position.y = -0.027;
  flap.add(lid);
  group.add(recess, glint, flap);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: kit.glow, color: accent, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }),
  );
  halo.position.set(0, 2.02, 0.42);
  halo.scale.set(1.6, 0.75, 1);
  const spill = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: kit.glow, color: accent, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.25 }),
  );
  spill.position.copy(SCREEN_CENTER).addScaledVector(SCREEN_NORMAL, 0.1);
  spill.scale.set(1.3, 1.1, 1);
  halo.raycast = spill.raycast = () => undefined;
  group.add(halo, spill);

  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2),
    new THREE.MeshBasicMaterial({ map: kit.glow, color: accent, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4 }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.012, 0.75);

  let lastDraw = -1;
  return {
    group,
    pool,
    screenCenter: SCREEN_CENTER,
    screenNormal: SCREEN_NORMAL,
    panels,
    flap,
    glint,
    setShowcase: attract.setShowcase,
    glitch: attract.glitch,
    glitching: attract.glitching,
    update(time: number, mode: ScreenMode, best: number | null, enter: number, focus: number, fps: number, near: number) {
      if (time - lastDraw >= 1 / fps || mode === "enter") {
        attract.draw(time, mode, best, enter);
        lastDraw = time;
      }
      const flicker = 0.9 + 0.1 * Math.sin(time * 13 + meta.id.length);
      (halo.material as THREE.SpriteMaterial).opacity = (0.3 + focus * 0.35) * flicker * (1 - near);
      (spill.material as THREE.SpriteMaterial).opacity = (0.14 + focus * 0.16) * flicker * (1 - near);
      (pool.material as THREE.MeshBasicMaterial).opacity = (0.28 + focus * 0.32) * flicker;
      const step = Math.floor(time * (focus > 0.5 ? 10 : 5));
      for (let i = 0; i < bulbColors.length / 3; i++) {
        const lit = (Math.floor(i / 2) + step) % 3 === 0;
        const k = lit ? 1 : 0.18;
        bulbColors[i * 3] = (lit ? 1 : accent.r) * k;
        bulbColors[i * 3 + 1] = (lit ? 0.95 : accent.g) * k;
        bulbColors[i * 3 + 2] = (lit ? 0.85 : accent.b) * k;
      }
      bulbGeo.attributes.color.needsUpdate = true;
    },
  };
}

export type Cabinet = ReturnType<typeof buildCabinet>;
