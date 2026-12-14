import * as THREE from "three";
import { CARD_HEIGHT, CARD_WIDTH, type CardLayout } from "../terrain";
import { LOFT, STEEL, WOOD, battens, brickBox, brickTexture, type Solid } from "../scene/loft";
import { faceted, jitter, mix, radialTexture, shade, toon } from "../scene/look";

export const ROOM = { half: 1.2, wall: 0.15, height: 2.6, crate: 0.8, fence: 0.1 };
export const LEAF = { hinge: LOFT.doorHalf + 0.02, width: LOFT.doorHalf * 2 + 0.04, height: 2.43, thick: 0.06, face: 0.73, open: Math.PI / 2 };

type At = (x: number, s: number, a: number) => THREE.Vector3;

export function buildStage(at: At, layout: CardLayout) {
  const { deck, room } = LOFT;
  const w = CARD_WIDTH[layout];
  const h = CARD_HEIGHT[layout];
  const group = new THREE.Group();
  const solids: Solid[] = [];
  const block = (x: [number, number], s: [number, number], a: [number, number], material: THREE.Material | null, geometry?: THREE.BufferGeometry, solid = true) => {
    const center = at((x[0] + x[1]) / 2, (s[0] + s[1]) / 2, (a[0] + a[1]) / 2);
    const size = new THREE.Vector3(x[1] - x[0], s[1] - s[0], a[1] - a[0]);
    let mesh: THREE.Mesh | null = null;
    if (material) {
      mesh = new THREE.Mesh(geometry ?? new THREE.BoxGeometry(size.x, size.y, size.z), material);
      mesh.position.copy(center);
      group.add(mesh);
    }
    if (solid) solids.push({ center, size });
    return mesh;
  };
  const bricks = brickTexture();
  const brick = (x: [number, number], s: [number, number], a: [number, number]) => block(x, s, a, toon({ color: [1, 1, 1], map: bricks }), brickBox(x[1] - x[0], s[1] - s[0], a[1] - a[0]));

  const outer = ROOM.half + ROOM.wall;
  const back = -room - ROOM.wall;
  const top = deck + ROOM.height;
  const panel = 0.03;
  brick([-outer, -ROOM.half], [back, 0.2], [panel, top]);
  brick([ROOM.half, outer], [back, 0.2], [panel, top]);
  brick([-outer, outer], [back, -room], [panel, top]);
  brick([-outer, outer], [back, 0.2], [top, top + ROOM.wall]);
  block([-ROOM.half, ROOM.half], [-room, 0.2], [panel, deck - 0.15], null);
  block([-ROOM.half, ROOM.half], [-room, 0.2], [deck - 0.15, deck], toon({ color: shade(WOOD, 0.8), lit: false }));
  const lining = toon({ color: mix("berry", "night", 0.55), lit: false });
  block([-ROOM.half, -ROOM.half + 0.01], [-room, 0.2], [deck, top], lining, undefined, false);
  block([ROOM.half - 0.01, ROOM.half], [-room, 0.2], [deck, top], lining, undefined, false);
  block([-ROOM.half, ROOM.half], [-room, -room + 0.01], [deck, top], lining, undefined, false);
  block([-ROOM.half, ROOM.half], [-room, 0.2], [top - 0.01, top], toon({ color: mix("plum-deep", "night", 0.3), lit: false }), undefined, false);

  const table = toon({ color: WOOD, lit: false });
  block([-0.75, 0.75], [-room, -room + 0.42], [deck, deck + 0.78], table);
  const mirror = block([-0.5, 0.5], [-room, -room + 0.02], [deck + 1.0, deck + 2.0], toon({ color: mix("starlight", "dusk", 0.35), lit: false }), undefined, false)!;
  const bulbGeometry = new THREE.IcosahedronGeometry(0.045, 0);
  const bulbs: (THREE.ShaderMaterial & { uniforms: { uGlow: { value: number } } })[] = [];
  const ring: [number, number][] = [];
  for (let i = 0; i < 5; i++) ring.push([-0.56 + i * 0.28, deck + 2.06]);
  for (let i = 1; i < 4; i++) ring.push([-0.56, deck + 2.06 - i * 0.27], [0.56, deck + 2.06 - i * 0.27]);
  for (const [x, a] of ring) {
    const mat = toon({ color: "gold", glow: 0.1 }) as (typeof bulbs)[number];
    const bulb = new THREE.Mesh(bulbGeometry, mat);
    bulb.position.copy(at(x, -room + 0.05, a));
    group.add(bulb);
    bulbs.push(mat);
  }
  const star = new THREE.Mesh(starGeometry(0.17), toon({ color: "gold", glow: 0.45 }));
  star.position.copy(at(0, -room + 0.06, deck + 1.72));
  star.rotation.x = -Math.PI / 2;
  group.add(star);

  const pivot = new THREE.Group();
  pivot.position.copy(at(LEAF.hinge, LEAF.face, deck + 0.02 + LEAF.height / 2));
  group.add(pivot);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(LEAF.width, LEAF.thick, LEAF.height), toon({ color: mix("berry", "night", 0.3) }));
  leaf.position.x = -LEAF.width / 2;
  pivot.add(leaf);
  const brass = toon({ color: "gold", glow: 0.4 });
  const knob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0), brass);
  knob.position.set(-LEAF.width + 0.16, -0.07, 0.1);
  pivot.add(knob);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 0.2), brass);
  plate.position.set(-LEAF.width + 0.16, -0.035, 0.02);
  pivot.add(plate);
  const leafSolid: Solid = { center: at(LEAF.hinge - LEAF.width / 2, LEAF.face, deck + 0.02 + LEAF.height / 2), size: new THREE.Vector3(LEAF.width, 0.12, LEAF.height) };

  const spill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...mix("gold", "night", 0.4), THREE.SRGBColorSpace), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
  );
  spill.position.copy(at(0, 1.5, deck + 0.01));
  group.add(spill);

  const crate = faceted(new THREE.BoxGeometry(ROOM.crate - 0.02, ROOM.crate - 0.02, ROOM.crate - 0.02).toNonIndexed(), (_c, f) => shade(WOOD, 1.25 * jitter(f * 1.3 + 2)));
  const crateMat = toon({ vertexColors: true });
  const stack = (x: [number, number], s: [number, number], floor: number, count: number) => {
    for (let k = 0; k < count; k++) {
      const m = new THREE.Mesh(crate, crateMat);
      m.position.copy(at((x[0] + x[1]) / 2, (s[0] + s[1]) / 2, floor + ROOM.crate * (k + 0.5)));
      m.rotation.z = (k - 1) * 0.06;
      group.add(m);
    }
    block(x, s, [floor, floor + ROOM.crate * count], null);
  };
  const c = ROOM.crate;
  stack([-ROOM.half, -ROOM.half + c], [back - c, back], panel, 3);
  stack([-ROOM.half + c, -ROOM.half + 2 * c], [back - c, back], panel, 2);
  stack([-ROOM.half + 2 * c, -ROOM.half + 3 * c], [back - c, back], panel, 1);

  solids.push(...battens(layout));
  const slab = cardOutline(layout).flatMap(([x, y]) => [new THREE.Vector3(x, y, -0.03), new THREE.Vector3(x, y, 0.17)]);

  const corners = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ].map(([sx, sy], i) => {
    const socket = new THREE.Group();
    socket.position.set(sx * (w / 2 - CORNER.inset), sy * (h / 2 - CORNER.inset), -0.03);
    socket.rotation.x = -Math.PI / 2;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.22, 8), toon({ color: STEEL }));
    base.position.y = 0.11;
    const glow = toon({ color: "gold", glow: 0.1 }) as (typeof bulbs)[number];
    const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(CORNER.bulb, 1), glow);
    bulb.position.y = 0.22 + CORNER.bulb * 0.9;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.3 }));
    halo.scale.setScalar(3.2);
    halo.position.y = bulb.position.y;
    socket.add(base, bulb, halo);
    group.add(socket);
    solids.push({ center: socket.position.clone().setZ(-0.03 - CORNER.post / 2), size: new THREE.Vector3(0.7, 0.7, CORNER.post) });
    return { socket, bulb, glow, halo: halo.material as THREE.SpriteMaterial, index: i };
  });

  const tag = new THREE.Group();
  const card = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.012), toon({ color: "moonlit", glow: 0.25 }));
  const hole = new THREE.Mesh(new THREE.IcosahedronGeometry(0.018, 0), toon({ color: "berry" }));
  hole.position.set(-0.07, 0, -0.008);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.16, 4), toon({ color: STEEL }));
  string.position.set(-0.13, 0.03, 0);
  string.rotation.z = 1.1;
  tag.add(card, hole, string);
  tag.position.copy(at(-outer - 0.6, back - 0.45, panel + 0.05));
  tag.rotation.set(0.35, 0, 0.4);
  group.add(tag);

  return { group, solids, slab, corners, pivot, leaf, leafSolid, bulbs, star, spill, tag, mirror };
}

export const CORNER = { inset: 3.2, bulb: 0.36, post: 0.95, reach: 1.5 };

export function cardOutline(layout: CardLayout, segments = 6): [number, number][] {
  const w = CARD_WIDTH[layout];
  const h = CARD_HEIGHT[layout];
  const r = Math.min(w, h) * 0.04;
  const out: [number, number][] = [];
  for (const [cx, cy, a0] of [
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, Math.PI / 2],
    [-w / 2 + r, -h / 2 + r, Math.PI],
    [w / 2 - r, -h / 2 + r, (3 * Math.PI) / 2],
  ])
    for (let i = 0; i <= segments; i++) {
      const a = a0 + (i / segments) * (Math.PI / 2);
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  return out;
}

let halo: THREE.Texture | null = null;
const haloTexture = () =>
  (halo ??= radialTexture([
    [0, "rgba(255,240,190,1)"],
    [0.25, "rgba(255,207,63,0.55)"],
    [1, "rgba(255,207,63,0)"],
  ]));

function starGeometry(radius: number) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? radius * 0.45 : radius;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false });
}

export type Stage = ReturnType<typeof buildStage>;
