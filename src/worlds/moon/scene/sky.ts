import * as THREE from "three";
import { palette } from "../../../palette";
import { CARD_DIR, CARD_DISTANCE, CARD_HEIGHT, CARD_WIDTH } from "../terrain";
import { mulberry32 } from "../vec";
import { cardTexture, type CardShape } from "./card";
import { buildCardBack } from "./loft";
import { radialTexture } from "./look";

const STAR_VERT = `
attribute float aSize;
attribute vec3 aColor;
attribute float aPhase;
uniform float uTime;
uniform float uScale;
uniform float uTwinkle;
varying vec3 vColor;
varying float vAlpha;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vAlpha = 1.0 - uTwinkle * step(0.86, fract(aPhase * 7.13)) * (0.5 + 0.5 * sin(uTime * (1.2 + aPhase * 2.0) + aPhase * 40.0));
  gl_PointSize = aSize * uScale;
  vColor = aColor;
}`;

const STAR_FRAG = `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.1, d);
  gl_FragColor = vec4(vColor, a * vAlpha);
}`;

function stars(count: number) {
  const random = mulberry32(0x5eed5);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const tones = [palette.starlight, palette.starlight, palette.starlight, "#fff0d4", "#c4d4ff"].map((c) => new THREE.Color(c));
  const band = new THREE.Vector3(0.3, 0.85, -0.4).normalize();
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    v.set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
    if (random() < 0.4) v.addScaledVector(band, -v.dot(band) * (0.85 + random() * 0.15));
    v.normalize().multiplyScalar(900);
    positions.set([v.x, v.y, v.z], i * 3);
    const r = random();
    const c = tones[Math.floor(random() * tones.length)];
    const bright = 0.35 + random() * 0.45 + r ** 3 * 0.4;
    colors.set([c.r * bright, c.g * bright, c.b * bright], i * 3);
    sizes[i] = 1.4 + r ** 6 * 5;
    phases[i] = random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  const material = new THREE.ShaderMaterial({
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    uniforms: { uTime: { value: 0 }, uScale: { value: 1 }, uTwinkle: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(geometry, material);
}

function sprite(texture: THREE.Texture, color: string, opacity: number, size: number, at: THREE.Vector3) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  s.scale.setScalar(size);
  s.position.copy(at);
  return s;
}

export function buildSky(reducedMotion: boolean, shape: CardShape) {
  const far = new THREE.Group();
  const field = stars(1700);
  field.material.uniforms.uTwinkle.value = reducedMotion ? 0 : 1;
  far.add(field);
  const soft = radialTexture([
    [0, "rgba(255,255,255,1)"],
    [0.35, "rgba(255,255,255,0.45)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  far.add(sprite(soft, palette.portal, 0.16, 900, new THREE.Vector3(-420, 380, -520)));
  far.add(sprite(soft, "#11968c", 0.15, 800, new THREE.Vector3(560, -200, 380)));
  far.add(sprite(soft, "#6f8cff", 0.07, 1100, new THREE.Vector3(200, 600, 300)));
  far.renderOrder = -10;

  const card = new THREE.Group();
  const { texture, redraw } = cardTexture(shape);
  const width = CARD_WIDTH[shape];
  const height = CARD_HEIGHT[shape];
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, alphaTest: 0.5 }));
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 1.7, height * 2),
    new THREE.MeshBasicMaterial({ map: soft, color: "#96aaff", opacity: 0.22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  glow.position.z = -2;
  const back = buildCardBack(shape);
  card.add(glow, face, back.group);
  const blink = radialTexture([
    [0, "rgba(255,255,255,1)"],
    [0.2, "rgba(255,240,190,0.8)"],
    [1, "rgba(255,207,63,0)"],
  ]);
  const lights = [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ].map(([x, y]) => {
    const s = sprite(blink, palette.gold, 1, 9, new THREE.Vector3((x * width) / 2 + x * 3, (y * height) / 2 + y * 3, 1));
    card.add(s);
    return s;
  });
  card.position.set(CARD_DIR[0] * CARD_DISTANCE, CARD_DIR[1] * CARD_DISTANCE, CARD_DIR[2] * CARD_DISTANCE);
  card.lookAt(0, 0, 0);
  const rest = card.quaternion.clone();
  const sway = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const eye = new THREE.Vector3();
  let marquee = false;

  return {
    far,
    card,
    cardSize: { width, height },
    redraw,
    marquee(on: boolean) {
      marquee = on;
    },
    update(time: number, camera: THREE.PerspectiveCamera, pixelScale: number, swing = 1) {
      far.position.copy(camera.position);
      const behind = card.worldToLocal(eye.copy(camera.position)).z < 0;
      back.group.visible = behind;
      glow.visible = !behind;
      back.light.marquee.value += ((marquee ? 1 : 0) - back.light.marquee.value) * 0.05;
      field.material.uniforms.uTime.value = time;
      field.material.uniforms.uScale.value = pixelScale;
      if (!reducedMotion) {
        euler.set(Math.sin(time * 0.21) * 0.03 * swing, Math.sin(time * 0.17 + 1) * 0.04 * swing, Math.sin(time * 0.13) * 0.02 * swing);
        card.quaternion.copy(rest).multiply(sway.setFromEuler(euler));
      }
      card.updateMatrixWorld();
      back.light.toCard.copy(card.matrixWorld).invert();
      lights.forEach((l, i) => {
        const on = reducedMotion || marquee ? 1 : Math.max(0, Math.sin(time * 2.2 - i * 0.9)) ** 8;
        (l.material as THREE.SpriteMaterial).opacity = 0.15 + 0.85 * on;
        l.scale.setScalar(marquee ? 13 : 9);
      });
    },
  };
}
