import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  TorusGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
} from "three";
import { TriMesh, box, type World } from "../../engine/physics3d";
import { faceted, hash, paint, rock, toon, withOutline } from "../../engine/style";
import { assemble, beam, box as slab, chamferBox, lathe, part, rgb, type RGB } from "../../engine/style/shapes";
import { COMET, WELL } from "./routes";

export const DEG = Math.PI / 180;
const Y = new Vector3(0, 1, 0);

export const TOWER = {
  outer: 2.6,
  wall: 0.3,
  floor: 4.6,
  steps: 18,
  start: 60 * DEG,
  per: 20 * DEG,
  stepIn: 0.45,
  stepOut: 2.15,
  glass: 5.5,
  roof: 7.4,
  door: 1.1,
};
export const RISE = TOWER.floor / TOWER.steps;
export const FLOOR_FROM = TOWER.start + TOWER.steps * TOWER.per - 2 * Math.PI;
export const FLOOR_TO = TOWER.start + 10 * TOWER.per;
export const SPAWN = new Vector3(0, 0.05, 15.4);
export const ISLE = 9.6;
export const GALLERY_SIDE = Math.round(COMET.bearing / (Math.PI / 4)) % 8;
const JETTY_END = SPAWN.z + 1.2;
const LANDING = { x0: -0.85, x1: WELL.x + 1.65, z1: WELL.z + 1.15, hole: 0.6 };

export const at = (angle: number, r: number, y: number) => new Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r);
const yawQ = (a: number) => new Quaternion().setFromAxisAngle(Y, a);

export function mesh(geometry: BufferGeometry, material: Material, outline = true) {
  const m = new Mesh(faceted(geometry), material);
  return outline ? withOutline(m) : m;
}

export interface Built {
  group: Group;
  backDoor: { hinge: Group; leaf: Mesh; glow: Mesh };
}

export function solid(world: World, size: [number, number, number], position: Vector3, yaw = 0, friction = 0.8) {
  return world.add({ shape: box(...size), kind: "static", position, quaternion: yawQ(yaw), friction });
}

function islet() {
  const profile = [
    [0.01, -10.5],
    [2.6, -8.2],
    [5.4, -5.6],
    [7.8, -3.1],
    [9.2, -1.3],
    [ISLE + 0.2, -0.35],
    [ISLE, 0],
    [6, 0],
    [0.01, 0],
  ].map(([x, y]) => new Vector2(x, y));
  const g = new LatheGeometry(profile, 15);
  const pos = g.getAttribute("position");
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    const a = Math.atan2(v.x, v.z);
    const k = Math.round(((a + Math.PI) / (2 * Math.PI)) * 15) % 15;
    const r = Math.hypot(v.x, v.z);
    const wobble = 1 + 0.12 * (hash(k, 3, 1) - 0.5) * Math.min(1, r / 4);
    const drop = v.y < -0.2 ? (hash(k, Math.round(v.y), 7) - 0.5) * 0.9 : 0;
    pos.setXYZ(i, v.x * wobble, v.y + drop, v.z * wobble);
  }
  const geometry = paint(faceted(g), "dusk", 0.1, (c) => (c.y > -0.05 ? null : c.y > -2.2 ? toon("muted").color : toon("night").color));
  const grass = paint(faceted(new CylinderGeometry(ISLE - 0.15, ISLE - 0.15, 0.02, 15)), "#3d4a78", 0.12);
  return { geometry, grass };
}

function annular(from: number, to: number, inner: number, outer: number, depth: number) {
  const s = new Shape();
  const n = Math.max(3, Math.round((to - from) / (10 * DEG)));
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    if (i === 0) s.moveTo(Math.sin(a) * outer, -Math.cos(a) * outer);
    else s.lineTo(Math.sin(a) * outer, -Math.cos(a) * outer);
  }
  for (let i = n; i >= 0; i--) {
    const a = from + ((to - from) * i) / n;
    s.lineTo(Math.sin(a) * inner, -Math.cos(a) * inner);
  }
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}

export function buildIsland(world: World): Built {
  const group = new Group();
  const isle = islet();
  const ground = withOutline(new Mesh(isle.geometry, toon("#ffffff", { vertexColors: true })));
  group.add(ground);
  ground.updateMatrixWorld(true);
  world.addMesh(TriMesh.fromGeometry(isle.geometry, ground.matrixWorld));
  const moss = new Mesh(isle.grass, toon("#ffffff", { vertexColors: true }));
  moss.position.y = 0.005;
  group.add(moss);

  const WALL = rgb("moonlit");
  const STRIPE = rgb("lagoon-deep");
  const INK = rgb("ink");
  const ROOF = rgb("berry");
  const GOLD = rgb("gold");
  const side = 2 * TOWER.outer * Math.tan(Math.PI / 8) + 0.02;
  const mid = TOWER.outer - TOWER.wall / 2;
  const doorSide = (side - TOWER.door) / 2;
  const bands: [number, number, RGB][] = [
    [0, 1.5, WALL],
    [1.5, 2.3, STRIPE],
    [2.3, 3.6, WALL],
    [3.6, 4.6, STRIPE],
  ];
  const shell: BufferGeometry[] = [];
  const frame: BufferGeometry[] = [];
  const paneMat = new MeshStandardMaterial({ color: "#a8f0dd", transparent: true, opacity: 0.06, roughness: 0.1 });
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const q = yawQ(a);
    const put = (g: BufferGeometry, tint: RGB, x: number, y: number, r = mid) => shell.push(part(g, tint, { at: at(a, r, y).add(new Vector3(x, 0, 0).applyQuaternion(q)), rot: [0, a, 0] }));
    const corner = a + Math.PI / 8;
    const cr = TOWER.outer / Math.cos(Math.PI / 8);
    shell.push(part(chamferBox(0.2, TOWER.floor - 0.3, 0.2, 0.05), WALL, { at: at(corner, cr - 0.05, 0.3 + (TOWER.floor - 0.3) / 2), rot: [0, corner, 0] }));
    frame.push(part(chamferBox(0.12, TOWER.roof - TOWER.glass, 0.12, 0.03), INK, { at: at(corner, cr - 0.1, (TOWER.glass + TOWER.roof) / 2), rot: [0, corner, 0] }));
    if (k === GALLERY_SIDE) {
      solid(world, [side, TOWER.floor, TOWER.wall], at(a, mid, TOWER.floor / 2), a);
      solid(world, [side, TOWER.roof - 6.9, TOWER.wall], at(a, mid, (6.9 + TOWER.roof) / 2), a);
      for (const [y0, y1, tint] of bands) put(slab(side, y1 - y0, TOWER.wall), tint, 0, (y0 + y1) / 2);
      put(slab(side, TOWER.roof - 6.9, TOWER.wall), WALL, 0, (6.9 + TOWER.roof) / 2);
      put(chamferBox(side + 0.2, 0.3, 0.22, 0.05), INK, 0, 0.15, TOWER.outer + 0.06);
      const deckAt = at(a, TOWER.outer + 0.55, TOWER.floor - 0.07);
      shell.push(part(chamferBox(side + 0.6, 0.14, 1.25, 0.04), INK, { at: deckAt, rot: [0, a, 0] }));
      solid(world, [side + 0.6, 0.14, 1.25], deckAt, a);
      continue;
    }
    if (k === 0) {
      for (const sx of [-1, 1]) {
        const x = sx * (TOWER.door / 2 + doorSide / 2);
        for (const [y0, y1, tint] of bands) put(slab(doorSide, y1 - y0, TOWER.wall), tint, x, (y0 + y1) / 2);
        solid(world, [doorSide, TOWER.roof, TOWER.wall], at(a, mid, TOWER.roof / 2).add(new Vector3(x, 0, 0).applyQuaternion(q)), a);
        put(chamferBox(0.12, 2.3, 0.12, 0.03), INK, sx * (TOWER.door / 2 + 0.04), 1.15, TOWER.outer + 0.02);
        put(chamferBox(doorSide + 0.04, 0.3, 0.22, 0.05), INK, x + sx * 0.1, 0.15, TOWER.outer + 0.06);
      }
      for (const [y0, y1, tint] of bands) {
        const lo = Math.max(y0, 2.25);
        if (y1 > lo) put(slab(TOWER.door, y1 - lo, TOWER.wall), tint, 0, (lo + y1) / 2);
      }
      put(chamferBox(TOWER.door + 0.36, 0.14, 0.2, 0.04), INK, 0, 2.3, TOWER.outer + 0.04);
      solid(world, [TOWER.door, TOWER.floor - 2.25, TOWER.wall], at(a, mid, (2.25 + TOWER.floor) / 2), a);
      solid(world, [side, TOWER.roof - TOWER.floor, TOWER.wall], at(a, mid, (TOWER.floor + TOWER.roof) / 2), a);
    } else {
      for (const [y0, y1, tint] of bands) put(slab(side, y1 - y0, TOWER.wall), tint, 0, (y0 + y1) / 2);
      solid(world, [side, TOWER.roof, TOWER.wall], at(a, mid, TOWER.roof / 2), a);
      if (k !== 4) put(chamferBox(side + 0.2, 0.3, 0.22, 0.05), INK, 0, 0.15, TOWER.outer + 0.06);
      if (k === 2 || k === 6) {
        put(slab(0.34, 0.62, 0.04), INK, 0, 2.95, TOWER.outer + 0.005);
        put(chamferBox(0.5, 0.07, 0.14, 0.02), WALL, 0, 2.6, TOWER.outer + 0.04);
      }
    }
    put(slab(side, TOWER.glass - TOWER.floor, TOWER.wall), WALL, 0, (TOWER.floor + TOWER.glass) / 2);
    const pane = new Mesh(new BoxGeometry(side - 0.12, TOWER.roof - TOWER.glass, 0.04), paneMat);
    pane.position.copy(at(a, mid, (TOWER.glass + TOWER.roof) / 2));
    pane.quaternion.copy(q);
    group.add(pane);
  }
  const ledge = (y: number, r: number, h: number) => shell.push(part(lathe([[r - 0.3, -h / 2], [r, -h / 2], [r + 0.04, 0], [r, h / 2], [r - 0.3, h / 2]], 8, Math.PI / 8), INK, { at: [0, y, 0] }));
  ledge(TOWER.floor, (TOWER.outer + 0.25) / Math.cos(Math.PI / 8), 0.18);
  ledge(TOWER.glass, (TOWER.outer + 0.06) / Math.cos(Math.PI / 8), 0.1);
  const eaveR = (TOWER.outer + 0.3) / Math.cos(Math.PI / 8);
  shell.push(
    part(
      lathe(
        [
          [0, 0.07],
          [eaveR, 0.07],
          [eaveR - 0.28, 0.32],
          [eaveR * 0.55, 1.0],
          [eaveR * 0.22, 1.62],
          [0.16, 1.86],
          [0, 1.86],
        ],
        8,
        Math.PI / 8,
      ),
      ROOF,
      { at: [0, TOWER.roof + 0.02, 0] },
    ),
    part(lathe([[0, -0.07], [eaveR, -0.07], [eaveR, 0.07], [0, 0.07]], 8, Math.PI / 8), INK, { at: [0, TOWER.roof + 0.02, 0] }),
    part(lathe([[0, 0], [0.13, 0.05], [0.2, 0.2], [0.13, 0.34], [0.05, 0.4], [0.03, 0.62], [0, 0.7]], 6), GOLD, { at: [0, TOWER.roof + 1.86, 0] }),
  );
  for (let k = 0; k < 8; k++) {
    const c = (k * Math.PI) / 4 + Math.PI / 8;
    const rib = [
      [eaveR - 0.24, 0.35],
      [eaveR * 0.55 + 0.04, 1.03],
      [eaveR * 0.22 + 0.03, 1.64],
    ].map(([r, y]) => at(c, r, TOWER.roof + 0.02 + y));
    shell.push(part(beam(rib[0], rib[1], 0.07, 0.07, 0), INK), part(beam(rib[1], rib[2], 0.07, 0.07, 0), INK));
  }
  group.add(withOutline(new Mesh(assemble(shell), toon("#ffffff", { vertexColors: true }))), new Mesh(assemble(frame), toon("#ffffff", { vertexColors: true })));
  solid(world, [5.6, 0.2, 5.6], new Vector3(0, TOWER.roof + 0.1, 0));

  const column = mesh(new CylinderGeometry(TOWER.stepIn, TOWER.stepIn, TOWER.floor + 0.95, 8), toon("paper-dim"));
  column.position.y = (TOWER.floor + 0.95) / 2;
  group.add(column);
  solid(world, [0.8, TOWER.floor + 0.95, 0.8], new Vector3(0, (TOWER.floor + 0.95) / 2, 0));

  const tread = toon("#c7955f");
  const rr = (TOWER.stepIn + TOWER.stepOut) / 2;
  for (let i = 0; i < TOWER.steps; i++) {
    const a = TOWER.start + i * TOWER.per + TOWER.per / 2;
    const top = (i + 1) * RISE;
    const s = mesh(new BoxGeometry(0.66, 0.16, TOWER.stepOut - TOWER.stepIn), tread);
    s.position.copy(at(a, rr, top - 0.08));
    s.quaternion.copy(yawQ(a));
    group.add(s);
    solid(world, [0.62, 0.2, TOWER.stepOut - TOWER.stepIn], at(a, rr, top - 0.1), a);
  }

  const floor = mesh(annular(FLOOR_FROM, FLOOR_TO, TOWER.stepIn, TOWER.outer - 0.05, 0.2), toon("#9a6c45"));
  floor.position.y = TOWER.floor - 0.2;
  group.add(floor);
  for (let a = FLOOR_FROM + 10 * DEG; a < FLOOR_TO; a += 20 * DEG) solid(world, [0.92, 0.2, 1.95], at(a, 1.4, TOWER.floor - 0.1), a);
  const lip = mesh(new BoxGeometry(0.06, 0.9, 2.0), toon("ink"));
  lip.position.copy(at(FLOOR_TO, 1.4, TOWER.floor + 0.45));
  lip.quaternion.copy(yawQ(FLOOR_TO));
  group.add(lip);
  solid(world, [0.08, 0.9, 2.0], at(FLOOR_TO, 1.4, TOWER.floor + 0.45), FLOOR_TO);

  const jetty = new Group();
  const plank = toon("#a87a4e");
  for (let z = ISLE - 0.6; z < JETTY_END; z += 0.42) {
    const p = mesh(new BoxGeometry(1.7, 0.1, 0.38), plank);
    p.position.set((hash(z, 1, 2) - 0.5) * 0.06, -0.03, z);
    p.rotation.y = (hash(z, 2, 3) - 0.5) * 0.05;
    jetty.add(p);
  }
  const { x0, x1, z1, hole } = LANDING;
  const strips: [number, number, number, number][] = [
    [x0, WELL.x - hole, JETTY_END, z1],
    [WELL.x + hole, x1, JETTY_END, z1],
    [WELL.x - hole, WELL.x + hole, JETTY_END, WELL.z - hole],
    [WELL.x - hole, WELL.x + hole, WELL.z + hole, z1],
  ];
  for (const [ax, bx, az, bz] of strips) {
    const p = mesh(new BoxGeometry(bx - ax, 0.1, bz - az), plank);
    p.position.set((ax + bx) / 2, -0.03, (az + bz) / 2);
    jetty.add(p);
    solid(world, [bx - ax, 0.2, bz - az], new Vector3((ax + bx) / 2, -0.13, (az + bz) / 2), 0, 0.9);
  }
  const collar = mesh(new TorusGeometry(hole + 0.03, 0.05, 4, 16), toon("gold"));
  collar.rotation.x = Math.PI / 2;
  collar.position.set(WELL.x, 0.03, WELL.z);
  jetty.add(collar);
  for (const z of [11.2, 13.6, 16]) {
    for (const x of [-0.95, 0.95]) {
      const post = mesh(new CylinderGeometry(0.1, 0.12, 1.6, 6), toon("#6b4a32"));
      post.position.set(x, -0.5, z);
      jetty.add(post);
      solid(world, [0.22, 1.6, 0.22], new Vector3(x, -0.5, z));
    }
  }
  const lanternPost = mesh(new CylinderGeometry(0.07, 0.08, 1.5, 6), toon("ink"));
  lanternPost.position.set(0.95, 0.75, 16);
  const lantern = new Mesh(new IcosahedronGeometry(0.16, 0), new MeshBasicMaterial({ color: "#ffd98a" }));
  lantern.position.set(0.95, 1.6, 16);
  jetty.add(lanternPost, lantern);
  solid(world, [0.16, 1.5, 0.16], new Vector3(0.95, 0.75, 16));
  group.add(jetty);
  solid(world, [1.7, 0.2, SPAWN.z + 1.4 - (ISLE - 0.8)], new Vector3(0, -0.13, (SPAWN.z + 1.4 + ISLE - 0.8) / 2), 0, 0.9);

  for (let i = 0; i < 7; i++) {
    const a = 1.2 + i * 0.83 + hash(i, 4, 4) * 0.4;
    const r = 4.2 + hash(i, 5, 5) * 4.4;
    const size = 0.25 + hash(i, 6, 6) * 0.45;
    const stone = mesh(rock(size, i + 2), toon("muted"));
    stone.position.copy(at(a, r, size * 0.45));
    group.add(stone);
    solid(world, [size * 1.5, size * 0.9, size * 1.5], at(a, r, size * 0.45));
  }

  const backA = Math.PI;
  const hinge = new Group();
  const hingeAt = at(backA, TOWER.outer + 0.02, 0).add(new Vector3(-0.5, 0, 0).applyQuaternion(yawQ(backA)));
  hinge.position.copy(hingeAt);
  hinge.rotation.set(0, backA, 0);
  const leaf = mesh(new BoxGeometry(1.0, 2.05, 0.08), toon("#6b4a32"));
  leaf.position.set(0.5, 1.03, 0.04);
  const knob = mesh(new IcosahedronGeometry(0.06, 0), toon("gold"), false);
  knob.position.set(0.4, 0, 0.07);
  leaf.add(knob);
  const window = new Mesh(new BoxGeometry(0.34, 0.3, 0.02), new MeshBasicMaterial({ color: "#ffd98a" }));
  window.position.set(0, 0.5, 0.05);
  leaf.add(window);
  hinge.add(leaf);
  const glow = new Mesh(new BoxGeometry(0.98, 2.03, 0.01), new MeshBasicMaterial({ color: "#ffcf3f" }));
  glow.position.copy(at(backA, TOWER.outer + 0.006, 1.03));
  glow.quaternion.copy(yawQ(backA));
  group.add(hinge, glow);
  const bar = toon("ink");
  for (const [w, h, x, y] of [
    [0.1, 2.15, -0.56, 1.07],
    [0.1, 2.15, 0.56, 1.07],
    [1.22, 0.1, 0, 2.1],
  ]) {
    const b = mesh(new BoxGeometry(w, h, 0.06), bar, false);
    b.position.copy(at(backA, TOWER.outer + 0.03, y)).add(new Vector3(x, 0, 0).applyQuaternion(yawQ(backA)));
    b.quaternion.copy(yawQ(backA));
    group.add(b);
  }
  return { group, backDoor: { hinge, leaf, glow } };
}
