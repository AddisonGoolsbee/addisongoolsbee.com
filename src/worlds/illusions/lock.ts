import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { box, type Body } from "../../engine/physics3d";
import { color, faceted, toon, withOutline } from "../../engine/style";
import type { Ctx, Room, Sense } from "./context";
import { swingDoor } from "./door";
import { LOCK, MASK, MIRROR, MIRROR_DOORS, WING } from "./layout";
import { reflect } from "./mirror";
import { TONE } from "./shell";

const TOP = 3.0;
const PILLAR = { x: 9.5, z: -19.9, r: 0.55 };
const SUN = new Vector3(11.3, TOP - 0.5, -23.4);
const LIGHT = color("#d9cfb8");
const DARK = LIGHT.clone().multiplyScalar(0.42);
const CARD = { size: [0.26, 0.012, 0.18] as [number, number, number], at: new Vector3(7.25, WING.y + 0.61, -19.6) };

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function shadowAt(x: number, z: number) {
  const lx = x - SUN.x;
  const lz = z - SUN.z;
  const cx = PILLAR.x - SUN.x;
  const cz = PILLAR.z - SUN.z;
  const len2 = lx * lx + lz * lz;
  const t = (cx * lx + cz * lz) / len2;
  if (t <= 0 || t >= 1) return 0;
  const perp = Math.hypot(cx - t * lx, cz - t * lz);
  const behind = Math.sqrt(len2) * (1 - t);
  const soft = 0.05 + 0.06 * behind;
  return 1 - smooth(PILLAR.r - soft, PILLAR.r + soft, perp);
}

export function lightAt(x: number, z: number) {
  return 1 - 0.3 * Math.min(1, Math.hypot(x - SUN.x, z - SUN.z) / 11);
}

export interface Tile {
  i: number;
  j: number;
  x: number;
  z: number;
  dark: boolean;
  color: Color;
}

export function checker() {
  const tiles: Tile[] = [];
  const nx = Math.round((LOCK.x1 - LOCK.x0) / LOCK.tile);
  const nz = Math.round((LOCK.z1 - LOCK.z0 - 0.05) / LOCK.tile);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const x = LOCK.x0 + (i + 0.5) * LOCK.tile;
      const z = LOCK.z1 - (j + 0.5) * LOCK.tile;
      const dark = (i + j) % 2 === 1;
      const c = (dark ? DARK : LIGHT).clone().multiplyScalar(lightAt(x, z) * (1 - 0.58 * shadowAt(x, z)));
      tiles.push({ i, j, x, z, dark, color: c });
    }
  const near = (list: Tile[], x: number, z: number) => list.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
  const shaded = tiles.filter((t) => shadowAt(t.x, t.z) > 0.97);
  const lit = tiles.filter((t) => shadowAt(t.x, t.z) < 0.01 && Math.hypot(t.x - PILLAR.x, t.z - PILLAR.z) > 1);
  const b = near(shaded.filter((t) => !t.dark), 8.2, -17.6);
  const a = near(lit.filter((t) => t.dark), 10.6, -16.2);
  a.color = b.color.clone();
  const decoys = [near(shaded.filter((t) => t.dark && t !== b), 7.4, -16.4), near(lit.filter((t) => !t.dark && t !== a), 8.0, -22.6)];
  return { tiles, plates: [a, b, ...decoys], same: [a, b] };
}

function face(u: number, v: number) {
  const w = 0.82 + 0.18 * (v + 1) * 0.5;
  const r2 = (u / w) ** 2 + v * v;
  if (r2 >= 1) return 0;
  const g = (cu: number, cv: number, su: number, sv: number) => Math.exp(-(((u - cu) / su) ** 2) - ((v - cv) / sv) ** 2);
  let f = 0.55 * Math.sqrt(1 - r2);
  f += 0.36 * g(0, 0.08, 0.11, 0.22) + 0.12 * g(0, -0.12, 0.13, 0.08);
  f += 0.12 * g(0, 0.44, 0.6, 0.07);
  f -= 0.13 * (g(-0.36, 0.28, 0.15, 0.11) + g(0.36, 0.28, 0.15, 0.11));
  f += 0.07 * (g(-0.45, -0.08, 0.2, 0.2) + g(0.45, -0.08, 0.2, 0.2));
  f += 0.1 * Math.exp(-(((mouth(u, v) - 1) / 0.25) ** 2));
  return Math.max(0, f) * smooth(1, 0.82, r2);
}

const LIP = { outer: 1.4, segments: 96, lift: 0.012 };
const mouth = (u: number, v: number) => ((u / 0.22) ** 4 + ((v + 0.54) / 0.3) ** 4) ** 0.25;

function* maskGeometry() {
  const { width: W, height: H, rim, depth } = MASK;
  const cx = (MASK.x0 + MASK.x1) / 2;
  const cy = WING.y + H / 2;
  const nu = 64;
  const nv = 84;
  const point = (u: number, v: number, sign: number) => new Vector3(cx + (u * W) / 2, cy + (v * H) / 2, rim + sign * depth * face(u, v));
  const pos: number[] = [];
  const col: number[] = [];
  const base = color("#e8d4b0");
  const light = new Vector3(-0.45, 0.75, -0.5).normalize();
  const shade = (u: number, v: number) => {
    const e = 0.01;
    const p = point(u, v, -1);
    const n = new Vector3().crossVectors(point(u + e, v, -1).sub(p), point(u, v + e, -1).sub(p)).normalize();
    if (n.z > 0) n.negate();
    const k = 0.42 + 0.7 * Math.max(0, n.dot(light));
    return base.clone().multiplyScalar(k);
  };
  for (let i = 0; i < nu; i++) {
    if (i % 2 === 0) yield;
    for (let j = 0; j < nv; j++) {
      const u0 = -1 + (2 * i) / nu;
      const u1 = -1 + (2 * (i + 1)) / nu;
      const v0 = -1 + (2 * j) / nv;
      const v1 = -1 + (2 * (j + 1)) / nv;
      if (Math.min(mouth(u0, v0), mouth(u1, v0), mouth(u0, v1), mouth(u1, v1)) < LIP.outer - 0.2) continue;
      const quad = [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]];
      for (const [u, v] of quad) {
        pos.push(...point(u, v, 1).toArray());
        const c = shade(u, v);
        col.push(c.r, c.g, c.b);
      }
    }
  }
  yield;
  const lip = (r: number, a: number): [number, number] => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [0.22 * r * Math.sign(c) * Math.sqrt(Math.abs(c)), 0.3 * r * Math.sign(s) * Math.sqrt(Math.abs(s)) - 0.54];
  };
  for (let i = 0; i < LIP.segments; i++) {
    const a0 = (i / LIP.segments) * Math.PI * 2;
    const a1 = ((i + 1) / LIP.segments) * Math.PI * 2;
    const ring = [lip(1, a0), lip(LIP.outer, a0), lip(LIP.outer, a1), lip(1, a0), lip(LIP.outer, a1), lip(1, a1)];
    for (const [u, v] of ring) {
      pos.push(...point(u, v, 1).add(new Vector3(0, 0, -LIP.lift)).toArray());
      const c = shade(u, v).multiplyScalar(0.8);
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  return { geometry: g, depthAt: maskDepth, cx };
}

export function maskDepth(x: number, y: number) {
  const { width: W, height: H, depth } = MASK;
  return depth * face(((x - (MASK.x0 + MASK.x1) / 2) * 2) / W, ((y - WING.y - H / 2) * 2) / H);
}

export const maskOpen = (x: number, y: number) => mouth(((x - (MASK.x0 + MASK.x1) / 2) * 2) / MASK.width, ((y - WING.y - MASK.height / 2) * 2) / MASK.height) < 1;

export function* buildLock(ctx: Ctx): Generator<unknown, Room> {
  const { kit, group, host, space, synth } = ctx;
  const { y, door } = WING;
  const { x0, x1, z0, z1 } = LOCK;

  kit.wallZ(x0, z0, z1, y, TOP, 0.2, TONE.inner, [{ a: reflect(MIRROR_DOORS.strip) + 0.1, b: reflect(MIRROR.z1) - 0.1, c: y, d: y + door }]);
  kit.wallX(z1 + 0.1, x0, x1, y, TOP, 0.2, TONE.inner, [{ a: MASK.lock.x0, b: MASK.lock.x1, c: y, d: y + 2.2 }]);
  kit.floor(x0 - 0.1, x1, z0, MASK.z1 + 0.15, TOP + 0.2, 0.2, TONE.dark);
  kit.collider([PILLAR.r * 1.6, TOP - y, PILLAR.r * 1.6], [PILLAR.x, (y + TOP) / 2, PILLAR.z]);
  kit.shape(new CylinderGeometry(PILLAR.r, PILLAR.r, TOP - y, 14, 4).translate(PILLAR.x, (y + TOP) / 2, PILLAR.z), "#efe0b8");
  kit.block([0.5, 0.2, 0.5], [SUN.x, SUN.y + 0.2, SUN.z], TONE.dark, { solid: false });
  kit.block([0.32, 0.08, 0.32], [SUN.x, SUN.y + 0.06, SUN.z], "#fff5dc", { solid: false, outline: false });
  kit.block([0.6, 0.6, 0.6], [CARD.at.x, y + 0.3, CARD.at.z], TONE.wood);
  yield;

  const { tiles, plates, same } = checker();
  const half = LOCK.tile / 2;
  const pos: number[] = [];
  const col: number[] = [];
  for (const t of tiles) {
    if (plates.includes(t)) continue;
    for (const [dx, dz] of [[-1, 1], [1, 1], [1, -1], [-1, 1], [1, -1], [-1, -1]]) {
      pos.push(t.x + dx * half, y + 0.012, t.z + dz * half);
      col.push(t.color.r, t.color.g, t.color.b);
    }
  }
  const floor = new BufferGeometry();
  floor.setAttribute("position", new Float32BufferAttribute(pos, 3));
  floor.setAttribute("color", new Float32BufferAttribute(col, 3));
  group.add(new Mesh(floor, new MeshBasicMaterial({ vertexColors: true })));
  const plateMeshes = plates.map((t) => {
    const m = new Mesh(new BoxGeometry(LOCK.tile - 0.04, 0.03, LOCK.tile - 0.04), new MeshBasicMaterial({ color: t.color }));
    m.position.set(t.x, y + 0.0, t.z);
    group.add(m);
    for (const [sx, sz, w, d] of [[0, 1, LOCK.tile, 0.03], [0, -1, LOCK.tile, 0.03], [1, 0, 0.03, LOCK.tile], [-1, 0, 0.03, LOCK.tile]]) kit.block([w, 0.035, d], [t.x + sx * (half - 0.015), y + 0.02, t.z + sz * (half - 0.015)], TONE.trim, { solid: false, outline: false });
    return m;
  });
  yield;

  const cardMesh = new Mesh(new BoxGeometry(...CARD.size), new MeshBasicMaterial({ color: same[0].color }));
  host.scene.add(cardMesh);
  const card: Body = host.world.add({ shape: box(...CARD.size), position: space.point(CARD.at.clone()), mass: 0.1, friction: 0.9, name: "card" });
  host.world.bind(card, cardMesh);
  ctx.own(
    () => {
      host.world.unbind(cardMesh);
      host.world.remove(card);
      cardMesh.removeFromParent();
      cardMesh.geometry.dispose();
    },
    host.interact.register({ id: "card", label: "Card", object: cardMesh, enabled: () => !card.held, act: () => void host.grabber.grab(card, card.position.clone(), host.camera.position.clone()) }),
  );

  const slab = withOutline(new Mesh(faceted(new BoxGeometry(MASK.lock.x1 - MASK.lock.x0, 2.2, 0.16)), toon("#8f55e8")));
  group.add(slab);
  const slabAt = (k: number) => new Vector3((MASK.lock.x0 + MASK.lock.x1) / 2, y + 1.1 + k * 2.3, z1 + 0.1);
  const slabBody = host.world.add({ shape: box(MASK.lock.x1 - MASK.lock.x0, 2.2, 0.16), kind: "kinematic", position: space.point(slabAt(0)), friction: 0.5 });
  host.world.keepAwake(slabBody);
  const state = { pressed: plates.map(() => false), open: 0, unlocked: false };
  ctx.own(
    () => host.world.remove(slabBody),
    host.world.onStep((dt) => slabBody.drive(space.point(slabAt(state.open)), space.q, dt)),
  );

  yield;
  const { geometry, depthAt, cx } = yield* maskGeometry();
  group.add(new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })));
  const { width: W, height: H, rim, mouth: mo } = MASK;
  const cells = { u: 9, v: 11 };
  const room = { x0: cx - mo.half - 0.1, x1: MASK.door.x1 + 0.1, z0: mo.back, z1: MASK.z1 + 0.15 };
  for (let i = 0; i < cells.u; i++) {
    yield;
    for (let j = 0; j < cells.v; j++) {
      const ax = cx - W / 2 + (W * i) / cells.u;
      const bx = ax + W / cells.u;
      const ay = y + (H * j) / cells.v;
      const by = ay + H / cells.v;
      if (bx > room.x0 && ax < room.x1 && ay < mo.y1 && by > mo.y0 - 0.5) continue;
      let shallow = Infinity;
      for (const px of [ax, (ax + bx) / 2, bx]) for (const py of [ay, (ay + by) / 2, by]) shallow = Math.min(shallow, depthAt(px, py));
      const front = rim + shallow;
      kit.collider([bx - ax, by - ay, MASK.z1 + 0.1 - front], [(ax + bx) / 2, (ay + by) / 2, (front + MASK.z1 + 0.1) / 2]);
    }
  }
  kit.block([MASK.x1 - MASK.x0, TOP - y - H, MASK.z1 - rim + 0.1], [(MASK.x0 + MASK.x1) / 2, (y + H + TOP) / 2, (rim + MASK.z1 + 0.1) / 2], "#d8c39a");
  for (const side of [-1, 1]) {
    const ex = side < 0 ? MASK.x0 : MASK.x1;
    const fx = cx + (side * W) / 2;
    kit.block([Math.abs(fx - ex), H, MASK.z1 - rim + 0.1], [(ex + fx) / 2, y + H / 2, (rim + MASK.z1 + 0.1) / 2], "#d8c39a");
  }
  kit.block([2 * mo.half + 0.2, mo.y0 - y, room.z0 - rim + 0.15], [cx, (y + mo.y0) / 2, (rim - 0.15 + room.z0) / 2], TONE.dark);
  kit.block([room.x1 - room.x0, mo.y0 - y, room.z1 - room.z0], [(room.x0 + room.x1) / 2, (y + mo.y0) / 2, (room.z0 + room.z1) / 2], TONE.dark);
  kit.block([room.x1 - room.x0 + 0.4, 0.2, MASK.z1 - room.z0 + 0.2], [(room.x0 + room.x1) / 2, mo.y1 + 0.1, (room.z0 + MASK.z1) / 2], TONE.dark);
  kit.wallX(room.z0 - 0.05, cx + mo.half, room.x1 + 0.1, mo.y0, mo.y1, 0.1, TONE.dark);
  for (const [x, z0] of [[room.x0 - 0.1, rim + 0.72], [room.x1 + 0.1, room.z0]]) kit.wallZ(x, z0, room.z1, mo.y0, mo.y1, 0.2, TONE.dark);
  kit.wallZ(MASK.x0, MASK.z0 - 0.1, MASK.z1 + 0.15, y, TOP, 0.2, TONE.inner);
  kit.wallX(MASK.z1 + 0.1, MASK.x0, MASK.x1, WING.ceiling - 0.1, TOP, 0.2, TONE.inner);

  const wood = kit.material("#7d5a3a");
  const wall = kit.material("#3b3166");
  const back = swingDoor(ctx, { id: "mask-door", hinge: new Vector3(MASK.door.x0, mo.y0, -6.5), size: [MASK.door.x1 - MASK.door.x0, mo.y1 - mo.y0, 0.1], faces: [wood, wood, wood, wood, wall, wood], limit: -1.6, from: (eye) => eye.z < -6.6 });

  const local = new Vector3();
  const inPlate = (t: (typeof plates)[number], p: Vector3, high: number) => Math.abs(p.x - t.x) < half && Math.abs(p.z - t.z) < half && p.y < y + high;
  return {
    frame(s: Sense) {
      back.frame(s.eye);
      const bodies = ctx.jugs.map((j) => space.local(j.body.position, local).clone());
      plates.forEach((t, i) => {
        const on = inPlate(t, s.feet, 0.3) || bodies.some((b) => inPlate(t, b, 0.6));
        if (on !== state.pressed[i]) synth.tone(on ? 330 : 247, { dur: 0.08, type: "square", gain: 0.02 });
        state.pressed[i] = on;
        plateMeshes[i].position.y = y + (on ? -0.004 : 0.012);
      });
      if (!state.unlocked && state.pressed[0] && state.pressed[1] && !state.pressed[2] && !state.pressed[3]) {
        state.unlocked = true;
        synth.tone(262, { dur: 1.2, type: "triangle", gain: 0.05, to: 392 });
      }
      if (state.unlocked && state.open < 1) state.open = ctx.reduced ? 1 : Math.min(1, state.open + s.dt / 1.6);
      slab.position.copy(slabAt(state.open));
    },
    status: () => ({ plates: state.pressed.map((p) => (p ? 1 : 0)).join(""), lock: state.unlocked ? 1 : 0, mask: back.state.opened ? 1 : 0 }),
    probe: {
      plate: (i: number) => space.point(new Vector3(plates[i].x, y + 0.02, plates[i].z)).toArray(),
      plateColor: (i: number) => plates[i].color.getHexString(),
      cardColor: () => (cardMesh.material as MeshBasicMaterial).color.getHexString(),
      card: () => card.position.toArray(),
      maskHandle: back.handle,
      maskMouth: () => space.point(new Vector3(cx, mo.y0, rim - 0.6)).toArray(),
      maskRoom: () => space.point(new Vector3((room.x0 + room.x1) / 2, mo.y0 + 0.02, (room.z0 + room.z1) / 2)).toArray(),
    },
  };
}
