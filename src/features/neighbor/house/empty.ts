import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { color, toon } from "../../../engine/style";
import { at, DEG, EVIDENCE, SAMPLER } from "./layout";
import { PHOTO_SPOTS } from "./evidence";
import { onInnerWall } from "./room";
import { HUSH } from "../postcard";
import { canvasTexture, ink } from "./text";

function marks() {
  const out: { angle: number; y: number; w: number; h: number; tilt: number }[] = [];
  const a = EVIDENCE.angle;
  const base = at(a, 6.84, 0);
  for (const s of PHOTO_SPOTS) {
    const h = s.w * 0.75 + 0.1;
    const x = base.x - Math.cos(a) * s.x;
    const z = base.z + Math.sin(a) * s.x;
    out.push({ angle: Math.atan2(x, z), y: EVIDENCE.height + s.y, w: s.w + 0.05, h, tilt: s.tilt });
  }
  out.push({ angle: SAMPLER.angle, y: SAMPLER.height, w: 0.9, h: 0.7, tilt: 0 });
  out.push({ angle: 26 * DEG, y: 1.5, w: 0.38, h: 0.47, tilt: 0 });
  out.push({ angle: -24 * DEG, y: 1.7, w: 0.7, h: 0.1, tilt: 0 });
  return out;
}

function view() {
  return canvasTexture(
    256,
    512,
    (g) => {
      const sky = g.createLinearGradient(0, 0, 0, 340);
      sky.addColorStop(0, ink("abyss"));
      sky.addColorStop(1, ink("night"));
      g.fillStyle = sky;
      g.fillRect(0, 0, 256, 512);
      g.fillStyle = ink("starlight");
      for (let i = 0; i < 40; i++) {
        const s = Math.sin(i * 91.7) * 4375.5;
        const t = Math.sin(i * 37.3 + 4) * 9173.1;
        g.globalAlpha = 0.35 + 0.5 * ((i * 7) % 5) / 5;
        g.fillRect((s - Math.floor(s)) * 256, (t - Math.floor(t)) * 320, 2, 2);
      }
      g.globalAlpha = 1;
      g.strokeStyle = ink(HUSH.ring as "seafoam");
      g.lineWidth = 22;
      g.beginPath();
      g.ellipse(128, 420, 330, 260, -0.25, Math.PI * 1.08, Math.PI * 1.62);
      g.stroke();
      g.fillStyle = ink("moonlit");
      g.beginPath();
      g.arc(196, 92, 18, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = HUSH.ground;
      g.beginPath();
      g.moveTo(0, 352);
      for (let x = 0; x <= 256; x += 32) g.lineTo(x, 344 + 10 * Math.sin(x * 0.07));
      g.lineTo(256, 512);
      g.lineTo(0, 512);
      g.fill();
      g.fillStyle = HUSH["ground-lo"];
      g.fillRect(0, 430, 256, 82);
    },
    false,
  );
}

export function createEmpty() {
  const group = new Group();
  group.name = "moved-out";
  const pale = toon(color("moonlit-hi").lerp(color("paper-dim"), 0.12));
  const dot = new MeshBasicMaterial({ color: color("muted") });
  for (const m of marks()) {
    const p = onInnerWall("empty", m.angle, 0.004);
    const mesh = new Mesh(new PlaneGeometry(m.w, m.h), pale);
    mesh.position.set(p.x, m.y, p.z);
    mesh.rotation.set(0, p.yaw, m.tilt, "YXZ");
    const hole = new Mesh(new PlaneGeometry(0.014, 0.014), dot);
    hole.position.set(0, m.h / 2 - 0.03, 0.002);
    mesh.add(hole);
    group.add(mesh);
  }
  const back = new Mesh(new PlaneGeometry(1.1, 2.2), new MeshBasicMaterial({ map: view().texture, side: DoubleSide }));
  back.name = "far-view";
  back.position.set(0, 1.05, -7.2);
  group.add(back);
  return group;
}
