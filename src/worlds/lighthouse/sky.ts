import { AdditiveBlending, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Group, Points, PointsMaterial, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from "three";
import { hash } from "../../engine/style";

export const GALAXY_BEARING = (-59 * Math.PI) / 180;

export function buildSky() {
  const group = new Group();
  const center = new Vector3(Math.sin(GALAXY_BEARING) * 900, -70, Math.cos(GALAXY_BEARING) * 900);
  const tilt = new Vector3(0.12, 1, -0.08).normalize();
  const u = new Vector3().crossVectors(tilt, new Vector3(0, 0, 1)).normalize();
  const v = new Vector3().crossVectors(tilt, u).normalize();
  const pos: number[] = [];
  const col: number[] = [];
  const warm = new Color("#ffe2a8");
  const cool = new Color("#a8c4ff");
  const pink = new Color("#ff9ad0");
  const c = new Color();
  const N = 9000;
  for (let i = 0; i < N; i++) {
    const arm = i % 3;
    const t = Math.pow(hash(i, 1, 7), 0.6);
    const r = 40 + t * 820;
    const a = arm * ((Math.PI * 2) / 3) + t * 5.2 + (hash(i, 2, 7) - 0.5) * (0.5 + t * 0.4);
    const h = (hash(i, 3, 7) - 0.5) * (60 - t * 40);
    const p = center.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r).addScaledVector(tilt, h);
    pos.push(p.x, p.y, p.z);
    c.copy(cool).lerp(warm, 1 - t).lerp(pink, hash(i, 4, 7) > 0.93 ? 0.6 : 0);
    const k = 0.45 + 0.55 * hash(i, 5, 7);
    col.push(c.r * k, c.g * k, c.b * k);
  }
  for (let i = 0; i < 900; i++) {
    const az = GALAXY_BEARING + (hash(i, 8, 1) - 0.5) * Math.PI * 1.15;
    const el = (hash(i, 9, 1) - 0.5) * Math.PI * 0.9;
    const d = 1300;
    pos.push(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    const k = 0.3 + 0.7 * hash(i, 10, 1);
    col.push(0.9 * k, 0.93 * k, k);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  const stars = new Points(g, new PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false }));
  group.add(stars);

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g2 = canvas.getContext("2d")!;
  const grad = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g2.fillStyle = grad;
  g2.fillRect(0, 0, 64, 64);
  const soft = new CanvasTexture(canvas);
  soft.colorSpace = SRGBColorSpace;
  const glow = (size: number, color: string, opacity: number, at: Vector3) => {
    const sprite = new Sprite(new SpriteMaterial({ map: soft, color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false }));
    sprite.scale.setScalar(size);
    sprite.position.copy(at);
    group.add(sprite);
  };
  glow(900, "#a26bff", 0.22, center);
  glow(520, "#ffd98a", 0.4, center);
  glow(180, "#fff5dc", 0.7, center);
  for (let i = 0; i < 22; i++) {
    const arm = i % 3;
    const t = 0.15 + hash(i, 11, 3) * 0.8;
    const a = arm * ((Math.PI * 2) / 3) + t * 5.2;
    const r = 40 + t * 820;
    const p = center.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r);
    glow(160 + hash(i, 12, 3) * 220, i % 4 ? "#7fa8ff" : "#ff9ad0", 0.12 + hash(i, 13, 3) * 0.1, p);
  }
  glow(60, "#a8c4ff", 0.18, new Vector3(Math.sin(2.0) * 1200, 160, Math.cos(2.0) * 1200));
  glow(40, "#ff9ad0", 0.14, new Vector3(Math.sin(2.9) * 1200, -90, Math.cos(2.9) * 1200));
  return group;
}
