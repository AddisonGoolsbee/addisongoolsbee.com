import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, Points, PointsMaterial, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from "three";
import { hash, stars } from "../../engine/style";

export const TAIL = new Vector3(0.7, 0.5, -0.75).normalize();
const N = 2600;
const LENGTH = 520;

function softDot() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.3, "rgba(255,255,255,0.4)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function buildSky() {
  const group = new Group();
  group.add(stars(1800, 1600, 11));
  const dot = softDot();
  const sun = new Sprite(new SpriteMaterial({ map: dot, color: "#fff5dc", blending: AdditiveBlending, depthWrite: false }));
  sun.scale.setScalar(160);
  sun.position.copy(TAIL).multiplyScalar(-1400);
  group.add(sun);
  const tail = buildTail(dot);
  group.add(tail.group);
  return { group, boost: tail.boost, update: tail.update };
}

export function buildTail(dot = softDot()) {
  const group = new Group();
  const origin = new Vector3(0, -6, -3);
  const side = new Vector3().crossVectors(TAIL, new Vector3(0, 1, 0)).normalize();
  const lift = new Vector3().crossVectors(side, TAIL).normalize();
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const age = new Float32Array(N);
  const spread = new Float32Array(N * 2);
  const blue = new Color("#a8f0dd");
  const white = new Color("#e8edff");
  const c = new Color();
  for (let i = 0; i < N; i++) {
    age[i] = hash(i, 1, 4);
    spread[i * 2] = hash(i, 2, 4) * Math.PI * 2;
    spread[i * 2 + 1] = Math.sqrt(hash(i, 3, 4));
    c.copy(white).lerp(blue, hash(i, 5, 4));
    col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("color", new BufferAttribute(col, 3));
  const material = new PointsMaterial({ size: 10, map: dot, vertexColors: true, transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false, sizeAttenuation: true });
  const tail = new Points(g, material);
  tail.frustumCulled = false;
  group.add(tail);
  const coma = new Sprite(new SpriteMaterial({ map: dot, color: "#a8f0dd", transparent: true, opacity: 0.25, blending: AdditiveBlending, depthWrite: false }));
  coma.scale.setScalar(140);
  coma.position.copy(origin).addScaledVector(TAIL, 150);
  group.add(coma);

  const p = new Vector3();
  let boost = 0;
  const place = (i: number) => {
    const a = age[i];
    const d = 150 + a * LENGTH;
    const r = (14 + a * 110) * spread[i * 2 + 1];
    const th = spread[i * 2] + a * 1.5;
    p.copy(origin).addScaledVector(TAIL, d).addScaledVector(side, Math.cos(th) * r).addScaledVector(lift, Math.sin(th) * r * 0.6);
    pos.set([p.x, p.y, p.z], i * 3);
  };
  for (let i = 0; i < N; i++) place(i);
  return {
    group,
    boost() {
      boost = 1;
    },
    update(dt: number, reduced: boolean) {
      boost = Math.max(0, boost - dt * 0.08);
      material.opacity = 0.3 + boost * 0.5;
      material.color.setRGB(1, 1 - boost * 0.25, 1 - boost * 0.5);
      if (reduced) return;
      for (let i = 0; i < N; i++) {
        age[i] += dt * (0.012 + boost * 0.02);
        if (age[i] > 1) age[i] -= 1;
        place(i);
      }
      g.attributes.position.needsUpdate = true;
    },
  };
}
