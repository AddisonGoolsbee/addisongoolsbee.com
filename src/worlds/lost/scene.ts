import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { color, faceted, hash, paint, rock, stars, toon, withOutline } from "../../engine/style";
import { assemble, box as slab, chamferBox, lathe, part, rgb, rod } from "../../engine/style/shapes";
import { BOOTH, CASE, CHUTE, COUNTER, CRANK, END_Z, FLOOR, HOUR, SCALE, SHELVES, SIGN, TABLE, VOID } from "./layout";
import { SHELF_SPANS } from "./physics";

const flat = (g: BufferGeometry, tint: string, jitter = 0.05) => withOutline(new Mesh(paint(faceted(g), tint, jitter), toon("#ffffff", { vertexColors: true })));

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return { g: c.getContext("2d")!, tex };
}

function card(lines: string[], o: { w?: number; h?: number; bg?: string; fg?: string; font?: string; size?: number; hole?: boolean } = {}) {
  const w = o.w ?? 512;
  const h = o.h ?? 256;
  const { g, tex } = canvas(w, h);
  g.fillStyle = o.bg ?? "#efe4c4";
  g.fillRect(0, 0, w, h);
  g.fillStyle = o.fg ?? "#2a2f42";
  const size = o.size ?? Math.round(h / (lines.length + 1.4));
  g.font = `${o.font ?? "600"} ${size}px Fredoka, sans-serif`;
  g.textBaseline = "middle";
  lines.forEach((t, i) => g.fillText(t, w * 0.07, (h / (lines.length + 1)) * (i + 1)));
  if (o.hole) {
    g.fillStyle = "#b8a77a";
    g.beginPath();
    g.arc(w - 34, h / 2, 14, 0, Math.PI * 2);
    g.fill();
  }
  return new MeshBasicMaterial({ map: tex, side: DoubleSide });
}

export function tag(lines: string[], width = 0.26) {
  const group = new Group();
  const paper = new Mesh(new PlaneGeometry(width, width * 0.5), card(lines, { hole: true, size: 40 }));
  const string = new Mesh(new CylinderGeometry(0.003, 0.003, 0.12, 4), new MeshBasicMaterial({ color: color("#8a7b58") }));
  string.position.set(width / 2 + 0.02, 0.05, 0);
  string.rotation.z = 0.9;
  group.add(paper, string);
  return group;
}

function floor() {
  const group = new Group();
  const w = FLOOR.x1 - FLOOR.x0;
  const d = FLOOR.z1 - FLOOR.z0;
  const top = paint(faceted(new BoxGeometry(w, FLOOR.thick, d, 13, 1, 20)), "#3a4365", 0.05, (c) => {
    if (c.z < END_Z + 1.1 && c.y > 0) return ((Math.floor(c.x * 0.9) % 2) + 2) % 2 ? color("#ffcf3f") : color("#1a2138");
    return hash(Math.floor(c.x / 2), Math.floor(c.z / 2), 3) > 0.82 ? color("#434e75") : null;
  });
  const slab = withOutline(new Mesh(top, toon("#ffffff", { vertexColors: true })));
  slab.position.set((FLOOR.x0 + FLOOR.x1) / 2, -FLOOR.thick / 2, (FLOOR.z0 + FLOOR.z1) / 2);
  group.add(slab);
  for (let i = 0; i < 9; i++) {
    const r = 5 + hash(i, 4, 1) * 4;
    const chunk = withOutline(new Mesh(paint(rock(r, i + 11, 1, 0.3, 0.7), "#4f3f6e", 0.1), toon("#ffffff", { vertexColors: true })));
    chunk.position.set(FLOOR.x0 + 4 + (i % 3) * 9, -FLOOR.thick - r * 0.95 - (i === 4 ? 4 : 0), FLOOR.z0 + 8 + Math.floor(i / 3) * 12);
    group.add(chunk);
  }
  return group;
}

function sky(voidZ: number) {
  const group = new Group();
  const field = stars(2200, 420, 7);
  const big = stars(220, 400, 9);
  (big.material as PointsMaterial).size = 3;
  const n = 900;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const tint = [color("#a26bff"), color("#6fe9ff"), color("#ff8fab"), color("#fff5dc")];
  for (let i = 0; i < n; i++) {
    const arm = i % 3;
    const t = hash(i, 1, 9) * 5;
    const a = t * 1.3 + (arm * Math.PI * 2) / 3;
    const r = 6 + t * 18;
    const s = 4 + t;
    pos.set([Math.cos(a) * r + (hash(i, 2, 9) - 0.5) * s, Math.sin(a) * r * 0.32 + (hash(i, 3, 9) - 0.5) * s * 0.4, (hash(i, 4, 9) - 0.5) * s], i * 3);
    const c = tint[Math.floor(hash(i, 5, 9) * tint.length)];
    col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("color", new BufferAttribute(col, 3));
  const galaxy = new Points(g, new PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }));
  galaxy.position.set(-120, 110, 260);
  galaxy.rotation.set(0.6, 0.4, 0.3);
  const moon = new Mesh(new IcosahedronGeometry(14, 1), toon("moon"));
  moon.position.set(160, 70, 210);
  const nothing = new Mesh(new CircleGeometry(3000, 48), new MeshBasicMaterial({ color: new Color(0, 0, 0) }));
  nothing.position.z = voidZ;
  group.add(field, big, galaxy, moon, nothing);
  return { group, nothing };
}

function booth() {
  const group = new Group();
  const wall = "#5e33a8";
  const front = TABLE.x;
  const depth = front - BOOTH.x0;
  const back = flat(new BoxGeometry(BOOTH.wall, BOOTH.height, BOOTH.z1 - BOOTH.z0), wall);
  back.position.set(BOOTH.x0, BOOTH.height / 2, TABLE.z);
  group.add(back);
  for (const z of [BOOTH.z0, BOOTH.z1]) {
    const side = flat(new BoxGeometry(depth, BOOTH.height, BOOTH.wall), wall);
    side.position.set(BOOTH.x0 + depth / 2, BOOTH.height / 2, z);
    group.add(side);
  }
  const gap = TABLE.r + 0.25;
  const span = BOOTH.z1 - TABLE.z - gap;
  for (const s of [-1, 1]) {
    const piece = flat(new BoxGeometry(BOOTH.wall, BOOTH.height, span), wall);
    piece.position.set(front, BOOTH.height / 2, TABLE.z + s * (gap + span / 2));
    group.add(piece);
  }
  const lintel = flat(new BoxGeometry(BOOTH.wall, BOOTH.height - BOOTH.slot, gap * 2), wall);
  lintel.position.set(front, (BOOTH.height + BOOTH.slot) / 2, TABLE.z);
  group.add(lintel);
  const stripMat = new MeshBasicMaterial({ color: color("#2a2f42"), transparent: true, opacity: 0.55, side: DoubleSide });
  for (let i = 0; i < 16; i++) {
    const strip = new Mesh(new PlaneGeometry(gap * 2 / 16 - 0.02, BOOTH.slot - TABLE.h - 0.05), stripMat);
    strip.rotation.y = Math.PI / 2;
    strip.position.set(front + 0.18, (BOOTH.slot + TABLE.h) / 2 + 0.02, TABLE.z - gap + (i + 0.5) * (gap * 2 / 16));
    group.add(strip);
  }
  const sign = new Mesh(new PlaneGeometry(4, 0.8), card(["UNCLAIMED"], { bg: "#ffcf3f", w: 640, h: 128, size: 80 }));
  sign.rotation.y = Math.PI / 2;
  sign.position.set(front + 0.17, 2.4, TABLE.z);
  group.add(sign);
  return group;
}

function turntable() {
  const group = new Group();
  const g = paint(faceted(new CylinderGeometry(TABLE.r, TABLE.r, TABLE.h, 24)), "#2a2f42", 0.04, (c) =>
    c.y > TABLE.h / 2 - 0.01 && Math.hypot(c.x, c.z) > 0.8 ? (Math.floor(((Math.atan2(c.z, c.x) + Math.PI) / (Math.PI * 2)) * 12) % 2 ? color("#3a4058") : color("#4f556e")) : null,
  );
  const disc = withOutline(new Mesh(g, toon("#ffffff", { vertexColors: true })));
  const hub = flat(new CylinderGeometry(0.7, 0.8, 0.12, 12), "#ffcf3f");
  hub.position.y = TABLE.h / 2 + 0.06;
  group.add(disc, hub);
  group.position.set(TABLE.x, TABLE.h / 2, TABLE.z);
  return group;
}

function crank() {
  const post = flat(new BoxGeometry(0.3, 1.05, 0.3), "#3a4058");
  post.position.set(CRANK.x, 0.525, CRANK.z - 0.25);
  const wheel = new Group();
  const rim = flat(new TorusGeometry(CRANK.r, 0.05, 5, 16), "#ff4d6d");
  wheel.add(rim);
  for (let i = 0; i < 4; i++) {
    const spoke = flat(new BoxGeometry(CRANK.r * 2, 0.05, 0.05), "#ff4d6d");
    spoke.rotation.z = (i * Math.PI) / 4;
    wheel.add(spoke);
  }
  const knob = flat(new CylinderGeometry(0.05, 0.05, 0.22, 8), "#fff5dc");
  knob.rotation.x = Math.PI / 2;
  knob.position.set(CRANK.r, 0, 0.12);
  const hub = flat(new CylinderGeometry(0.09, 0.09, 0.16, 8), "#2a2f42");
  hub.rotation.x = Math.PI / 2;
  wheel.add(knob, hub);
  wheel.position.set(CRANK.x, CRANK.y, CRANK.z);
  return { post, wheel };
}

function scale() {
  const group = new Group();
  const brass = "#d9a35b";
  const post = flat(new CylinderGeometry(0.09, 0.14, SCALE.pivot, 8), brass);
  post.position.set(SCALE.x, SCALE.pivot / 2, SCALE.z);
  const foot = flat(new BoxGeometry(1.2, 0.12, 0.8), "#7a5a2e");
  foot.position.set(SCALE.x, 0.06, SCALE.z);
  const beam = new Group();
  const bar = flat(new BoxGeometry(SCALE.arm * 2 + 0.2, 0.08, 0.1), brass);
  const needle = flat(new ConeGeometry(0.04, 0.5, 4), "#ff4d6d");
  needle.rotation.z = Math.PI;
  needle.position.set(0, -0.3, 0.1);
  beam.add(bar, needle);
  beam.position.set(SCALE.x, SCALE.pivot, SCALE.z);
  const pans = [-1, 1].map(() => {
    const pan = new Group();
    const dish = flat(new CylinderGeometry(SCALE.panR, SCALE.panR * 0.9, 0.08, 16), brass);
    pan.add(dish);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const rod = new Mesh(new CylinderGeometry(0.008, 0.008, SCALE.pivot - SCALE.pan, 4), new MeshBasicMaterial({ color: color("#8a6b3a") }));
      rod.position.set(Math.cos(a) * SCALE.panR * 0.45, (SCALE.pivot - SCALE.pan) / 2, Math.sin(a) * SCALE.panR * 0.45);
      rod.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
      pan.add(rod);
    }
    return pan;
  });
  const weight = new Group();
  for (let i = 0; i < 3; i++) {
    const disk = flat(new CylinderGeometry(0.26 - i * 0.05, 0.27 - i * 0.05, 0.1, 12), "#b8862e", 0.03);
    disk.position.y = 0.09 + i * 0.1;
    weight.add(disk);
  }
  const label = new Mesh(new PlaneGeometry(0.42, 0.14), card([`1 HOUR`], { w: 256, h: 84, bg: "#fff5dc", size: 56 }));
  label.position.set(0, 0.16, 0.275);
  weight.add(label);
  pans[0].add(weight);
  const lid = new Group();
  const glassMat = new MeshBasicMaterial({ color: color("#bfe8ff"), transparent: true, opacity: 0.22, depthWrite: false, side: DoubleSide });
  const glass = new Mesh(new CylinderGeometry(CASE.r, CASE.r, CASE.h, 12, 1, true), glassMat);
  const cap = flat(new CylinderGeometry(CASE.r + 0.02, CASE.r + 0.02, 0.05, 12), brass);
  cap.position.y = CASE.h / 2;
  lid.add(glass, cap);
  lid.position.set(SCALE.x, CASE.y + CASE.h / 2, SCALE.z);
  const stand = flat(new CylinderGeometry(CASE.r + 0.04, CASE.r + 0.06, 0.08, 12), brass);
  stand.position.set(SCALE.x, CASE.y - 0.04, SCALE.z);
  const plate = new Mesh(new PlaneGeometry(0.7, 0.2), card(["UNCLAIMED TIME"], { w: 512, h: 128, bg: "#2a2f42", fg: "#ffcf3f", size: 52 }));
  plate.position.set(SCALE.x, 0.32, SCALE.z + 0.42);
  group.add(post, foot, beam, ...pans, lid, stand, plate);
  return { group, beam, pans, lid, weight: HOUR };
}

export function timeJar() {
  const group = new Group();
  const jar = new Mesh(new CylinderGeometry(0.12, 0.12, 0.26, 10), new MeshBasicMaterial({ color: color("#e9dcb4"), transparent: true, opacity: 0.35, depthWrite: false }));
  const lid = flat(new CylinderGeometry(0.13, 0.13, 0.05, 10), "#d9a35b");
  lid.position.y = 0.15;
  const swirl = new Group();
  for (let i = 0; i < 7; i++) {
    const mote = new Mesh(new IcosahedronGeometry(0.022, 0), new MeshBasicMaterial({ color: color(i % 2 ? "#6fe9ff" : "#fff5dc") }));
    mote.position.set(Math.cos(i * 0.9) * 0.07, -0.09 + i * 0.03, Math.sin(i * 0.9) * 0.07);
    swirl.add(mote);
  }
  const face = new Mesh(new PlaneGeometry(0.12, 0.12), card(["12"], { w: 128, h: 128, bg: "#fff5dc", size: 44 }));
  face.position.z = 0.125;
  group.add(jar, lid, swirl, face);
  group.position.set(SCALE.x, CASE.y + 0.14, SCALE.z);
  return { group, swirl };
}

function chute() {
  const group = new Group();
  const pipe = flat(new CylinderGeometry(0.55, 0.55, 40, 10, 1, true), "#b9c0cf", 0.03);
  pipe.position.set(CHUTE.x, CHUTE.drop + 20.5, CHUTE.z);
  (pipe.material as { side: number }).side = DoubleSide;
  const mouth = flat(new CylinderGeometry(0.75, 0.6, 0.5, 10, 1, true), "#8f96a8");
  mouth.position.set(CHUTE.x, CHUTE.drop + 0.4, CHUTE.z);
  (mouth.material as { side: number }).side = DoubleSide;
  const half = CHUTE.bin / 2;
  for (const s of [-1, 1]) {
    const a = flat(new BoxGeometry(0.1, CHUTE.wall, CHUTE.bin), "#ff8fab");
    a.position.set(CHUTE.x + s * half, CHUTE.wall / 2, CHUTE.z);
    const b = flat(new BoxGeometry(CHUTE.bin, CHUTE.wall, 0.1), "#ff8fab");
    b.position.set(CHUTE.x, CHUTE.wall / 2, CHUTE.z + s * half);
    group.add(a, b);
  }
  const sign = new Mesh(new PlaneGeometry(1.6, 0.5), card(["JUST IN"], { w: 512, h: 160, bg: "#2a2f42", fg: "#fff5dc", size: 100 }));
  sign.position.set(CHUTE.x, CHUTE.drop - 2.6, CHUTE.z + 0.62);
  const bulb = new Mesh(new SphereGeometry(0.12, 8, 6), new MeshBasicMaterial({ color: color("#5a2030") }));
  bulb.position.set(CHUTE.x + 0.95, CHUTE.drop - 2.6, CHUTE.z + 0.62);
  const arm = flat(new BoxGeometry(0.08, CHUTE.drop - 2.3, 0.08), "#3a4058");
  arm.position.set(CHUTE.x + 0.95, (CHUTE.drop - 2.3) / 2, CHUTE.z + 0.55);
  group.add(pipe, mouth, sign, bulb, arm);
  return { group, bulb };
}

function counter() {
  const group = new Group();
  const { x, z, w, d, h } = COUNTER;
  const WOOD = rgb("#7a5a2e");
  const PANEL = rgb("#8d6a38");
  const TOP = rgb("#b07a45");
  const DARK = rgb("#3a2a18");
  const POLE = rgb("#3a4058");
  const BRASS = rgb("#d9a35b");
  const ledger = new Euler(0, 0.3, 0);
  const at = (dx: number, y: number, dz: number) => new Vector3(dx, y, dz).applyEuler(ledger).add(new Vector3(x - 1.4, h + 0.06, z));
  const parts = [
    part(chamferBox(w, h - 0.1, d, 0.04), WOOD, { at: [x, 0.1 + (h - 0.1) / 2, z] }),
    part(slab(w - 0.1, 0.1, d - 0.1), DARK, { at: [x, 0.05, z] }),
    part(slab(w + 0.06, 0.04, d + 0.06), DARK, { at: [x, h - 0.02, z] }),
    part(chamferBox(w + 0.2, 0.06, d + 0.2, 0.02), TOP, { at: [x, h + 0.03, z] }),
    part(chamferBox(0.52, 0.025, 0.38, 0.008), rgb("#115e59"), { at: at(0, 0.0125, 0), rot: ledger }),
    part(chamferBox(4.56, 1.04, 0.05, 0.02), rgb("#2a2f42"), { at: [x, 3.2, z - 0.13] }),
  ];
  for (const s of [-1, 1]) parts.push(part(slab(0.24, 0.02, 0.34), rgb("paper"), { at: at(s * 0.125, 0.035, 0), rot: new Euler(0, 0.3, -s * 0.07, "YXZ") }));
  const panel = (w - 0.5) / 3;
  for (let i = -1; i <= 1; i++) parts.push(part(chamferBox(panel - 0.12, h - 0.42, 0.04, 0.012), PANEL, { at: [x + i * (panel + 0.04), 0.58, z + d / 2 + 0.02] }));
  for (const s of [-1, 1]) {
    const px = x + s * 2.3;
    parts.push(
      part(rod(0.05, 3.6, 8, 0.015), POLE, { at: [px, 1.8, z - 0.15] }),
      part(lathe([[0, 0], [0.12, 0], [0.12, 0.05], [0.07, 0.1], [0, 0.1]], 8, Math.PI / 8), POLE, { at: [px, 0, z - 0.15] }),
      part(lathe([[0, 0], [0.06, 0.02], [0.08, 0.07], [0.05, 0.12], [0, 0.14]], 8), BRASS, { at: [px, 3.6, z - 0.15] }),
    );
  }
  group.add(withOutline(new Mesh(assemble(parts), toon("#ffffff", { vertexColors: true }))));
  const bell = new Group();
  bell.add(
    withOutline(
      new Mesh(
        assemble([
          part(lathe([[0, 0], [0.14, 0], [0.135, 0.025], [0, 0.03]], 10), rgb("#2a2f42")),
          part(lathe([[0, 0.03], [0.115, 0.03], [0.11, 0.07], [0.085, 0.115], [0.045, 0.135], [0, 0.14]], 10), BRASS),
          part(rod(0.012, 0.05, 6, 0), BRASS, { at: [0, 0.16, 0] }),
          part(lathe([[0, 0], [0.03, 0], [0.03, 0.015], [0, 0.02]], 8), BRASS, { at: [0, 0.185, 0] }),
        ]),
        toon("#ffffff", { vertexColors: true }),
      ),
    ),
  );
  bell.position.set(x + 1.5, h + 0.06, z);
  const sign = new Mesh(new PlaneGeometry(4.4, 0.9), card(["LOST & FOUND"], { w: 1024, h: 210, bg: "#115e59", fg: "#fff5dc", size: 140 }));
  sign.position.set(x, 3.2, z - 0.1);
  group.add(bell, sign);
  return { group, bell };
}

const BOXES = ["SOCKS (L)", "SOCKS (R)", "UMBRELLAS", "PENS", "TRAINS OF", "THOUGHT", "KEYS", "1977", "WHERE I PUT", "THAT THING", "HATS", "MARBLES", "TV REMOTES", "PATIENCE", "SPARE BUTTONS"];

function shelves() {
  const group = new Group();
  let k = 0;
  for (const span of SHELF_SPANS) {
    const len = span.z1 - span.z0;
    const mid = (span.z0 + span.z1) / 2;
    const face = span.x > 0 ? -1 : 1;
    for (const y of SHELVES.rows) {
      const board = flat(new BoxGeometry(SHELVES.depth, 0.06, len), "#9a6a3a");
      board.position.set(span.x, y, mid);
      group.add(board);
      for (let i = 0; i < 3; i++) {
        if (hash(k, y, 7) > 0.75) {
          k++;
          continue;
        }
        const bw = 0.7 + hash(k, 1, 2) * 0.3;
        const bh = 0.5 + hash(k, 2, 3) * 0.3;
        const crate = flat(new BoxGeometry(0.8, bh, bw), "#c9a06a", 0.08);
        const z = span.z0 + 0.7 + i * ((len - 1.4) / 2);
        crate.position.set(span.x, y + 0.03 + bh / 2, z);
        crate.rotation.y = (hash(k, 3, 4) - 0.5) * 0.2;
        const label = new Mesh(new PlaneGeometry(0.6, 0.22), card([BOXES[k % BOXES.length]], { w: 384, h: 140, bg: "#fff5dc", size: 54, font: "500" }));
        label.rotation.y = (face * Math.PI) / 2;
        label.position.set(face * 0.41, 0, 0);
        crate.add(label);
        group.add(crate);
        k++;
      }
    }
    for (const z of [span.z0, span.z1]) {
      const upright = flat(new BoxGeometry(SHELVES.depth, 2.8, 0.08), "#5c3d22");
      upright.position.set(span.x, 1.4, z);
      group.add(upright);
    }
  }
  return group;
}

function endSign() {
  const group = new Group();
  const post = flat(new BoxGeometry(0.14, 1.6, 0.14), "#3a4058");
  post.position.set(SIGN.x, 0.8, SIGN.z);
  const board = new Mesh(new PlaneGeometry(1.5, 0.75), card(["PLEASE DO NOT", "LEAVE ITEMS", "PAST THE END"], { w: 512, h: 256, bg: "#fff5dc", size: 50 }));
  board.position.set(SIGN.x, 1.75, SIGN.z + 0.08);
  const backing = flat(new BoxGeometry(1.56, 0.81, 0.06), "#ffcf3f");
  backing.position.set(SIGN.x, 1.75, SIGN.z + 0.03);
  group.add(post, backing, board);
  return group;
}

export function newStar() {
  const group = new Group();
  const core = new Mesh(new IcosahedronGeometry(1.4, 0), new MeshBasicMaterial({ color: color("#fff5a8") }));
  const halo = new Mesh(new SphereGeometry(2.4, 12, 8), new MeshBasicMaterial({ color: color("#ffe36b"), transparent: true, opacity: 0.06, blending: AdditiveBlending, depthWrite: false }));
  group.add(core, halo);
  group.position.set(-6, 16, END_Z - 26);
  return group;
}

export function rainbow() {
  const group = new Group();
  ["#ff4d6d", "#ff8f3f", "#ffcf3f", "#7fe283", "#2fc6b3", "#6f8bff", "#a26bff"].forEach((c, i) => {
    const band = new Mesh(new TorusGeometry(16 - i * 0.55, 0.3, 4, 48, Math.PI), new MeshBasicMaterial({ color: color(c), transparent: true, opacity: 0.85 }));
    group.add(band);
  });
  group.position.set(0, -6, END_Z - 14);
  return group;
}

export function gloveModel() {
  const group = new Group();
  const palm = flat(new BoxGeometry(0.13, 0.05, 0.15), "#e8edff");
  const cuff = flat(new CylinderGeometry(0.075, 0.085, 0.12, 8), "#cfd6f2");
  cuff.rotation.x = Math.PI / 2;
  cuff.position.z = 0.13;
  group.add(palm, cuff);
  for (let i = 0; i < 4; i++) {
    const finger = flat(new CylinderGeometry(0.016, 0.018, 0.08, 5), "#e8edff");
    finger.rotation.x = Math.PI / 2;
    finger.position.set(-0.045 + i * 0.03, 0, -0.11);
    group.add(finger);
  }
  const thumb = flat(new CylinderGeometry(0.018, 0.02, 0.07, 5), "#e8edff");
  thumb.rotation.set(Math.PI / 2, 0, 0.9);
  thumb.position.set(0.08, 0, -0.03);
  group.add(thumb);
  return group;
}

export function cameraModel() {
  const group = new Group();
  const bodyBox = flat(new BoxGeometry(0.12, 0.11, 0.11), "#c3c9d6", 0.03);
  const lens = flat(new CylinderGeometry(0.04, 0.045, 0.08, 10), "#2a2f42");
  lens.rotation.x = Math.PI / 2;
  lens.position.z = -0.09;
  const back = flat(new BoxGeometry(0.11, 0.1, 0.03), "#2a2f42");
  back.position.z = 0.07;
  const knob = flat(new CylinderGeometry(0.018, 0.018, 0.025, 8), "#2a2f42");
  knob.rotation.z = Math.PI / 2;
  knob.position.x = 0.07;
  group.add(bodyBox, lens, back, knob);
  return group;
}

export function spatulaModel() {
  const group = new Group();
  const handle = flat(new BoxGeometry(0.025, 0.018, 0.24), "#2a2f42");
  handle.position.z = 0.09;
  const blade = flat(new BoxGeometry(0.09, 0.008, 0.12), "#b9c0cf", 0.02);
  blade.position.z = -0.09;
  group.add(handle, blade);
  return group;
}

export function toolbagModel() {
  const group = new Group();
  const bag = flat(new BoxGeometry(0.5, 0.26, 0.24), "#e8edff");
  const strap = flat(new TorusGeometry(0.11, 0.015, 4, 10, Math.PI), "#cfd6f2");
  strap.position.y = 0.13;
  const patch = flat(new BoxGeometry(0.14, 0.1, 0.005), "#ff4d6d");
  patch.position.set(0.1, 0, 0.122);
  group.add(bag, strap, patch);
  return group;
}

export function golfBallModel() {
  return new Group().add(flat(new IcosahedronGeometry(0.035, 1), "#fffdf6", 0.04));
}

export function sockModel() {
  const group = new Group();
  const leg = flat(new CylinderGeometry(0.045, 0.045, 0.2, 7), "#ff8fab");
  const foot = flat(new CylinderGeometry(0.045, 0.04, 0.14, 7), "#ff8fab");
  foot.rotation.x = Math.PI / 2;
  foot.position.set(0, -0.09, -0.05);
  const stripe = flat(new CylinderGeometry(0.047, 0.047, 0.03, 7), "#5e33a8");
  stripe.position.y = 0.07;
  group.add(leg, foot, stripe);
  return group;
}

export function umbrellaModel() {
  const group = new Group();
  const shaft = flat(new CylinderGeometry(0.012, 0.012, 0.8, 5), "#2a2f42");
  const canopy = flat(new ConeGeometry(0.09, 0.55, 8), "#ffcf3f");
  canopy.position.y = 0.05;
  const hook = flat(new TorusGeometry(0.05, 0.012, 4, 8, Math.PI), "#2a2f42");
  hook.position.set(0.05, -0.4, 0);
  hook.rotation.z = Math.PI;
  group.add(shaft, canopy, hook);
  return group;
}

export function keysModel() {
  const group = new Group();
  const ring = flat(new TorusGeometry(0.035, 0.006, 4, 10), "#c3c9d6");
  ring.rotation.x = Math.PI / 2;
  group.add(ring);
  for (let i = 0; i < 3; i++) {
    const key = flat(new BoxGeometry(0.014, 0.006, 0.08), i === 1 ? "#d9a35b" : "#c3c9d6", 0.03);
    key.position.set(Math.cos(i * 2.1) * 0.06, 0, Math.sin(i * 2.1) * 0.06);
    key.rotation.y = -i * 2.1 + Math.PI / 2;
    group.add(key);
  }
  return group;
}

export function buildScene(o: { bigger: boolean }) {
  const root = new Group();
  const space = sky(o.bigger ? VOID.far : VOID.near);
  const scaleParts = scale();
  const cr = crank();
  const ch = chute();
  const desk = counter();
  const table = turntable();
  root.add(floor(), space.group, booth(), table, cr.post, cr.wheel, scaleParts.group, ch.group, desk.group, shelves(), endSign());
  return { root, nothing: space.nothing, table, wheel: cr.wheel, scale: scaleParts, bulb: ch.bulb, bell: desk.bell };
}
