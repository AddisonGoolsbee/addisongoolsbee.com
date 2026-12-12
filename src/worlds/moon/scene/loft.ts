import * as THREE from "three";
import { CARD_HEIGHT, CARD_WIDTH, LOFT_REACH, type CardLayout } from "../terrain";
import { faceted, jitter, mix, radialTexture, shade, toon, type Tint } from "./look";

const LOFT = { deck: 0.6, half: 1.3, length: 10, door: 0.85, doorHalf: 0.7, cage: 6, pulley: 3.4 };

const STEEL = mix("dusk", "muted", 0.4);
const WOOD: Tint = [0.55, 0.4, 0.27];
const HEMP: Tint = [0.85, 0.74, 0.52];

export interface Solid {
  center: THREE.Vector3;
  size: THREE.Vector3;
}

function brickTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 82;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#3d1f17";
  ctx.fillRect(0, 0, 128, 82);
  const rows: [number, string[]][] = [
    [0, ["#6b3426", "#73392a"]],
    [41, ["#5e2d21", "#6b3426", "#73392a"]],
  ];
  rows.forEach(([y, colors], r) =>
    colors.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(3 + i * 64 - (r ? 32 : 0), y + 3, 58, 35);
    }),
  );
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function brickBox(x: number, y: number, z: number) {
  const g = new THREE.BoxGeometry(x, y, z);
  const uv = g.getAttribute("uv");
  const spans = [
    [z, y],
    [z, y],
    [x, z],
    [x, z],
    [x, y],
    [x, y],
  ];
  for (let f = 0; f < 6; f++)
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * spans[f][0]) / 0.5, (uv.getY(i) * spans[f][1]) / 0.32);
    }
  return g;
}

const lumpy = (radius: number, color: Tint, seed: number) =>
  faceted(new THREE.IcosahedronGeometry(radius, 1), (_c, f) => shade(color, jitter(f + seed) * 0.95));

export function buildCardBack(layout: CardLayout) {
  const w = CARD_WIDTH[layout];
  const h = CARD_HEIGHT[layout];
  const group = new THREE.Group();
  const r = Math.min(w, h) * 0.04;
  const outline = new THREE.Shape();
  outline.moveTo(-w / 2 + r, -h / 2);
  outline.lineTo(w / 2 - r, -h / 2);
  outline.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  outline.lineTo(w / 2, h / 2 - r);
  outline.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  outline.lineTo(-w / 2 + r, h / 2);
  outline.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  outline.lineTo(-w / 2, -h / 2 + r);
  outline.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const back = new THREE.Mesh(new THREE.ShapeGeometry(outline, 4), toon({ color: mix("paper-dim", "muted", 0.35) }));
  back.rotation.y = Math.PI;
  back.position.z = -0.03;
  group.add(back);
  const batten = toon({ color: WOOD });
  const t = 1.2;
  const add = (x: number, y: number, sx: number, sy: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.5), batten);
    m.position.set(x, y, -0.75);
    group.add(m);
  };
  add(0, h / 2 - r, w - 2 * r, t);
  add(0, -h / 2 + r, w - 2 * r, t);
  add(-w / 2 + r, 0, t, h - 2 * r);
  add(w / 2 - r, 0, t, h - 2 * r);
  const toggles = Math.round(h / 40);
  for (let i = 1; i < toggles; i++) add(0, -h / 2 + (h * i) / toggles, w - 2 * r, t * 0.8);
  add(0, 0, t * 0.8, h - 2 * r);
  return group;
}

export function buildLoft(layout: CardLayout) {
  const edge = -CARD_HEIGHT[layout] / 2;
  const at = (x: number, s: number, a: number) => new THREE.Vector3(x, edge - s, -a);
  const group = new THREE.Group();
  const solids: Solid[] = [];
  const { deck, half, length, cage, pulley } = LOFT;
  const block = (x: [number, number], s: [number, number], a: [number, number], material: THREE.Material | null, solid = true, geometry?: THREE.BufferGeometry) => {
    const center = at((x[0] + x[1]) / 2, (s[0] + s[1]) / 2, (a[0] + a[1]) / 2);
    const size = new THREE.Vector3(x[1] - x[0], s[1] - s[0], a[1] - a[0]);
    if (material) {
      const m = new THREE.Mesh(geometry ?? new THREE.BoxGeometry(size.x, size.y, size.z), material);
      m.position.copy(center);
      group.add(m);
    }
    if (solid) solids.push({ center, size });
  };

  const steel = toon({ color: STEEL });
  const grate = toon({ color: mix("muted", "starlight", 0.2) });
  block([-half, half], [0.2, length], [deck - 0.15, deck], grate);
  for (const x of [-half + 0.08, half - 0.08]) block([x - 0.08, x + 0.08], [0.2, length], [deck - 0.35, deck - 0.15], steel, false);
  for (let s = 1.4; s < length; s += 1.6) block([-half, half], [s - 0.05, s + 0.05], [deck - 0.3, deck - 0.15], steel, false);
  for (const x of [-1.1, 1.1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 5), steel);
    const a = at(x, 0.4, deck - 0.3);
    const b = at(x, -7, 0.5);
    strut.position.copy(a).add(b).multiplyScalar(0.5);
    strut.scale.y = a.distanceTo(b);
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    group.add(strut);
  }

  const rail = toon({ color: mix("gold", "dusk", 0.35) });
  for (const x of [-half, half]) {
    for (let s = 1.3; s <= length + 0.01; s += 1.45) block([x - 0.04, x + 0.04], [s - 0.04, s + 0.04], [deck, deck + 1.1], rail, false);
    block([x - 0.04, x + 0.04], [0.7, length], [deck + 1.05, deck + 1.13], rail, false);
    block([x - 0.03, x + 0.03], [0.7, length], [deck + 0.55, deck + 0.6], rail, false);
    block([x - 0.05, x + 0.05], [0.2, length + 0.1], [deck, deck + cage], null);
  }
  block([-half, half], [length - 0.04, length + 0.04], [deck + 1.05, deck + 1.13], rail, false);
  block([-half, half], [length - 0.03, length + 0.03], [deck + 0.55, deck + 0.6], rail, false);
  block([-half, half], [length, length + 0.1], [deck, deck + cage], null);

  const bricks = brickTexture();
  const brick = (x: [number, number], s: [number, number], a: [number, number]) => block(x, s, a, toon({ color: [1, 1, 1], map: bricks }), true, brickBox(x[1] - x[0], s[1] - s[0], a[1] - a[0]));
  brick([-1.6, -LOFT.doorHalf - 0.05], [0.2, 0.7], [deck, deck + 3.3]);
  brick([LOFT.doorHalf + 0.05, 1.6], [0.2, 0.7], [deck, deck + 3.3]);
  brick([-LOFT.doorHalf - 0.05, LOFT.doorHalf + 0.05], [0.2, 0.7], [deck + 2.5, deck + 3.3]);
  block([-1.6, 1.6], [-0.1, 0.3], [deck, deck + cage], null);
  const beyond = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 2.5),
    new THREE.MeshBasicMaterial({
      map: radialTexture([
        [0, "rgba(255,214,150,1)"],
        [0.55, "rgba(170,96,52,1)"],
        [1, "rgba(52,28,20,1)"],
      ]),
    }),
  );
  beyond.position.copy(at(0, 0.32, deck + 1.25));
  beyond.rotation.x = Math.PI / 2;
  group.add(beyond);
  const spill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...mix("gold", "night", 0.4), THREE.SRGBColorSpace), transparent: true, opacity: 0.22, depthWrite: false }),
  );
  spill.position.copy(at(0, 1.5, deck + 0.01));
  group.add(spill);
  const doorMat = toon({ color: mix("berry", "night", 0.62) });
  block([LOFT.doorHalf + 0.06, LOFT.doorHalf + 0.12], [0.72, 2.12], [deck + 0.02, deck + 2.45], doorMat);
  block([LOFT.doorHalf + 0.02, LOFT.doorHalf + 0.06], [1.1, 1.9], [deck + 1.0, deck + 1.08], rail, false);
  const lamp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialTexture([
        [0, "rgba(255,255,255,1)"],
        [0.25, "rgba(255,207,63,0.75)"],
        [1, "rgba(255,207,63,0)"],
      ]),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  lamp.scale.setScalar(1.4);
  lamp.position.copy(at(0, 0.85, deck + 3.0));
  group.add(lamp);

  block([0.98, 1.14], [9.72, 9.88], [deck, deck + pulley + 0.1], steel);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1), steel);
  const armFrom = at(1.06, 9.8, deck + pulley);
  const armTo = at(0, LOFT_REACH, deck + pulley);
  arm.position.copy(armFrom).add(armTo).multiplyScalar(0.5);
  arm.scale.z = armFrom.distanceTo(armTo) + 0.1;
  arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), armTo.clone().sub(armFrom).normalize());
  group.add(arm);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 5, 12), steel);
  wheel.position.copy(at(0, LOFT_REACH, deck + pulley - 0.22));
  wheel.rotation.y = Math.PI / 2;
  group.add(wheel);
  const bag = new THREE.Mesh(lumpy(0.32, WOOD, 3), toon({ vertexColors: true }));
  bag.scale.set(1, 0.8, 1.25);
  bag.position.copy(at(0.55, 10.7, deck + 1.9));
  group.add(bag);
  const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 4), toon({ color: HEMP }));
  tie.position.copy(at(0.55, 10.7, deck + 2.75));
  tie.rotation.x = Math.PI / 2;
  group.add(tie);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 3, 6), new THREE.MeshBasicMaterial({ visible: false }));
  grip.position.copy(at(0, LOFT_REACH, deck + 1.2));
  grip.rotation.x = Math.PI / 2;
  group.add(grip);

  return {
    group,
    solids,
    grip,
    top: at(0, LOFT_REACH, deck + pulley - 0.44),
    arrive: at(0, 2.2, deck),
    end: at(0, length - 0.8, deck),
    out: new THREE.Vector3(0, -1, 0),
    up: new THREE.Vector3(0, 0, -1),
    region: [at(-1.8, -0.3, deck - 1), at(1.8, length + 0.5, deck + cage)],
    door: (local: THREE.Vector3) => edge - local.y < LOFT.door && Math.abs(local.x) < LOFT.doorHalf && -local.z > deck - 0.3 && -local.z < deck + 2.5,
  };
}

export function buildRopeFoot() {
  const group = new THREE.Group();
  const wood = toon({ color: WOOD });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.3, 6), wood);
  post.position.y = 0.6;
  group.add(post);
  const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.08), toon({ color: STEEL }));
  cleat.position.set(0, 0.95, 0.1);
  group.add(cleat);
  const bag = new THREE.Mesh(lumpy(0.3, WOOD, 7), toon({ vertexColors: true }));
  bag.scale.set(1, 0.75, 1.2);
  bag.position.set(0.42, 0.2, 0.15);
  group.add(bag);
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 4, 12), toon({ color: HEMP }));
  coil.rotation.x = Math.PI / 2;
  coil.position.set(-0.38, 0.05, 0.2);
  group.add(coil);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.6, 6), new THREE.MeshBasicMaterial({ visible: false }));
  grip.position.y = 1.4;
  group.add(grip);
  return { group, grip, anchor: new THREE.Vector3(0, 1.25, 0) };
}

export function buildRope() {
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 5, 1, true), toon({ color: HEMP }));
  rope.frustumCulled = false;
  const y = new THREE.Vector3(0, 1, 0);
  const d = new THREE.Vector3();
  return {
    rope,
    span(from: THREE.Vector3, to: THREE.Vector3) {
      d.subVectors(to, from);
      rope.position.copy(from).addScaledVector(d, 0.5);
      rope.scale.set(1, d.length(), 1);
      rope.quaternion.setFromUnitVectors(y, d.normalize());
    },
  };
}
