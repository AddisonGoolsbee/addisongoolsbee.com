import * as THREE from "three";
import { palette } from "../../palette";
import type { Sound } from "./audio";
import { Builder, canvasTexture, color, hash, litMaterial } from "./geo";
import { FREIGHT } from "./freight";
import { CABINET } from "./layout";


const COLS = 12;
const ROWS = 22;

function marqueeTexture() {
  return canvasTexture(512, 128, (g) => {
    const grad = g.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, palette.turquoise);
    grad.addColorStop(0.5, "#1a8a82");
    grad.addColorStop(1, palette.turquoise);
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 128);
    g.font = "600 84px Fredoka, Nunito, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#5c4512";
    g.fillText("ARCADE", 260, 70);
    g.fillStyle = palette.gold;
    g.fillText("ARCADE", 256, 64);
  });
}

export function createCabinet(emit: (s: Sound) => void) {
  const group = new THREE.Group();
  const { w, h, y0, depth, front } = CABINET;
  const body = new Builder();
  const shell = color("#141a30");
  const side = 0.5;
  body.box([-w / 2 - side, 0, -0.1], [-w / 2, 3.25, front], shell);
  body.box([w / 2, 0, -0.1], [w / 2 + side, 3.25, front], shell);
  body.box([-w / 2, y0 + h, -0.1], [w / 2, 3.25, front - 0.2], shell);
  body.box([-w / 2, 0, -0.1], [w / 2, y0, front], shell);
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -w / 2 - side - 0.01 : w / 2 + side;
    const x1 = x0 + 0.01;
    [palette.gold, palette.turquoise, palette.berry].forEach((c, i) =>
      body.box([x0, 0.3 + i * 0.18, -0.05], [x1, 0.38 + i * 0.18, front - 0.05], color(c), { glow: 0.9 }),
    );
    const cx = s * (w / 2 + side / 2);
    body.box([cx - side / 2, 1.0, front], [cx + side / 2, 1.12, front + 0.42], color("#232c4a"));
    body.box([cx - side / 2, 0, front], [cx + side / 2, 1.0, front + 0.3], shell);
    if (s < 0) {
      body.cylinder([cx, 1.12, front + 0.22], 0.025, 0.02, 0.18, 6, color("#c9c9d4"));
      body.cylinder([cx, 1.27, front + 0.22], 0.06, 0.05, 0.08, 8, color(palette.berry), { caps: true, glow: 0.5 });
    } else
      [palette.gold, palette.turquoise, palette.berry].forEach((c, i) =>
        body.cylinder([cx - 0.12 + i * 0.12, 1.12, front + 0.2 - (i % 2) * 0.06], 0.045, 0.045, 0.035, 8, color(c), { caps: true, glow: 0.7 }),
      );
  }
  const purple = color(palette.portal);
  body.quad([-w / 2, y0, front], [-w / 2, y0, -depth], [-w / 2, y0 + h, -depth], [-w / 2, y0 + h, front], purple.clone().multiplyScalar(0.35), 0.6);
  body.quad([w / 2, y0, -depth], [w / 2, y0, front], [w / 2, y0 + h, front], [w / 2, y0 + h, -depth], purple.clone().multiplyScalar(0.35), 0.6);
  const hole = { z: front - FREIGHT.seat, r: FREIGHT.tubeR };
  const roof = (x0: number, x1: number, z0: number, z1: number) =>
    body.quad([x0, y0 + h, z0], [x0, y0 + h, z1], [x1, y0 + h, z1], [x1, y0 + h, z0], purple.clone().multiplyScalar(0.25), 0.6);
  roof(-w / 2, w / 2, front, hole.z + hole.r);
  roof(-w / 2, w / 2, hole.z - hole.r, -depth);
  roof(-w / 2, -hole.r, hole.z + hole.r, hole.z - hole.r);
  roof(hole.r, w / 2, hole.z + hole.r, hole.z - hole.r);
  body.quad([-w / 2, y0 + h, -depth], [-w / 2, y0, -depth], [w / 2, y0, -depth], [w / 2, y0 + h, -depth], purple, 1.2);
  group.add(new THREE.Mesh(body.geometry(), litMaterial()));

  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.8, 0.5), new THREE.MeshBasicMaterial({ map: marqueeTexture() }));
  marquee.position.set(0, 2.82, front - 0.19);
  group.add(marquee);

  const screenTex = canvasTexture(192, 352, () => {});
  const sg = (screenTex.image as HTMLCanvasElement).getContext("2d")!;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: screenTex }));
  screen.position.set(0, y0 + h / 2, front - 0.08);
  group.add(screen);

  let frame = -1;
  const drawScreen = (t: number) => {
    const f = Math.floor(t * 12);
    if (f === frame) return;
    frame = f;
    sg.fillStyle = "#0b0f24";
    sg.fillRect(0, 0, 192, 352);
    const balls = [palette.gold, palette.turquoise, palette.berry];
    balls.forEach((c, i) => {
      const p = ((t * 0.9 + i / 3) % 1 + 1) % 1;
      const leftToRight = Math.floor(t * 0.9 + i / 3) % 2 === 0;
      const x = leftToRight ? 56 + p * 80 : 136 - p * 80;
      const y = 250 - Math.sin(p * Math.PI) * 150;
      sg.fillStyle = c;
      sg.fillRect(Math.round(x / 8) * 8 - 8, Math.round(y / 8) * 8 - 8, 16, 16);
    });
    sg.fillStyle = "#e8edff";
    for (const x of [48, 128]) sg.fillRect(x, 262, 16, 8);
    sg.fillRect(72, 270, 48, 40);
    sg.fillRect(84, 246, 24, 20);
    sg.font = "700 20px monospace";
    sg.textAlign = "center";
    if (f % 12 < 8) {
      sg.fillStyle = palette.gold;
      sg.fillText("ARCADE", 96, 60);
    }
    sg.fillStyle = "rgba(232,237,255,0.5)";
    sg.font = "700 11px monospace";
    sg.fillText("JUGGLE · JUGS · FORAGE", 96, 336);
    sg.fillStyle = "rgba(0,0,0,0.28)";
    for (let y = 0; y < 352; y += 4) sg.fillRect(0, y, 192, 2);
    screenTex.needsUpdate = true;
  };
  drawScreen(0);

  const cells = new THREE.InstancedMesh(new THREE.PlaneGeometry(w / COLS, h / ROWS), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), COLS * ROWS);
  cells.visible = false;
  cells.frustumCulled = false;
  group.add(cells);
  const seeds = Array.from({ length: COLS * ROWS }, (_, i) => ({
    delay: (ROWS - 1 - Math.floor(i / COLS)) * 0.012 + hash(i) * 0.08,
    vx: (hash(i, 1) - 0.5) * 1.4,
    vz: 0.6 + hash(i, 2) * 1.4,
    spin: (hash(i, 3) - 0.5) * 14,
  }));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const captureColors = () => {
    const img = sg.getImageData(0, 0, 192, 352).data;
    const c = new THREE.Color();
    for (let i = 0; i < COLS * ROWS; i++) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const px = Math.floor(((col + 0.5) / COLS) * 192);
      const py = Math.floor((1 - (row + 0.5) / ROWS) * 352);
      const o = (py * 192 + px) * 4;
      c.setRGB(img[o] / 255, img[o + 1] / 255, img[o + 2] / 255, THREE.SRGBColorSpace);
      cells.setColorAt(i, c);
    }
    cells.instanceColor!.needsUpdate = true;
  };

  let d = 0;
  let was = false;
  const api = {
    group,
    screen,
    progress: 0,
    update(dt: number, want: boolean, t: number) {
      if (want && !was) {
        captureColors();
        emit("chirp");
      }
      was = want;
      d = Math.max(0, Math.min(1.4, d + (want ? dt : -dt * 1.6)));
      screen.visible = d === 0;
      cells.visible = d > 0;
      if (d === 0) drawScreen(t);
      else
        for (let i = 0; i < COLS * ROWS; i++) {
          const s = seeds[i];
          const u = Math.max(0, d - s.delay);
          const col = i % COLS;
          const row = Math.floor(i / COLS);
          const hx = -w / 2 + ((col + 0.5) * w) / COLS;
          const hy = y0 + ((row + 0.5) * h) / ROWS;
          const y = Math.max(0.02, hy - 4.9 * u * u);
          pos.set(hx + s.vx * u, y, front - 0.08 + s.vz * u);
          e.set(s.spin * u * 0.3 + (y === 0.02 ? -Math.PI / 2 : 0), s.spin * u * 0.2, s.spin * u);
          q.setFromEuler(e);
          m.compose(pos, q, one);
          cells.setMatrixAt(i, m);
        }
      cells.instanceMatrix.needsUpdate = true;
      api.progress = Math.min(1, d / 0.7);
    },
  };
  return api;
}
