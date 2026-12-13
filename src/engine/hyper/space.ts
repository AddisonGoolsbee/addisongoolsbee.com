import { Mesh, MeshBasicMaterial, Quaternion, Vector3, type BoxGeometry, type Object3D } from "three";
import { box, type Body, type CharacterController, type World } from "../physics3d";
import type { Look } from "../look";
import type { Curve } from "./curve";
import { apply, mul, origin, rotation, type M3, type P3 } from "./lorentz";
import { edgeAngle, type Cell, type Tiles } from "./tiling";
import { gather, type Seen } from "./view";
import type { HyperUniforms } from "./warp";

export interface Wall {
  a: [number, number];
  b: [number, number];
  thick: number;
  y0: number;
  y1: number;
}

export interface Doorway {
  cell: Cell;
  edge: number;
  frame?: M3;
  width: number;
  height: number;
  origin: Vector3;
  forward: Vector3;
}

export interface SpaceOptions {
  world: World;
  character: CharacterController;
  look: Look;
  tiling: Tiles;
  radius: number;
  entry?: { across: number; depth: number };
  reach?: number;
  sight: number;
  door: Doorway;
  walls(cell: Cell): Wall[];
  uniforms: HyperUniforms;
  proxies: Object3D;
  boxGeometry: BoxGeometry;
  held: () => Body | null;
}

interface Loose {
  body: Body;
  objects: Object3D[];
  cell: Cell;
  h: M3;
  q: Quaternion;
  gravity: number;
  hidden: boolean;
  offset: number;
  y: number;
}

interface Solid {
  body: Body;
  proxy: Mesh;
  used: boolean;
  size: string;
}

const Y = new Vector3(0, 1, 0);
const PIECE = 1.1;
const NEAR = 3.2;
const DEEP = 60;
const PARK = new Vector3(0, -3000, 0);
const HIDE = new Vector3(0, 600, 3000);

const rotY = (v: Vector3, a: number) => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return v.set(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
};

export class HyperSpace {
  inside = false;
  cell: Cell;
  pose: M3;
  seen = new Map<string, Seen>();
  readonly anchor = new Vector3();
  beta: number;
  version = 0;
  private gamma: number;
  private doorFrame: M3;
  private axis: Vector3;
  private ideal = true;
  private lastFront = -1;
  private lastUb = 1;
  private gatheredAt: P3 = [0, 0, 1];
  private loose: Loose[] = [];
  private pool = new Map<string, Solid>();
  private spare: Solid[] = [];
  private floor: Body;
  private proxyMaterial = new MeshBasicMaterial({ visible: false });
  private g: Curve;
  private entry: { across: number; depth: number };
  private reach: number;

  constructor(private o: SpaceOptions) {
    const d = o.door;
    const g = (this.g = o.tiling.curve);
    this.entry = o.entry ?? { across: 2.2, depth: 2.2 };
    this.reach = o.reach ?? 2.2;
    this.cell = d.cell;
    this.gamma = Math.atan2(d.forward.x, d.forward.z);
    this.beta = this.gamma;
    this.axis = rotY(new Vector3(1, 0, 0), this.gamma);
    this.doorFrame = d.frame ? new Float64Array(d.frame) : mul(mul(rotation(edgeAngle(d.edge)), g.boost(o.tiling.mid, 0)), rotation(Math.PI / 2));
    this.pose = new Float64Array(this.doorFrame);
    d.cell.pins++;
    this.floor = o.world.add({ shape: box(160, 1, 160), kind: "static", position: PARK.clone(), friction: 0.8, name: "hyper-floor" });
    const u = o.uniforms;
    u.hDoorO.value.copy(d.origin);
    u.hDoorF.value.copy(d.forward);
    u.hDoorA.value.copy(this.axis);
    u.hDoorSize.value.set(d.width / 2, d.height);
    this.outsidePose();
    this.regather(true);
  }

  private toChart(e: Vector3, anchor = this.anchor, beta = this.beta): [number, number] {
    const dx = e.x - anchor.x;
    const dz = e.z - anchor.z;
    const c = Math.cos(beta);
    const s = Math.sin(beta);
    return [(dx * c - dz * s) / this.o.radius, (dx * s + dz * c) / this.o.radius];
  }

  private toEuclid(cx: number, cy: number, y: number, out: Vector3) {
    out.set(cx * this.o.radius, y, cy * this.o.radius);
    rotY(out, this.beta);
    return out.set(out.x + this.anchor.x, y, out.z + this.anchor.z);
  }

  private doorOf(seen: Seen | undefined) {
    if (!seen) return null;
    return mul(this.g.invert(mul(seen.m, this.doorFrame)), this.pose);
  }

  private outsidePose() {
    const p = this.o.character.body.position;
    const d = this.o.door;
    const rel = new Vector3().subVectors(p, d.origin);
    const a = rel.dot(this.axis) / this.o.radius;
    const b = rel.dot(d.forward) / this.o.radius;
    this.cell = d.cell;
    this.pose = mul(this.doorFrame, this.g.boost(a, b));
    this.anchor.set(p.x, 0, p.z);
    this.beta = this.gamma;
  }

  private regather(force = false) {
    const at = origin(this.pose);
    if (!force && this.g.distance(at, this.gatheredAt) < 0.12) return;
    this.gatheredAt = at;
    this.seen = gather(this.o.tiling, this.cell, at, this.o.sight);
    const keep = new Set<Cell>();
    for (const s of this.seen.values()) keep.add(s.cell);
    this.o.tiling.prune(keep, 6000);
    this.version++;
  }

  private recell(pose: M3, cell: Cell) {
    return this.o.tiling.locate(pose, cell);
  }

  private enter() {
    this.inside = true;
    this.ideal = true;
    this.floor.teleport(new Vector3().copy(this.o.door.origin).addScaledVector(this.o.door.forward, 80.02).setY(-0.5));
    const held = this.o.held();
    if (held && !this.loose.some((l) => l.body === held)) this.adopt(held, this.o.world.objectsOf(held));
    for (const l of this.loose) this.show(l);
  }

  private exit() {
    this.inside = false;
    this.floor.teleport(PARK);
    for (const [, p] of this.pool) this.park(p);
    const held = this.o.held();
    const out = this.loose.findIndex((l) => l.body === held);
    if (out >= 0) this.loose.splice(out, 1)[0].cell.pins--;
    for (const l of this.loose) this.hide(l);
  }

  update() {
    const ch = this.o.character;
    const d = this.o.door;
    if (!this.inside) {
      const p = ch.body.position;
      const rel = new Vector3().subVectors(p, d.origin);
      const front = rel.dot(d.forward);
      const across = Math.abs(rel.dot(this.axis));
      const feet = ch.feet.y - d.origin.y;
      if (this.lastFront < 0 && front >= 0 && across < d.width / 2 && feet > -0.5 && feet < d.height) {
        this.outsidePose();
        this.lastUb = 0;
        this.enter();
      } else {
        this.lastFront = front;
        this.outsidePose();
        this.regather();
        return;
      }
    }

    const beta0 = this.beta;
    const anchor0 = this.anchor.clone();
    const pose0 = new Float64Array(this.pose);
    const cell0 = this.cell;
    const [a, b] = this.toChart(ch.body.position);
    mul(this.pose, this.g.boost(a, b), this.pose);
    this.g.renormalize(this.pose);
    this.cell = this.recell(this.pose, this.cell);
    if (this.cell !== cell0) this.regather(true);
    else this.regather();

    const q = this.doorOf(this.seen.get(d.cell.key));
    if (q) {
      const [ua, ub] = this.g.logPoint(origin(q));
      const was = this.lastUb;
      this.lastUb = ub;
      if (ub < 0 && was >= 0 && was < 0.5 && Math.abs(ua) * this.o.radius < d.width / 2 && ch.feet.y - d.origin.y < d.height) {
        this.placeIdeal(q);
        this.recharge(beta0, anchor0, pose0, cell0);
        this.lastFront = -1;
        this.exit();
        return;
      }
      if (ub >= 0 && ub < this.entry.depth && Math.abs(ua) < this.entry.across) this.placeIdeal(q);
      else this.placeDeep();
    } else this.placeDeep();

    this.recharge(beta0, anchor0, pose0, cell0);
    this.colliders();
  }

  private placeIdeal(q: M3) {
    const s = this.g.split(q);
    const d = this.o.door;
    this.anchor.copy(d.origin).addScaledVector(this.axis, s.dx * this.o.radius).addScaledVector(d.forward, s.dy * this.o.radius).setY(0);
    this.beta = this.gamma - s.angle;
    this.ideal = true;
  }

  private placeDeep() {
    if (!this.ideal) return;
    this.ideal = false;
    this.anchor.copy(this.o.door.origin).addScaledVector(this.o.door.forward, DEEP).setY(0);
  }

  private recharge(beta0: number, anchor0: Vector3, pose0: M3, cell0: Cell) {
    const ch = this.o.character;
    const turn = this.beta - beta0;
    const body = ch.body;
    const loose = this.loose.map((l) => (l.hidden ? null : this.read(l, beta0, anchor0, pose0, cell0)));
    this.shift(body, new Vector3(this.anchor.x, body.position.y, this.anchor.z), turn);
    if (turn !== 0) this.o.look.turn(turn, 0);
    this.loose.forEach((l, i) => {
      if (l.hidden) return this.show(l);
      if (!loose[i]) return;
      const placed = this.place(l);
      if (!placed) return this.hide(l);
      this.shift(l.body, placed.at, placed.turn);
    });
  }

  private shift(b: Body, to: Vector3, angle: number) {
    const prev = b.previous.position.clone().sub(b.position);
    rotY(prev, angle);
    b.position.copy(to);
    b.previous.position.copy(to).add(prev);
    rotY(b.velocity, angle);
    rotY(b.angular, angle);
    if (angle !== 0) {
      const r = new Quaternion().setFromAxisAngle(Y, angle);
      b.quaternion.premultiply(r);
      b.previous.quaternion.premultiply(r);
      b.updateInertia();
    }
    b.stamp = -1;
  }

  private jump(change: () => void) {
    const left = this.loose.filter((l) => !l.hidden && !l.body.held);
    for (const l of left) this.read(l, this.beta, this.anchor, this.pose, this.cell);
    this.lastUb = NaN;
    change();
    this.g.renormalize(this.pose);
    this.cell = this.recell(this.pose, this.cell);
    this.regather(true);
    for (const l of left) {
      const placed = this.place(l);
      if (placed) this.shift(l.body, placed.at, placed.turn);
      else this.hide(l);
    }
  }

  private read(l: Loose, beta0: number, anchor0: Vector3, pose0: M3, cell0: Cell) {
    const b = l.body;
    if (!b.sleeping || b.held) {
      const [cx, cy] = this.toChart(b.position, anchor0, beta0);
      l.cell.pins--;
      l.h = mul(pose0, this.g.boost(cx, cy));
      l.cell = this.recell(l.h, cell0);
      l.cell.pins++;
      l.q.copy(b.quaternion).premultiply(new Quaternion().setFromAxisAngle(Y, -beta0));
      l.offset = beta0;
    }
    return true;
  }

  private place(l: Loose) {
    const s = this.seen.get(l.cell.key);
    if (!s) return null;
    const m = mul(mul(this.g.invert(this.pose), s.m), l.h);
    const sp = this.g.split(m);
    const at = this.toEuclid(sp.dx, sp.dy, l.body.position.y, new Vector3());
    const offset = this.beta - sp.angle;
    const turn = offset - l.offset;
    l.offset = offset;
    return { at, turn };
  }

  adopt(body: Body, objects: Object3D[]) {
    const [cx, cy] = this.toChart(body.position);
    const h = mul(this.pose, this.g.boost(cx, cy));
    const cell = this.recell(h, this.cell);
    const l: Loose = { body, objects, cell, h, q: body.quaternion.clone().premultiply(new Quaternion().setFromAxisAngle(Y, -this.beta)), gravity: body.gravityScale, hidden: false, offset: this.beta, y: body.position.y };
    cell.pins++;
    this.loose.push(l);
    return l;
  }

  placeLoose(body: Body, cell: Cell, local: M3, y: number) {
    const l = this.loose.find((x) => x.body === body);
    if (!l) return;
    l.cell.pins--;
    l.cell = cell;
    cell.pins++;
    l.h = new Float64Array(local);
    l.q.copy(body.quaternion);
    l.offset = 0;
    body.position.y = y;
    if (!this.inside) this.hide(l);
  }

  private hide(l: Loose) {
    if (l.hidden) return;
    l.hidden = true;
    l.y = l.body.position.y;
    l.gravity = l.body.gravityScale;
    l.body.gravityScale = 0;
    l.body.sleep();
    l.body.teleport(HIDE.clone().add(new Vector3(this.loose.indexOf(l) * 4, 0, 0)));
    l.body.sleep();
    for (const o of l.objects) o.visible = false;
  }

  private show(l: Loose) {
    if (!l.hidden) return;
    const placed = this.place(l);
    if (!placed) return;
    l.hidden = false;
    l.body.gravityScale = l.gravity;
    l.body.teleport(placed.at.setY(l.y), new Quaternion().setFromAxisAngle(Y, l.offset).multiply(l.q));
    for (const o of l.objects) o.visible = true;
  }

  private colliders() {
    for (const p of this.pool.values()) p.used = false;
    const inv = this.g.invert(this.pose);
    const centers: [number, number][] = [[0, 0]];
    for (const l of this.loose) if (!l.hidden && !l.body.sleeping) centers.push(this.toChart(l.body.position));
    const k = new Array<P3>(2);
    for (const s of this.seen.values()) {
      if (s.d > this.reach) continue;
      const m = mul(inv, s.m);
      const walls = this.o.walls(s.cell);
      walls.forEach((w, wi) => {
        const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
        const pieces = Math.max(1, Math.ceil(len / PIECE));
        for (let i = 0; i < pieces; i++) {
          const t0 = i / pieces;
          const t1 = (i + 1) / pieces;
          for (const [j, t] of [t0, t1].entries()) {
            const x = (w.a[0] + (w.b[0] - w.a[0]) * t) / this.o.radius;
            const z = (w.a[1] + (w.b[1] - w.a[1]) * t) / this.o.radius;
            k[j] = apply(m, this.g.kleinPoint(x, z));
          }
          const c0 = this.g.logPoint(k[0]);
          const c1 = this.g.logPoint(k[1]);
          const mx = (c0[0] + c1[0]) / 2;
          const my = (c0[1] + c1[1]) / 2;
          const near = centers.some(([px, py]) => Math.hypot(mx - px, my - py) * this.o.radius < NEAR + (len / pieces) / 2);
          if (!near) continue;
          this.solid(`${s.cell.key}|${wi}|${i}`, c0, c1, w);
        }
      });
    }
    for (const [key, p] of this.pool) {
      if (p.used) continue;
      this.park(p);
      this.spare.push(p);
      this.pool.delete(key);
    }
  }

  private solid(key: string, c0: [number, number], c1: [number, number], w: Wall) {
    let p = this.pool.get(key);
    if (!p) {
      const s = this.spare.pop();
      const body = s?.body ?? this.o.world.add({ shape: box(1, 1, 1), kind: "static", position: PARK.clone(), friction: 0.6, restitution: 0.1, name: "hyper-wall" });
      const proxy = s?.proxy ?? new Mesh(this.o.boxGeometry, this.proxyMaterial);
      if (!s) this.o.proxies.add(proxy);
      p = { body, proxy, used: true, size: "" };
      this.pool.set(key, p);
    }
    p.used = true;
    const a = this.toEuclid(c0[0], c0[1], 0, new Vector3());
    const b = this.toEuclid(c1[0], c1[1], 0, new Vector3());
    const len = a.distanceTo(b) + 0.04;
    const angle = Math.atan2(-(b.z - a.z), b.x - a.x);
    const h = w.y1 - w.y0;
    const size = { x: len, y: h, z: w.thick };
    const sized = `${size.x.toFixed(2)}x${h}x${w.thick}`;
    if (p.size !== sized) {
      p.body.reshape(box(size.x, size.y, size.z));
      p.size = sized;
    }
    p.body.position.set((a.x + b.x) / 2, (w.y0 + w.y1) / 2, (a.z + b.z) / 2);
    p.body.previous.position.copy(p.body.position);
    p.body.quaternion.setFromAxisAngle(Y, angle);
    p.body.previous.quaternion.copy(p.body.quaternion);
    p.body.stamp = -1;
    p.proxy.position.copy(p.body.position);
    p.proxy.quaternion.copy(p.body.quaternion);
    p.proxy.scale.set(size.x, size.y, size.z);
    p.proxy.visible = true;
  }

  private park(p: Solid) {
    p.body.position.copy(PARK);
    p.body.previous.position.copy(PARK);
    p.body.stamp = -1;
    p.proxy.visible = false;
  }

  frame() {
    const u = this.o.uniforms;
    const inv = this.g.invert(this.pose);
    u.hView.value.set(inv[0], inv[1], inv[2], inv[3], inv[4], inv[5], inv[6], inv[7], inv[8]);
    u.hAnchor.value.copy(this.anchor);
    u.hTurn.value.set(Math.cos(this.beta), Math.sin(this.beta));
    u.hInside.value = this.inside ? 1 : 0;
  }

  travel(a: number, b: number) {
    this.jump(() => mul(this.pose, this.g.boost(a, b), this.pose));
  }

  settle(pose: M3) {
    this.jump(() => this.pose.set(pose));
  }

  chart(s: Seen, local: M3, y: number, out: Vector3) {
    const sp = this.g.split(mul(mul(this.g.invert(this.pose), s.m), local));
    return { at: this.toEuclid(sp.dx, sp.dy, y, out), angle: this.beta - sp.angle };
  }

  teleport(cell: Cell, pose: M3) {
    this.jump(() => {
      this.cell = cell;
      this.pose.set(pose);
    });
  }

  get heading() {
    return this.o.look.yaw - this.beta;
  }

  dispose() {
    const w = this.o.world;
    w.remove(this.floor);
    for (const p of [...this.pool.values(), ...this.spare]) {
      w.remove(p.body);
      p.proxy.removeFromParent();
    }
    this.pool.clear();
    this.spare.length = 0;
    this.proxyMaterial.dispose();
    this.loose.length = 0;
  }
}
