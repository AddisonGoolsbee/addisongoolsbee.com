import { BufferAttribute, BufferGeometry, Group, Mesh, MeshToonMaterial, PlaneGeometry, ShaderMaterial, Vector3, type Texture } from "three";
import { color, hash, toon, withOutline } from "../../../engine/style";
import { assemble, chamferBox, lathe, part, rgb, rod, tube } from "../../../engine/style/shapes";
import { ramps } from "../../../palette";
import { at, EVIDENCE, facing } from "./layout";
import { canvasTexture, hand, ink } from "./text";
import { mix } from "./tint";

const CELL = { w: 256, h: 192 };
const ATLAS = { w: 1024, h: 384 };
export const PHOTOS = 4;

const VERT = `
attribute vec2 aCell;
attribute float aLoop;
varying vec2 vUv;
varying vec2 vCell;
varying float vLoop;
void main() {
  vUv = uv;
  vCell = aCell;
  vLoop = aLoop;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = `
uniform sampler2D map;
uniform float uTime;
uniform float uShake;
uniform vec3 uDark;
uniform vec3 uLight;
varying vec2 vUv;
varying vec2 vCell;
varying float vLoop;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
void main() {
  vec2 grid = vec2(80.0, 60.0);
  float frame = floor(uTime * 11.0);
  vec2 uv = vUv;
  vec2 cell = vCell;
  float roll = 0.0;
  if (vLoop > 0.5) {
    float f = mod(floor(uTime * 2.2), 2.0);
    cell = vec2(f * 0.25, 0.0);
    roll = step(0.985, fract(uv.y * 0.6 - uTime * 0.35)) * 0.08;
    uv.x += roll;
  }
  vec2 p = floor(uv * grid) + 0.5;
  vec2 tuv = cell + (p / grid) * vec2(0.25, 0.5);
  vec3 c = texture2D(map, tuv).rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  lum += (hash(p + frame * 17.13) - 0.5) * (0.5 + uShake * 0.4);
  vec2 d = uv - 0.5;
  lum *= 1.0 - 1.1 * dot(d, d);
  if (vLoop > 0.5) lum *= 0.86 + 0.14 * hash(vec2(frame, 3.0));
  lum = floor(clamp(lum, 0.0, 1.0) * 4.0 + bayer4(p)) / 4.0;
  gl_FragColor = vec4(mix(uDark, uLight, lum), 1.0);
  #include <colorspace_fragment>
}`;

type Pose = "apart" | "together" | "blur" | "close";

function drawStill(g: CanvasRenderingContext2D, x0: number, y0: number, pose: Pose, seed: number) {
  const W = CELL.w;
  const H = CELL.h;
  g.save();
  g.beginPath();
  g.rect(x0, y0, W, H);
  g.clip();
  g.fillStyle = "#3a3a3a";
  g.fillRect(x0, y0, W, H);
  g.fillStyle = "#4c4c4c";
  g.fillRect(x0, y0 + H * 0.62, W, H * 0.38);
  g.fillStyle = "#6a6a6a";
  g.fillRect(x0 + 18 + seed * 30, y0 + 22, 46, 64);
  const close = pose === "close";
  const cx = x0 + W * (0.5 + (seed - 1.5) * 0.06);
  const scale = close ? 1.7 : 1;
  const headY = y0 + H * (close ? 0.2 : 0.3);
  g.fillStyle = "#8a8a8a";
  g.beginPath();
  g.moveTo(cx - 56 * scale, y0 + H);
  g.lineTo(cx - 44 * scale, headY + 48 * scale);
  g.quadraticCurveTo(cx, headY + 30 * scale, cx + 44 * scale, headY + 48 * scale);
  g.lineTo(cx + 56 * scale, y0 + H);
  g.fill();
  g.fillStyle = "#b4b4b4";
  g.beginPath();
  g.arc(cx, headY, 24 * scale, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#5a5a5a";
  g.beginPath();
  g.arc(cx, headY - 8 * scale, 25 * scale, Math.PI, 0);
  g.fill();
  const handY = headY + (close ? 70 : 62) * scale;
  const gap = pose === "apart" ? 34 : pose === "blur" ? 18 : 4;
  g.strokeStyle = "#a0a0a0";
  g.lineWidth = 13 * scale;
  g.lineCap = "round";
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(cx + s * 42 * scale, headY + 52 * scale);
    g.lineTo(cx + s * (gap + 10) * scale, handY + 4);
    g.stroke();
  }
  g.fillStyle = "#e2e2e2";
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx + s * gap * scale, handY, 9 * scale, 15 * scale, s * 0.3, 0, Math.PI * 2);
    g.fill();
  }
  if (pose !== "apart") {
    g.strokeStyle = "#f2f2f2";
    g.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const a = -0.9 + i * 0.9;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx + s * Math.cos(a) * 26 * scale, handY - Math.sin(a) * 26 * scale - 18);
        g.lineTo(cx + s * Math.cos(a) * 40 * scale, handY - Math.sin(a) * 40 * scale - 22);
        g.stroke();
      }
    }
  }
  g.fillStyle = "#f0f0f0";
  g.font = "700 15px Nunito";
  g.textAlign = "left";
  g.fillText(`CAM ${seed + 1}  0${2 + (seed % 2)}:1${seed}:0${seed * 2 + 1}`, x0 + 10, y0 + H - 12);
  g.textAlign = "right";
  g.fillText("REC", x0 + W - 12, y0 + 22);
  g.beginPath();
  g.arc(x0 + W - 52, y0 + 17, 5, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function atlas() {
  const poses: Pose[] = ["together", "apart", "close", "blur"];
  return canvasTexture(ATLAS.w, ATLAS.h, (g) => {
    poses.forEach((p, i) => drawStill(g, i * CELL.w, 0, p, i));
    drawStill(g, 0, CELL.h, "apart", 0);
    drawStill(g, CELL.w, CELL.h, "together", 0);
  }).texture;
}

function photoGeometry(w: number, h: number, cell: number, loop: boolean) {
  const g = new PlaneGeometry(w, h);
  const n = g.getAttribute("position").count;
  const cells = new Float32Array(n * 2);
  const loops = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    cells.set([cell * 0.25, 0.5], i * 2);
    loops[i] = loop ? 1 : 0;
  }
  g.setAttribute("aCell", new BufferAttribute(cells, 2));
  g.setAttribute("aLoop", new BufferAttribute(loops, 1));
  return g;
}

const hex = (h: string) => {
  const c = color(h);
  return [c.r, c.g, c.b] as [number, number, number];
};

export const PHOTO_SPOTS: { x: number; y: number; w: number; tilt: number; cell: number; loop: boolean }[] = [
  { x: -0.68, y: 0.28, w: 0.42, tilt: 0.06, cell: 0, loop: false },
  { x: 0.7, y: 0.3, w: 0.4, tilt: -0.05, cell: 1, loop: false },
  { x: -0.62, y: -0.3, w: 0.4, tilt: -0.04, cell: 2, loop: false },
  { x: 0.05, y: 0.02, w: 0.54, tilt: 0.02, cell: 0, loop: true },
  { x: 0.66, y: -0.32, w: 0.38, tilt: 0.07, cell: 3, loop: false },
];

const NOTES: { x: number; y: number; text: string; tilt: number; size: number }[] = [
  { x: 0.05, y: 0.46, text: "THE CLAPPER", tilt: -0.03, size: 34 },
  { x: -0.18, y: -0.44, text: "AGAIN?? 3AM", tilt: 0.08, size: 26 },
  { x: 0.34, y: -0.48, text: "WHY", tilt: -0.1, size: 40 },
];

export interface Evidence {
  group: Group;
  photos: number;
  frame(now: number, dt: number, level: number, claps: number): void;
}

export function createEvidence(): Evidence {
  const group = new Group();
  group.name = "evidence";
  group.position.copy(at(EVIDENCE.angle, 6.84, EVIDENCE.height));
  group.rotation.y = facing(EVIDENCE.angle);
  const mat = toon("#ffffff", { vertexColors: true });
  const BW = 2.1;
  const BH = 1.3;
  const cork = hex(ramps.leather[1]);
  const frame = mix("gold-deep", "ink", 0.35);
  const board: BufferGeometry[] = [part(chamferBox(BW, BH, 0.035, 0.008), cork, { jitter: 0.04 })];
  for (let i = 0; i < 40; i++) board.push(part(chamferBox(0.03, 0.03, 0.004, 0), hex(ramps.leather[2 + (i % 2)]), { at: [(hash(i, 1, 1) - 0.5) * BW * 0.95, (hash(i, 2, 1) - 0.5) * BH * 0.95, 0.019] }));
  board.push(part(chamferBox(BW + 0.12, 0.06, 0.06, 0.015), frame, { at: [0, BH / 2 + 0.03, 0.01] }));
  board.push(part(chamferBox(BW + 0.12, 0.06, 0.06, 0.015), frame, { at: [0, -BH / 2 - 0.03, 0.01] }));
  board.push(part(chamferBox(0.06, BH, 0.06, 0.015), frame, { at: [-BW / 2 - 0.03, 0, 0.01] }));
  board.push(part(chamferBox(0.06, BH, 0.06, 0.015), frame, { at: [BW / 2 + 0.03, 0, 0.01] }));

  const pins: Vector3[] = [];
  const pinParts: BufferGeometry[] = [];
  const pin = (x: number, y: number, tint: [number, number, number]) => {
    pins.push(new Vector3(x, y, 0.05));
    pinParts.push(part(rod(0.004, 0.03, 4), rgb("moonlit-lo"), { at: [x, y, 0.035], rot: [Math.PI / 2, 0, 0] }));
    pinParts.push(part(lathe([[0, 0], [0.016, 0.002], [0.017, 0.012], [0.008, 0.016], [0.006, 0.03], [0, 0.032]], 7), tint, { at: [x, y, 0.045], rot: [Math.PI / 2, 0, 0] }));
  };

  const uniforms = {
    map: { value: atlas() as Texture },
    uTime: { value: 0 },
    uShake: { value: 0 },
    uDark: { value: color("ink").clone().lerp(color("turquoise-deep"), 0.4) },
    uLight: { value: color("seafoam").clone().lerp(color("moonlit"), 0.5) },
  };
  const grain = new ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG });
  const prints: BufferGeometry[] = [];
  const photos = new Group();
  for (const s of PHOTO_SPOTS) {
    const h = s.w * 0.75;
    const holder = new Group();
    holder.position.set(s.x, s.y, 0.024);
    holder.rotation.z = s.tilt;
    const img = new Mesh(photoGeometry(s.w, h, s.cell, s.loop), grain);
    img.position.z = 0.009;
    img.position.y = 0.025;
    holder.add(img);
    photos.add(holder);
    const border = part(chamferBox(s.w + 0.05, h + 0.1, 0.006, 0.002), rgb("moonlit-hi"), { jitter: 0.02 });
    border.rotateZ(s.tilt);
    border.translate(s.x, s.y, 0.024);
    prints.push(border);
    pin(s.x + Math.cos(s.tilt + Math.PI / 2) * (h / 2 + 0.02), s.y + Math.sin(s.tilt + Math.PI / 2) * (h / 2 + 0.02), s.loop ? rgb("gold") : mix("berry", "plum", 0.2));
  }

  const notes = canvasTexture(512, 256, (g) => {
    g.fillStyle = ink("paper");
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = ink("gold-hi");
    g.fillRect(0, 128, 256, 128);
    g.fillRect(256, 128, 256, 128);
    hand(g, NOTES[0].text, 256, 64, NOTES[0].size * 2, ink("ink"));
    hand(g, NOTES[1].text, 128, 192, NOTES[1].size * 1.6, ink("ink"), -0.04);
    hand(g, NOTES[2].text, 384, 192, NOTES[2].size * 2, ink("berry"), 0.05);
  }).texture;
  const noteMat = new MeshToonMaterial({ map: notes });
  const noteUv = [
    [0, 0.5, 1, 1],
    [0, 0, 0.5, 0.5],
    [0.5, 0, 1, 0.5],
  ];
  const noteMeshes = NOTES.map((n, i) => {
    const g = i === 0 ? new PlaneGeometry(0.5, 0.125) : new PlaneGeometry(0.24, 0.12);
    const uv = g.getAttribute("uv");
    const [u0, v0, u1, v1] = noteUv[i];
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * (u1 - u0), v0 + uv.getY(k) * (v1 - v0));
    const m = new Mesh(g, noteMat);
    m.position.set(n.x, n.y, 0.03 + i * 0.002);
    m.rotation.z = n.tilt;
    if (i > 0) pin(n.x, n.y + 0.09, rgb("lagoon-deep"));
    return m;
  });
  pin(NOTES[0].x - 0.2, NOTES[0].y + 0.03, mix("berry", "plum", 0.2));

  const centre = pins[3];
  const strings: BufferGeometry[] = [];
  const red = mix("berry", "plum-deep", 0.2);
  for (const i of [0, 1, 2, 4, 5, 6, 7]) {
    const p = pins[i];
    if (!p) continue;
    const mid = p.clone().lerp(centre, 0.5);
    mid.y -= 0.04;
    mid.z += 0.012;
    strings.push(part(tube([p, mid, centre.clone()], 0.0045, 8, 3), red));
  }

  let heard = 0;
  const counter = canvasTexture(256, 112, (g) => {
    g.fillStyle = ink("moonlit-hi");
    g.fillRect(0, 0, 256, 112);
    g.fillStyle = ink("ink");
    g.font = "800 18px Nunito";
    g.textAlign = "center";
    g.fillText("CLAPS HEARD", 128, 28);
    hand(g, heard.toLocaleString("en-US"), 128, 72, heard > 99_999_999 ? 34 : 44, ink("berry"));
  });
  const counterMesh = new Mesh(new PlaneGeometry(0.42, 0.184), new MeshToonMaterial({ map: counter.texture }));
  counterMesh.position.set(BW / 2 + 0.36, 0.36, 0.18);
  counterMesh.rotation.y = -0.2;

  const gauge = new Group();
  gauge.position.set(BW / 2 + 0.36, -0.14, 0.16);
  gauge.rotation.y = -0.2;
  const face = canvasTexture(256, 256, (g) => {
    g.fillStyle = ink("moonlit-hi");
    g.beginPath();
    g.arc(128, 128, 124, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (0.8 + i * 0.14);
      g.strokeStyle = i >= 7 ? ink("berry") : ink("ink");
      g.lineWidth = i % 5 === 0 ? 7 : 4;
      g.beginPath();
      g.moveTo(128 + Math.cos(a) * 96, 150 + Math.sin(a) * 96);
      g.lineTo(128 + Math.cos(a) * 112, 150 + Math.sin(a) * 112);
      g.stroke();
    }
    hand(g, "hush", 70, 196, 28, ink("lagoon-deep"));
    hand(g, "NO", 190, 196, 30, ink("berry"));
    g.font = "800 18px Nunito";
    g.fillStyle = ink("muted");
    g.textAlign = "center";
    g.fillText("dB", 128, 112);
  }).texture;
  const dial = new Mesh(new PlaneGeometry(0.34, 0.34), new MeshToonMaterial({ map: face, transparent: true, alphaTest: 0.5 }));
  dial.position.z = 0.032;
  const bezel = withOutline(new Mesh(part(lathe([[0, -0.02], [0.18, -0.02], [0.19, 0.0], [0.185, 0.03], [0.17, 0.032], [0, 0.028]], 16), frame), mat));
  bezel.rotation.x = Math.PI / 2;
  const needle = new Group();
  needle.position.set(0, -0.022, 0.04);
  needle.add(new Mesh(part(chamferBox(0.012, 0.13, 0.006, 0.002), rgb("ink"), { at: [0, 0.065, 0] }), mat));
  needle.add(new Mesh(part(rod(0.016, 0.012, 8), rgb("gold"), { rot: [Math.PI / 2, 0, 0] }), mat));
  gauge.add(bezel, dial, needle);

  const boardMesh = new Mesh(assemble([...board, ...prints, ...pinParts]), mat);
  const stringMesh = new Mesh(assemble(strings), mat);
  group.add(withOutline(boardMesh), stringMesh, photos, ...noteMeshes, counterMesh, gauge);

  let shown = -1;
  let shownAt = 0;
  let needleAngle = 1.1;
  let needleVel = 0;

  return {
    group,
    photos: PHOTO_SPOTS.length,
    frame(now, dt, level, claps) {
      uniforms.uTime.value = now;
      uniforms.uShake.value = level;
      if (claps !== shown && now - shownAt > 0.25) {
        shown = claps;
        shownAt = now;
        heard = claps;
        counter.repaint();
      }
      const target = 1.1 - level * 2.0 - Math.sin(now * 0.7) * 0.02;
      const h = Math.min(dt, 1 / 30);
      needleVel += ((target - needleAngle) * 80 - needleVel * 9) * h;
      needleAngle += needleVel * h;
      needle.rotation.z = needleAngle;
    },
  };
}
