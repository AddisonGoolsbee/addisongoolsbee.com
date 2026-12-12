import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
} from "three";
import { color, faceted, hash, paint, rock, stars, toon, withOutline } from "../../engine/style";
import { ABOUT, CHECK, DESK, KEYS, LAMP, MONITOR, MOUSE, MUG, NOTES, PAD, SCREEN, SLIDER, VIEW, knobU, shown, type Ui } from "./layout";
import { mouseGeometry, mouseTop } from "./physics";

const flat = (g: BufferGeometry, tint: string, jitter = 0.05) => withOutline(new Mesh(paint(faceted(g), tint, jitter), toon("#ffffff", { vertexColors: true })));

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return { c, g: c.getContext("2d")!, tex };
}

function scribble(g: CanvasRenderingContext2D, pts: [number, number][], width = 6) {
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}

function note(draw: (g: CanvasRenderingContext2D) => void, tint = "#ffe36b") {
  const { g, tex } = canvas(256, 256);
  g.fillStyle = tint;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "rgba(0,0,0,0.06)";
  g.fillRect(0, 0, 256, 34);
  g.strokeStyle = "#2b3a8f";
  g.fillStyle = "#2b3a8f";
  draw(g);
  return new MeshBasicMaterial({ map: tex });
}

export function doodleDrag() {
  return note((g) => {
    g.beginPath();
    g.ellipse(128, 150, 52, 78, 0, 0, Math.PI * 2);
    g.lineWidth = 6;
    g.stroke();
    scribble(g, [[128, 72], [128, 140]]);
    scribble(g, [[76, 140], [180, 140]]);
    g.strokeRect(84, 88, 36, 40);
    scribble(g, [[90, 88], [96, 76], [108, 76], [114, 88]], 5);
    scribble(g, [[190, 150], [236, 150]]);
    scribble(g, [[222, 136], [238, 150], [222, 164]]);
    scribble(g, [[66, 150], [20, 150]]);
    scribble(g, [[34, 136], [18, 150], [34, 164]]);
  });
}

export function doodleWheel() {
  return note(
    (g) => {
      g.strokeRect(70, 60, 116, 160);
      scribble(g, [[90, 92], [166, 92]], 5);
      scribble(g, [[90, 120], [150, 120]], 5);
      scribble(g, [[90, 190], [120, 190]], 5);
      g.font = "700 40px Fredoka, sans-serif";
      g.fillText("?", 140, 205);
      scribble(g, [[212, 90], [212, 190]]);
      scribble(g, [[198, 172], [212, 192], [226, 172]]);
    },
    "#9ff0c9",
  );
}

export function doodleNote() {
  return note(
    (g) => {
      g.font = "600 34px Fredoka, sans-serif";
      g.fillText("too heavy", 30, 90);
      g.fillText("in here?", 50, 136);
      scribble(g, [[40, 190], [80, 170], [120, 200], [160, 168], [200, 196]], 5);
    },
    "#ffb4c8",
  );
}

export function drawScreen(g: CanvasRenderingContext2D, ui: Ui) {
  const W = g.canvas.width;
  const H = g.canvas.height;
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#121838");
  sky.addColorStop(1, "#303f6f");
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(232,237,255,${0.25 + hash(i, 1, 2) * 0.6})`;
    g.fillRect(hash(i, 2, 3) * W, hash(i, 3, 4) * H, 2, 2);
  }
  const x0 = 0.08 * W;
  const y0 = 0.08 * H;
  const w = 0.84 * W;
  const h = 0.87 * H;
  g.fillStyle = "#f3f2ee";
  g.beginPath();
  g.roundRect(x0, y0, w, h, 18);
  g.fill();
  g.fillStyle = "#115e59";
  g.beginPath();
  g.roundRect(x0, y0, w, 0.09 * H, [18, 18, 0, 0]);
  g.fill();
  g.fillStyle = "#fffdf6";
  g.font = `600 ${Math.round(H * 0.05)}px Fredoka, sans-serif`;
  g.fillText("desk.world", x0 + 24, y0 + H * 0.063);
  ["#ff4d6d", "#ffcf3f", "#7fe283"].forEach((c, i) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x0 + w - 30 - i * 30, y0 + H * 0.045, 9, 0, Math.PI * 2);
    g.fill();
  });
  g.save();
  g.beginPath();
  g.rect(x0, VIEW.top * H, w, (VIEW.bottom - VIEW.top) * H);
  g.clip();
  const at = (v: number) => (v - ui.scroll) * H;
  g.fillStyle = "#1a2138";
  g.font = `600 ${Math.round(H * 0.055)}px Fredoka, sans-serif`;
  if (shown(SLIDER.v - 0.08, ui.scroll + 0.04)) g.fillText("gravity", SLIDER.u0 * W, at(SLIDER.v - 0.09));
  g.font = `500 ${Math.round(H * 0.045)}px Nunito, sans-serif`;
  g.fillText(`${ui.g.toFixed(1)} m/s²`, SLIDER.u1 * W - 150, at(SLIDER.v - 0.09));
  g.fillStyle = "#cfd3e2";
  g.beginPath();
  g.roundRect(SLIDER.u0 * W, at(SLIDER.v) - 8, (SLIDER.u1 - SLIDER.u0) * W, 16, 8);
  g.fill();
  g.fillStyle = "#2fc6b3";
  g.beginPath();
  g.roundRect(SLIDER.u0 * W, at(SLIDER.v) - 8, (knobU(ui.g) - SLIDER.u0) * W, 16, 8);
  g.fill();
  g.fillStyle = ui.drag?.slider ? "#ffcf3f" : "#115e59";
  g.beginPath();
  g.arc(knobU(ui.g) * W, at(SLIDER.v), H * 0.035, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#4f556e";
  g.font = `500 ${Math.round(H * 0.04)}px Nunito, sans-serif`;
  const notes = ["// careful, everything on the desk", "// is listening to this file", "", "// lights"];
  notes.forEach((t, i) => g.fillText(t, SLIDER.u0 * W, at(0.58 + i * 0.1)));
  g.strokeStyle = "#1a2138";
  g.lineWidth = 5;
  const cs = CHECK.size * H;
  g.strokeRect(CHECK.u * W - cs, at(CHECK.v) - cs, cs * 2, cs * 2);
  if (ui.lamp) scribble(g, [[CHECK.u * W - cs * 0.6, at(CHECK.v)], [CHECK.u * W - cs * 0.1, at(CHECK.v) + cs * 0.5], [CHECK.u * W + cs * 0.7, at(CHECK.v) - cs * 0.6]], 7);
  g.fillStyle = "#1a2138";
  g.font = `600 ${Math.round(H * 0.055)}px Fredoka, sans-serif`;
  g.fillText("lamp", CHECK.u * W + cs * 2, at(CHECK.v) + cs * 0.7);
  g.fillStyle = "#4f556e";
  g.font = `500 ${Math.round(H * 0.04)}px Nunito, sans-serif`;
  g.fillText("// scale 1 : 100", SLIDER.u0 * W, at(ABOUT));
  g.fillText("// whoever is down there, hello", SLIDER.u0 * W, at(ABOUT + 0.08));
  g.restore();
  g.fillStyle = "#cfd3e2";
  g.fillRect(x0 + w - 18, VIEW.top * H, 8, (VIEW.bottom - VIEW.top) * H);
  g.fillStyle = "#4f556e";
  const bar = (VIEW.bottom - VIEW.top) * H * 0.45;
  g.fillRect(x0 + w - 18, VIEW.top * H + (ui.scroll / 0.75) * ((VIEW.bottom - VIEW.top) * H - bar), 8, bar);
  if (ui.drag && !ui.drag.slider) {
    const a = ui.drag.from;
    const b = ui.cursor;
    g.fillStyle = "rgba(47,198,179,0.18)";
    g.strokeStyle = "rgba(47,198,179,0.9)";
    g.lineWidth = 2;
    g.fillRect(Math.min(a.u, b.u) * W, Math.min(a.v, b.v) * H, Math.abs(a.u - b.u) * W, Math.abs(a.v - b.v) * H);
    g.strokeRect(Math.min(a.u, b.u) * W, Math.min(a.v, b.v) * H, Math.abs(a.u - b.u) * W, Math.abs(a.v - b.v) * H);
  }
}

function monitor() {
  const group = new Group();
  const frame = flat(new BoxGeometry(MONITOR.w, MONITOR.h, MONITOR.thick), "#2a2f42");
  frame.position.set(MONITOR.x, MONITOR.bottom + MONITOR.h / 2, MONITOR.z);
  const neck = flat(new BoxGeometry(3.2, MONITOR.bottom + 2, 2), "#3a4058");
  neck.position.set(MONITOR.x, (MONITOR.bottom + 2) / 2, MONITOR.z - 1.6);
  const foot = flat(new BoxGeometry(16, 0.8, 10), "#3a4058");
  foot.position.set(MONITOR.x, 0.4, MONITOR.z - 1);
  const { g, tex } = canvas(1024, 640);
  const screen = new Mesh(new PlaneGeometry(SCREEN.w, SCREEN.h), new MeshBasicMaterial({ map: tex }));
  screen.position.set(SCREEN.x, SCREEN.y, SCREEN.z);
  const s1 = new Mesh(new PlaneGeometry(7, 7), doodleWheel());
  s1.position.set(MONITOR.x + MONITOR.w / 2 - 3, MONITOR.bottom + 3.4, SCREEN.z + 0.02);
  s1.rotation.z = 0.08;
  group.add(frame, neck, foot, screen, s1);
  return { group, screen, g, tex };
}

function cursor() {
  const s = new Shape();
  const pts: [number, number][] = [[0, 0], [0, -7.2], [1.7, -5.6], [2.9, -8.4], [4.1, -7.9], [2.9, -5.2], [5.1, -5.2]];
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const geo = faceted(new ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false }));
  const m = withOutline(new Mesh(geo, toon("moonlit-hi")));
  const group = new Group();
  group.add(m);
  return group;
}

function keyboard() {
  const base = flat(new BoxGeometry(KEYS.cols * KEYS.pitch + 1.2, KEYS.base, KEYS.rows * KEYS.pitch + 1.2), "#c9ccd6");
  base.position.set(KEYS.x, KEYS.base / 2, KEYS.z);
  const keyGeo = paint(faceted(new BoxGeometry(KEYS.size, KEYS.cap, KEYS.size)), "#f3f2ee", 0.04);
  const keys = new InstancedMesh(keyGeo, toon("#ffffff", { vertexColors: true }), KEYS.cols * KEYS.rows);
  const tops = new InstancedMesh(new PlaneGeometry(KEYS.size * 0.5, KEYS.size * 0.5), new MeshBasicMaterial({ color: color("muted") }), KEYS.cols * KEYS.rows);
  return { base, keys, tops };
}

function mug() {
  const group = new Group();
  const outer = flat(new CylinderGeometry(MUG.r, MUG.r * 0.96, MUG.h, 20, 1, true), "#ff4d6d");
  outer.position.y = MUG.h / 2;
  const innerMat = toon("#f3f2ee");
  innerMat.side = DoubleSide;
  const inner = new Mesh(faceted(new CylinderGeometry(MUG.r - MUG.wall, MUG.r - MUG.wall, MUG.h - 0.4, 20, 1, true)), innerMat);
  inner.position.y = MUG.h / 2 + 0.2;
  const rim = flat(new TorusGeometry(MUG.r - MUG.wall / 2, MUG.wall / 2, 4, 20), "#ff4d6d");
  rim.rotation.x = Math.PI / 2;
  rim.position.y = MUG.h;
  const handle = flat(new TorusGeometry(2.6, 0.7, 5, 10, Math.PI * 1.1), "#ff4d6d");
  handle.position.set(-MUG.r - 0.8, MUG.h / 2, 0);
  handle.rotation.z = Math.PI / 2 + 0.95;
  const coffeeGeo = paint(faceted(new CylinderGeometry(MUG.r - MUG.wall, MUG.r - MUG.wall, 0.1, 20)), "#4a2c18", 0.04, (c) => (Math.hypot(c.x - 0.8, c.z + 0.4) < 1.4 ? color("#a87a52") : null));
  const coffee = new Mesh(coffeeGeo, toon("#ffffff", { vertexColors: true }));
  coffee.position.y = MUG.coffee;
  const steam = new Group();
  const puffMat = new MeshBasicMaterial({ color: color("cream"), transparent: true, opacity: 0.12, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const puff = new Mesh(new IcosahedronGeometry(1.2 + (i % 3) * 0.4, 0), puffMat);
    puff.position.set(Math.sin(i * 2.1) * 1.4, MUG.h + 1 + i * 2, Math.cos(i * 1.7) * 1.2);
    steam.add(puff);
  }
  group.add(outer, inner, rim, handle, coffee, steam);
  group.position.set(MUG.x, 0, MUG.z);
  return { group, steam };
}

function notes() {
  const group = new Group();
  const stack = flat(new BoxGeometry(NOTES.s, NOTES.h, NOTES.s), "#ffd84a", 0.02);
  stack.position.y = NOTES.h / 2;
  const top = new Mesh(new PlaneGeometry(NOTES.s - 0.1, NOTES.s - 0.1), doodleDrag());
  top.rotation.x = -Math.PI / 2;
  top.position.y = NOTES.h + 0.02;
  for (let i = 1; i < 8; i++) {
    const line = new Mesh(new BoxGeometry(NOTES.s + 0.02, 0.02, NOTES.s + 0.02), new MeshBasicMaterial({ color: color("#e3b92e") }));
    line.position.y = (i / 8) * NOTES.h;
    group.add(line);
  }
  group.add(stack, top);
  group.position.set(NOTES.x, 0, NOTES.z);
  group.rotation.y = 0.2;
  return group;
}

export function pencilModel() {
  const group = new Group();
  const shaft = flat(new CylinderGeometry(0.55, 0.55, 15, 6), "#ffcf3f", 0.03);
  const tip = flat(new CylinderGeometry(0.55, 0.05, 2.6, 6), "#e8c9a0", 0.03);
  tip.position.y = 8.8;
  const lead = flat(new CylinderGeometry(0.12, 0.02, 0.5, 6), "#2a2f42");
  lead.position.y = 10.2;
  const band = flat(new CylinderGeometry(0.58, 0.58, 1, 6), "#b9c0cf");
  band.position.y = -8;
  const eraser = flat(new CylinderGeometry(0.56, 0.56, 1.4, 6), "#ff8fab");
  eraser.position.y = -9.2;
  group.add(shaft, tip, lead, band, eraser);
  return group;
}

export function coinModel() {
  return flat(new CylinderGeometry(1.2, 1.2, 0.18, 18), "#c3c9d6", 0.04);
}

export function eraserModel() {
  return flat(new BoxGeometry(2.4, 0.9, 1.4), "#ff8fab", 0.04);
}

export function crumbModel(seed: number) {
  return withOutline(new Mesh(paint(rock(0.35 + (seed % 3) * 0.15, seed, 0, 0.35, 0.8), "#d9a35b", 0.12), toon("#ffffff", { vertexColors: true })));
}

export function flyModel() {
  const group = new Group();
  const body = new Group();
  const abdomen = flat(new SphereGeometry(0.62, 7, 5), "#2a2f42");
  abdomen.scale.set(1, 0.8, 1.35);
  abdomen.position.z = 0.55;
  const glowMat = new MeshBasicMaterial({ color: color("#d7ff6b"), transparent: true, opacity: 0 });
  const glow = new Mesh(new SphereGeometry(0.5, 8, 6), glowMat);
  glow.scale.set(1, 0.8, 1.1);
  glow.position.z = 1.1;
  const halo = new Mesh(new SphereGeometry(1.1, 10, 8), new MeshBasicMaterial({ color: color("#d7ff6b"), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }));
  halo.position.z = 1.1;
  const thorax = flat(new SphereGeometry(0.45, 7, 5), "#3a4058");
  const head = flat(new SphereGeometry(0.32, 6, 4), "#2a2f42");
  head.position.z = -0.6;
  const eyeL = flat(new IcosahedronGeometry(0.2, 0), "#ff4d6d");
  eyeL.position.set(-0.24, 0.08, -0.72);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.24;
  const wingMat = new MeshBasicMaterial({ color: color("#dfe8ff"), transparent: true, opacity: 0.4, side: DoubleSide, depthWrite: false });
  const wingL = new Mesh(new PlaneGeometry(0.7, 1.6), wingMat);
  wingL.position.set(-0.5, 0.35, 0.5);
  wingL.rotation.set(-Math.PI / 2, 0, 0.35);
  const wingR = wingL.clone();
  wingR.position.x = 0.5;
  wingR.rotation.z = -0.35;
  body.add(abdomen, glow, halo, thorax, head, eyeL, eyeR, wingL, wingR);
  const legMat = toon("ink");
  for (let i = 0; i < 6; i++) {
    const leg = new Mesh(new CylinderGeometry(0.035, 0.03, 0.9, 4), legMat);
    const side = i < 3 ? -1 : 1;
    leg.position.set(side * 0.38, -0.32, -0.3 + (i % 3) * 0.32);
    leg.rotation.z = side * 0.9;
    body.add(leg);
  }
  group.add(body);
  return { group, body, glow, halo, wingL, wingR };
}

function lamp() {
  const group = new Group();
  const base = flat(new CylinderGeometry(2.2, 2.6, 1.2, 10), "#2fc6b3");
  base.position.y = 0.6;
  const pole = flat(new CylinderGeometry(0.4, 0.4, 16, 6), "#1d9a8f");
  pole.position.y = 8;
  const arm = flat(new CylinderGeometry(0.35, 0.35, 14, 6), "#1d9a8f");
  arm.position.set(-5.6, 18, 3);
  arm.rotation.set(0.4, 0, Math.PI / 2.6);
  const head = flat(new CylinderGeometry(1.4, 3.4, 4, 10, 1, true), "#2fc6b3");
  head.position.set(-11, 18.5, 6);
  head.rotation.x = 0.35;
  const bulbMat = new MeshBasicMaterial({ color: color("#fff5dc") });
  const bulb = new Mesh(new SphereGeometry(1.2, 8, 6), bulbMat);
  bulb.position.set(-11, 17.8, 6.2);
  group.add(base, pole, arm, head, bulb);
  group.position.set(LAMP.x, 0, LAMP.z);
  return { group, bulb };
}

function room() {
  const group = new Group();
  const wall = new Mesh(new PlaneGeometry(420, 260), toon("#1b2246"));
  wall.position.set(0, 40, -95);
  const window = new Group();
  const pane = new Mesh(new PlaneGeometry(90, 70), new MeshBasicMaterial({ color: color("#0a0e1f") }));
  const moon = new Mesh(new IcosahedronGeometry(9, 1), new MeshBasicMaterial({ color: color("moon") }));
  moon.position.set(22, 14, 0.5);
  const sky = stars(220, 1, 4);
  sky.scale.set(44, 34, 1);
  sky.position.z = 0.3;
  const barH = new Mesh(new BoxGeometry(92, 2, 2), toon("#303f6f"));
  const barV = new Mesh(new BoxGeometry(2, 72, 2), toon("#303f6f"));
  window.add(pane, sky, moon, barH, barV);
  window.position.set(60, 55, -94);
  const floor = new Mesh(new PlaneGeometry(600, 600), toon("#2a1c3a"));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -78;
  const rug = new Mesh(new CylinderGeometry(70, 70, 0.5, 24), toon("#5e33a8"));
  rug.position.set(10, -77.6, 30);
  const slipper = flat(new SphereGeometry(1, 10, 6), "#ff8fab");
  slipper.scale.set(14, 7, 32);
  slipper.position.set(-20, -74, 40);
  slipper.rotation.y = 0.4;
  const legs = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => {
    const leg = flat(new BoxGeometry(4, 76, 4), "#7a5a2e");
    leg.position.set(sx * (DESK.w / 2 - 4), -DESK.thick - 38, sz * (DESK.d / 2 - 4));
    return leg;
  }));
  group.add(wall, window, floor, rug, slipper, ...legs);
  return group;
}

function deskTop() {
  const g = paint(faceted(new BoxGeometry(DESK.w, DESK.thick, DESK.d, 12, 1, 8)), "#b07a45", 0.05, (c) => (Math.sin(c.z * 1.7 + Math.sin(c.x * 0.15) * 2) > 0.7 ? new Color("#9a6a3a") : null));
  const top = withOutline(new Mesh(g, toon("#ffffff", { vertexColors: true })));
  top.position.y = -DESK.thick / 2;
  const pad = flat(new BoxGeometry(PAD.w, PAD.h, PAD.d), "#115e59", 0.03);
  pad.position.set(PAD.x, PAD.h / 2, PAD.z);
  return { top, pad };
}

export function mouseModel(center: Vector3) {
  const group = new Group();
  const g = mouseGeometry();
  g.translate(-center.x, -center.y, -center.z);
  const shell = flat(g, "#e8edff", 0.03);
  const ink = new MeshBasicMaterial({ color: color("ink") });
  const seam = new Group();
  for (let i = 0; i < 8; i++) {
    const z = -MOUSE.l * 0.49 + i * MOUSE.l * 0.06;
    const piece = new Mesh(new BoxGeometry(0.12, 0.08, MOUSE.l * 0.065), ink);
    piece.position.set(-center.x, mouseTop(0, z) - center.y, z - center.z);
    piece.rotation.x = -Math.atan2(mouseTop(0, z + 0.2) - mouseTop(0, z - 0.2), 0.4);
    seam.add(piece);
  }
  const wheel = new Group();
  const tyre = flat(new CylinderGeometry(0.7, 0.7, 0.55, 10), "#4f556e");
  tyre.rotation.z = Math.PI / 2;
  wheel.add(tyre);
  for (let i = 0; i < 5; i++) {
    const notch = new Mesh(new BoxGeometry(0.6, 0.12, 0.12), new MeshBasicMaterial({ color: color("ink") }));
    const a = (i / 5) * Math.PI * 2;
    notch.position.set(0, Math.cos(a) * 0.7, Math.sin(a) * 0.7);
    wheel.add(notch);
  }
  wheel.position.set(-center.x, mouseTop(0, -MOUSE.l * 0.24) - 0.3 - center.y, -MOUSE.l * 0.24 - center.z);
  const left = new Mesh(new BoxGeometry(MOUSE.w * 0.36, 0.04, MOUSE.l * 0.3), new MeshBasicMaterial({ color: color("#cfd6f2"), transparent: true, opacity: 0 }));
  left.position.set(-MOUSE.w * 0.22 - center.x, mouseTop(-MOUSE.w * 0.22, -MOUSE.l * 0.24) + 0.04 - center.y, -MOUSE.l * 0.24 - center.z);
  group.add(shell, seam, wheel, left);
  return { group, wheel, left };
}

export function buildScene() {
  const root = new Group();
  const desk = deskTop();
  const mon = monitor();
  const kb = keyboard();
  const cup = mug();
  const light = lamp();
  const arrow = cursor();
  const pinned = new Mesh(new PlaneGeometry(6, 6), doodleNote());
  pinned.position.set(MUG.x + MUG.r + 0.02, 5.2, MUG.z + 0.6);
  pinned.rotation.y = Math.PI / 2;
  root.add(desk.top, desk.pad, mon.group, kb.base, kb.keys, kb.tops, cup.group, notes(), light.group, arrow, pinned, room());
  return { root, mon, kb, cup, light, arrow };
}
