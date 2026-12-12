import {
  BoxGeometry,
  ConeGeometry,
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

  const wallMat = toon("moonlit");
  const stripe = toon("lagoon-deep");
  const side = 2 * TOWER.outer * Math.tan(Math.PI / 8) + 0.02;
  const mid = TOWER.outer - TOWER.wall / 2;
  const doorSide = (side - TOWER.door) / 2;
  const bands: [number, number, Material][] = [
    [0, 1.5, wallMat],
    [1.5, 2.3, stripe],
    [2.3, 3.6, wallMat],
    [3.6, 4.6, stripe],
  ];
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const q = yawQ(a);
    const place = (m: Mesh, x: number, y: number) => {
      m.position.copy(at(a, mid, y)).add(new Vector3(x, 0, 0).applyQuaternion(q));
      m.quaternion.copy(q);
      group.add(m);
    };
    if (k === GALLERY_SIDE) {
      solid(world, [side, TOWER.floor, TOWER.wall], at(a, mid, TOWER.floor / 2), a);
      solid(world, [side, TOWER.roof - 6.9, TOWER.wall], at(a, mid, (6.9 + TOWER.roof) / 2), a);
      for (const [y0, y1, m] of bands) place(mesh(new BoxGeometry(side, y1 - y0, TOWER.wall), m), 0, (y0 + y1) / 2);
      place(mesh(new BoxGeometry(side, TOWER.roof - 6.9, TOWER.wall), wallMat), 0, (6.9 + TOWER.roof) / 2);
      const deck = mesh(new BoxGeometry(side + 0.6, 0.14, 1.25), toon("ink"));
      deck.position.copy(at(a, TOWER.outer + 0.55, TOWER.floor - 0.07));
      deck.quaternion.copy(q);
      group.add(deck);
      solid(world, [side + 0.6, 0.14, 1.25], deck.position.clone(), a);
      const edge = mesh(new BoxGeometry(0.12, TOWER.roof - TOWER.glass, 0.12), toon("ink"), false);
      edge.position.copy(at(a + Math.PI / 8, TOWER.outer / Math.cos(Math.PI / 8) - 0.1, (TOWER.glass + TOWER.roof) / 2));
      group.add(edge);
      continue;
    }
    if (k === 0) {
      for (const sx of [-1, 1]) {
        const x = sx * (TOWER.door / 2 + doorSide / 2);
        for (const [y0, y1, m] of bands) place(mesh(new BoxGeometry(doorSide, y1 - y0, TOWER.wall), m), x, (y0 + y1) / 2);
        solid(world, [doorSide, TOWER.roof, TOWER.wall], at(a, mid, TOWER.roof / 2).add(new Vector3(x, 0, 0).applyQuaternion(q)), a);
      }
      for (const [y0, y1, m] of bands) {
        const lo = Math.max(y0, 2.25);
        if (y1 > lo) place(mesh(new BoxGeometry(TOWER.door, y1 - lo, TOWER.wall), m), 0, (lo + y1) / 2);
      }
      solid(world, [TOWER.door, TOWER.floor - 2.25, TOWER.wall], at(a, mid, (2.25 + TOWER.floor) / 2), a);
      solid(world, [side, TOWER.roof - TOWER.floor, TOWER.wall], at(a, mid, (TOWER.floor + TOWER.roof) / 2), a);
    } else {
      for (const [y0, y1, m] of bands) place(mesh(new BoxGeometry(side, y1 - y0, TOWER.wall), m), 0, (y0 + y1) / 2);
      solid(world, [side, TOWER.roof, TOWER.wall], at(a, mid, TOWER.roof / 2), a);
    }
    place(mesh(new BoxGeometry(side, TOWER.glass - TOWER.floor, TOWER.wall), wallMat), 0, (TOWER.floor + TOWER.glass) / 2);
    const pane = new Mesh(new BoxGeometry(side - 0.12, TOWER.roof - TOWER.glass, 0.04), new MeshStandardMaterial({ color: "#a8f0dd", transparent: true, opacity: 0.06, roughness: 0.1 }));
    place(pane, 0, (TOWER.glass + TOWER.roof) / 2);
    const corner = a + Math.PI / 8;
    const post = mesh(new BoxGeometry(0.12, TOWER.roof - TOWER.glass, 0.12), toon("ink"), false);
    post.position.copy(at(corner, TOWER.outer / Math.cos(Math.PI / 8) - 0.1, (TOWER.glass + TOWER.roof) / 2));
    group.add(post);
  }
  const rim = mesh(new CylinderGeometry(TOWER.outer + 0.25, TOWER.outer + 0.25, 0.18, 8), toon("ink"));
  rim.rotation.y = Math.PI / 8;
  rim.position.y = TOWER.floor;
  const roof = mesh(new ConeGeometry(TOWER.outer + 0.45, 1.9, 8), toon("berry"));
  roof.rotation.y = Math.PI / 8;
  roof.position.y = TOWER.roof + 0.95;
  const eave = mesh(new CylinderGeometry(TOWER.outer + 0.45, TOWER.outer + 0.45, 0.14, 8), toon("ink"));
  eave.rotation.y = Math.PI / 8;
  eave.position.y = TOWER.roof + 0.02;
  const finial = mesh(new IcosahedronGeometry(0.22, 0), toon("gold"));
  finial.position.y = TOWER.roof + 2.05;
  group.add(rim, roof, eave, finial);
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
