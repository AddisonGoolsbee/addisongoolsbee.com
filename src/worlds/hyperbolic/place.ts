import { Box3, BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector3, type Object3D, type PerspectiveCamera, type Scene } from "three";
import { box, type Body, type CharacterController, type World } from "../../engine/physics3d";
import type { Look } from "../../engine/look";
import type { createInteract } from "../../engine/interact";
import { createJug } from "../../engine/props/jug";
import { apply, boost, identity, invert, logPoint, mul, split, type M3 } from "../../engine/hyper/lorentz";
import { Parts } from "../../engine/hyper/parts";
import { HyperSpace, type Wall } from "../../engine/hyper/space";
import { KLEIN, TILE, Tiling, turn, type Cell } from "../../engine/hyper/tiling";
import type { Seen } from "../../engine/hyper/view";
import { hyperUniforms, skyMaterial } from "../../engine/hyper/warp";
import { createMask } from "../../engine/hyper/mask";
import { disposeTree } from "../../engine/style";
import { pocket } from "../../pocket";
import { HYPER_UNLOCK, registerHyperbolic } from "../../pocket/hyperbolic";
import {
  BACKING,
  backingGeometry,
  floorGeometry,
  frameModel,
  lampGeometry,
  lampGlowGeometry,
  lanternGeometry,
  lanternGlowGeometry,
  needleGeometry,
  parallelsGeometry,
  plinthGeometry,
  pointGeometry,
  postGeometry,
  sockGeometry,
  spireGeometry,
  trimGeometry,
  wallGeometry,
} from "./build";
import { DOOR, ENTRANCE, M, POST, R, SIGHT, WALL, along, edgeKind, hashKey, type EdgeKind } from "./layout";
import { makePlan, pair, type Pickup } from "./plan";

export interface PlaceHost {
  scene: Scene;
  world: World;
  character: CharacterController;
  look: Look;
  camera: PerspectiveCamera;
  interact: ReturnType<typeof createInteract>;
  grab: (body: Body, object: Object3D) => void;
  held: () => Body | null;
  root?: HTMLElement;
}

interface Design {
  edges: EdgeKind[];
  floor: Color;
  walls: Wall[];
}

interface Item {
  name: string;
  m: M3;
  tint?: Color;
  pickup?: string;
}

const FLOORS = ["#1d5f66", "#22717a", "#184f5a", "#2a7f86"].map((c) => new Color(c));
const FAR = new Set(["floor", "solid", "door", "window", "post", "trim-solid", "trim-door", "trim-open"]);
const LIT: Record<string, string> = { "lantern-glow": "lantern-lit" };

export function mountHyperbolic(host: PlaceHost) {
  registerHyperbolic();
  const tiling = new Tiling();
  const plan = makePlan(tiling);
  for (const key of [...plan.pentagon, plan.behind, plan.plinth, plan.jug.cell, plan.ring[0], plan.hall[0], ...plan.pickups.map((p) => p.cell)]) tiling.cells.get(key)!.pins++;
  const uniforms = hyperUniforms(R);
  const group = new Group();
  group.name = "hyperbolic";
  host.scene.add(group);
  const parts = new Parts(uniforms);
  group.add(parts.group);
  parts.define("floor", floorGeometry(8), { capacity: 700, outline: false });
  parts.define("floor-far", floorGeometry(2), { capacity: 700, outline: false });
  parts.define("solid", wallGeometry("solid", 8), { capacity: 900 });
  parts.define("solid-far", wallGeometry("solid", 3), { capacity: 900, outline: false });
  parts.define("door", wallGeometry("door", 4), { capacity: 900 });
  parts.define("door-far", wallGeometry("door", 2), { capacity: 900, outline: false });
  parts.define("window", wallGeometry("window", 4), { capacity: 8 });
  parts.define("window-far", wallGeometry("window", 2), { capacity: 8, outline: false });
  parts.define("trim-solid", trimGeometry("solid"), { capacity: 900, outline: false });
  parts.define("trim-door", trimGeometry("door"), { capacity: 900, outline: false });
  parts.define("trim-open", trimGeometry("open"), { capacity: 900, outline: false });
  parts.define("trim-solid-far", trimGeometry("solid", 2), { capacity: 900, outline: false });
  parts.define("trim-door-far", trimGeometry("door", 2), { capacity: 900, outline: false });
  parts.define("trim-open-far", trimGeometry("open", 2), { capacity: 900, outline: false });
  parts.define("post", postGeometry(), { capacity: 900 });
  parts.define("post-far", postGeometry(5), { capacity: 900, outline: false });
  parts.define("backing", backingGeometry(), { capacity: 2 });
  parts.define("lantern", lanternGeometry(), { capacity: 2 });
  parts.define("lantern-glow", lanternGlowGeometry(), { capacity: 2, glow: 0.45, outline: false });
  parts.define("lantern-lit", lanternGlowGeometry(), { capacity: 2, glow: 1, clear: 0.6, tint: new Color(1, 0.86, 0.3), outline: false });
  parts.define("lamp", lampGeometry(), { capacity: 64 });
  parts.define("lamp-glow", lampGlowGeometry(), { capacity: 64, glow: 1, clear: 0.5, outline: false });
  parts.define("spire", spireGeometry(), { capacity: 2 });
  parts.define("needle", needleGeometry(), { capacity: 2, glow: 1, clear: 0.85, outline: false });
  parts.define("plinth", plinthGeometry(), { capacity: 2 });
  parts.define("sock", sockGeometry(), { capacity: 2, glow: 0.2 });
  parts.define("parallels", parallelsGeometry(), { capacity: 2, glow: 0.6 });
  parts.define("point", pointGeometry(), { capacity: 2, glow: 1, clear: 0.5 });

  const twist = { value: 0 };
  const sky = new Mesh(new SphereGeometry(34, 32, 16), skyMaterial(uniforms, twist));
  sky.frustumCulled = false;
  sky.renderOrder = -2000;
  sky.raycast = () => {};
  group.add(sky);

  const frame = frameModel();
  frame.position.copy(ENTRANCE.origin);
  frame.rotation.y = Math.atan2(ENTRANCE.forward.x, ENTRANCE.forward.z);
  host.scene.add(frame);
  frame.traverse((o) => (o.renderOrder = -1500));
  const axis = new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), frame.rotation.y);
  const skyWindow = new Mesh(new PlaneGeometry(DOOR.width, DOOR.height), skyMaterial(uniforms, twist, { window: true }));
  skyWindow.position.copy(ENTRANCE.origin).addScaledVector(ENTRANCE.forward, 0.02).setY(DOOR.height / 2);
  skyWindow.rotation.y = frame.rotation.y;
  skyWindow.renderOrder = -2100;
  skyWindow.raycast = () => {};
  group.add(skyWindow);
  const mask = createMask(ENTRANCE.origin, axis, ENTRANCE.forward, DOOR.width, DOOR.height);
  group.add(mask.mesh);
  const frameBodies: Body[] = [];
  const fixed = (size: [number, number, number], at: Vector3) =>
    frameBodies.push(host.world.add({ shape: box(...size), kind: "static", position: at, quaternion: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), frame.rotation.y), name: "hyper-frame" }));
  for (const s of [-1, 1]) fixed([0.16, DOOR.height + 0.16, 0.34], ENTRANCE.origin.clone().addScaledVector(axis, s * (DOOR.width / 2 + 0.08)).setY((DOOR.height + 0.16) / 2));
  fixed([DOOR.width + 0.32, 0.16, 0.34], ENTRANCE.origin.clone().setY(DOOR.height + 0.08));

  const proxies = new Group();
  group.add(proxies);
  const boxGeometry = new BoxGeometry(1, 1, 1);

  const designs = new WeakMap<Cell, Design>();
  const design = (cell: Cell): Design => {
    let d = designs.get(cell);
    if (d) return d;
    const isRoot = cell === tiling.root;
    const edges = [0, 1, 2, 3].map((e) => {
      if (isRoot && e === ENTRANCE.edge) return "portal" as const;
      const n = tiling.neighbor(cell, e);
      if (n === tiling.root && n.next.indexOf(cell) === ENTRANCE.edge) return "portal" as const;
      const planned = plan.edges.get(pair(cell.key, n.key));
      if (planned) return planned;
      if (isRoot || n === tiling.root) return "door" as const;
      return edgeKind(cell.key, n.key);
    });
    const floor = plan.floors.get(cell.key);
    const bare = new Set([0, 1, 2, 3].filter((v) => plan.noPost.has(`${cell.key}|${v}`)));
    d = { edges, floor: floor ? new Color(floor) : FLOORS[Math.floor(hashKey(cell.key) * FLOORS.length)], walls: [...wallsOf(edges, isRoot, bare), ...(plan.walls.get(cell.key) ?? [])] };
    designs.set(cell, d);
    return d;
  };

  const space = new HyperSpace({
    world: host.world,
    character: host.character,
    look: host.look,
    tiling,
    radius: R,
    sight: SIGHT,
    door: { cell: tiling.root, edge: ENTRANCE.edge, width: DOOR.width, height: DOOR.height, origin: ENTRANCE.origin, forward: ENTRANCE.forward },
    walls: (cell) => design(cell).walls,
    uniforms,
    proxies,
    boxGeometry,
    held: host.held,
  });

  const pickupsByCell = new Map<string, Pickup[]>();
  for (const p of plan.pickups) pickupsByCell.set(p.cell, [...(pickupsByCell.get(p.cell) ?? []), p]);

  let entries: { seen: Seen; items: Item[] }[] = [];
  let built = -1;
  const rebuild = () => {
    built = space.version;
    const edgesDone = new Set<string>();
    const postsDone = new Set<string>();
    const at = (m: M3, x: number, z: number) => {
      const p = apply(m, [x / R, z / R, 1]);
      const n = 1 / Math.sqrt(p[2] * p[2] - p[0] * p[0] - p[1] * p[1]);
      return `${Math.round(p[0] * n * 50)},${Math.round(p[1] * n * 50)}`;
    };
    const kv = KLEIN.mid;
    entries = [];
    for (const s of space.seen.values()) {
      const d = design(s.cell);
      const items: Item[] = [{ name: "floor", m: s.m, tint: d.floor }];
      for (let e = 0; e < 4; e++) {
        const m = mul(s.m, turn(e));
        const id = at(m, M, 0);
        const kind = d.edges[e];
        if (!edgesDone.has(id)) {
          edgesDone.add(id);
          if (kind === "solid") items.push({ name: "solid", m }, { name: "trim-solid", m });
          else if (kind === "window") items.push({ name: "window", m }, { name: "trim-solid", m });
          else if (kind === "door" || kind === "portal") items.push({ name: "door", m }, { name: "trim-door", m });
          else items.push({ name: "trim-open", m });
        }
        const pid = at(m, kv * R, kv * R);
        if (!postsDone.has(pid)) {
          postsDone.add(pid);
          if (!plan.noPost.has(`${s.cell.key}|${e}`)) items.push({ name: "post", m });
        }
      }
      if (s.cell === tiling.root) items.push({ name: "backing", m: mul(s.m, turn(ENTRANCE.edge)) });
      for (const p of plan.decor.get(s.cell.key) ?? []) items.push({ name: p.name, m: mul(s.m, p.local) });
      for (const p of pickupsByCell.get(s.cell.key) ?? []) items.push({ name: p.part, m: mul(s.m, p.local), pickup: p.id });
      entries.push({ seen: s, items });
    }
  };

  const forward = new Vector3();
  const dir = new Vector3();
  const inv = new Float64Array(9);
  const draw = () => {
    const cam = host.camera;
    let cone: number;
    if (space.inside) {
      cam.getWorldDirection(forward).setY(0).normalize();
      const pitch = Math.abs(host.look.pitch);
      cone = pitch > 0.95 ? Math.PI : Math.atan(Math.tan(((cam.fov / 2) * Math.PI) / 180) * cam.aspect) + 0.25 + pitch * 0.5;
    } else {
      forward.subVectors(ENTRANCE.origin, cam.position).setY(0);
      cone = Math.atan2(DOOR.width / 2 + 0.3, forward.length()) + 0.08;
      forward.normalize();
    }
    invert(space.pose, inv);
    const cb = Math.cos(space.beta);
    const sb = Math.sin(space.beta);
    const lit = pocket.found(HYPER_UNLOCK.five);
    parts.begin();
    for (const e of entries) {
      const q = apply(mul(inv, e.seen.m), [0, 0, 1]);
      const [cx, cy] = logPoint(q);
      const d = Math.hypot(cx, cy);
      if (d > 1.1) {
        dir.set(cx * cb + cy * sb, 0, -cx * sb + cy * cb).normalize();
        const off = Math.acos(Math.max(-1, Math.min(1, dir.dot(forward))));
        const half = Math.asin(Math.min(1, Math.sinh(TILE.vertex) / Math.sinh(d)));
        if (off - half > cone) continue;
      }
      const far = d > 2.3;
      for (const it of e.items) {
        if (it.pickup && pocket.has(it.pickup)) continue;
        const name = lit && LIT[it.name] ? LIT[it.name] : far && FAR.has(it.name) ? `${it.name}-far` : it.name;
        parts.put(name, it.m, it.tint);
      }
    }
    parts.end();
  };

  const offs: (() => void)[] = [];
  const pickMaterial = new MeshBasicMaterial({ visible: false });
  const pickGeometry = new SphereGeometry(0.28, 8, 6);
  const grabbable = plan.pickups.map((p) => {
    const proxy = new Mesh(pickGeometry, pickMaterial);
    proxy.visible = false;
    proxy.name = p.id;
    group.add(proxy);
    offs.push(
      host.interact.register({
        id: p.id,
        label: p.label,
        object: proxy,
        enabled: () => proxy.visible,
        act: () => {
          if (pocket.give(p.id)) proxy.visible = false;
        },
      }),
    );
    return { p, proxy };
  });
  const placeProxies = () => {
    for (const { p, proxy } of grabbable) {
      const s = space.inside && !pocket.has(p.id) ? space.seen.get(p.cell) : undefined;
      proxy.visible = !!s && s.d < 2.4;
      if (s && proxy.visible) space.chart(s, p.local, p.y + 0.15, proxy.position);
    }
  };

  const jugCell = tiling.cells.get(plan.jug.cell)!;
  const jug = createJug(host.world, host.scene, { position: new Vector3(0, 600, 2990), fill: 0.7, capped: true, name: "hyper-jug" });
  space.adopt(jug.body, [jug.object]);
  space.placeLoose(jug.body, jugCell, plan.jug.local, 0.3);
  offs.push(host.interact.register({ id: "hyper-jug", label: "Water jug", object: jug.object, enabled: () => !jug.body.held && space.inside, act: () => host.grab(jug.body, jug.object) }));

  const loops = [loop(plan.pentagon, HYPER_UNLOCK.five), loop(plan.ring, HYPER_UNLOCK.long)];
  let lastCell = "";
  const track = () => {
    const key = space.inside ? space.cell.key : "";
    if (key === lastCell) return;
    lastCell = key;
    if (key === plan.behind) pocket.unlock(HYPER_UNLOCK.behind);
    for (const l of loops) l(key);
  };

  let cost = 0;
  let costFrames = 0;
  const probe = {
    get root() {
      return tiling.root.key;
    },
    intrusions() {
      const mine = new Set<Object3D>([group, frame, skyWindow, mask.mesh, jug.object]);
      const room = new Box3(new Vector3(ENTRANCE.origin.x - 10, -1, ENTRANCE.origin.z + 0.02), new Vector3(ENTRANCE.origin.x + 10, 6, ENTRANCE.origin.z + 10));
      const out: string[] = [];
      host.scene.traverse((o) => {
        if (!(o instanceof Mesh) || !o.visible) return;
        for (let a: Object3D | null = o; a; a = a.parent) if (mine.has(a)) return;
        const b = new Box3().setFromObject(o);
        if (b.intersectsBox(room)) out.push(`${o.name || o.type} ${b.min.toArray().map((v) => v.toFixed(2))} ${b.max.toArray().map((v) => v.toFixed(2))}`);
      });
      return out;
    },
    plan: { pentagon: plan.pentagon, behind: plan.behind, plinth: plan.plinth, gallery: plan.gallery, hall: plan.hall, ring: plan.ring, pickups: plan.pickups.map((p) => p.id) },
    pose() {
      return split(space.pose);
    },
    travel(a: number, b: number) {
      space.travel(a, b);
    },
    center() {
      space.settle(identity());
    },
    visit(key: string) {
      const cell = tiling.cells.get(key);
      if (cell) space.teleport(cell, identity());
      return !!cell;
    },
    face(key: string, y = 1.4, toward?: string) {
      const p = toward ? plan.pickups.find((x) => x.id === toward) : undefined;
      const s = space.seen.get(p ? p.cell : key);
      if (!s) return false;
      const at = space.chart(s, p ? p.local : identity(), p ? p.y : y, new Vector3()).at;
      const d = at.sub(host.camera.position);
      host.look.set(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
      return true;
    },
    lantern() {
      const s = space.seen.get(tiling.root.key);
      const l = plan.decor.get(tiling.root.key)!.find((x) => x.name === "lantern")!;
      return s ? space.chart(s, l.local, 1.8, new Vector3()).at.toArray() : null;
    },
    approach(id: string, back = 0.24) {
      const p = plan.pickups.find((x) => x.id === id)!;
      space.teleport(tiling.cells.get(p.cell)!, mul(p.local, boost(-back, 0)));
      const b = host.character.body.position;
      host.character.teleport(new Vector3(b.x, p.y + 0.02, b.z));
    },
    edges(key: string) {
      const cell = tiling.cells.get(key);
      return cell ? design(cell).edges : null;
    },
    reachable() {
      return grabbable.filter((g) => g.proxy.visible).map((g) => g.p.id);
    },
    jug() {
      return { position: jug.body.position.toArray(), visible: jug.object.visible, fill: jug.fill, held: jug.body.held };
    },
    cost() {
      return costFrames ? cost / costFrames : 0;
    },
    resetCost() {
      cost = 0;
      costFrames = 0;
    },
    get inside() {
      return space.inside;
    },
    get cell() {
      return space.cell.key;
    },
    get heading() {
      return space.heading;
    },
    get instances() {
      return parts.instances;
    },
    get triangles() {
      return parts.triangles;
    },
    get seen() {
      return space.seen.size;
    },
  };

  if (import.meta.env.DEV) (window as unknown as { __hyper?: typeof probe }).__hyper = probe;

  return {
    space,
    probe,
    step() {
      const t = performance.now();
      space.update();
      if (space.version !== built) rebuild();
      track();
      cost += performance.now() - t;
    },
    frame() {
      const t = performance.now();
      space.frame();
      const toDoor = dir.subVectors(ENTRANCE.origin, host.camera.position);
      const seesDoor = space.inside || (toDoor.dot(ENTRANCE.forward) > 0 && toDoor.length() < 60 && host.camera.getWorldDirection(forward).dot(toDoor.normalize()) > 0.1);
      group.visible = seesDoor;
      if (seesDoor) draw();
      placeProxies();
      sky.position.copy(host.camera.position);
      sky.visible = space.inside;
      skyWindow.visible = !space.inside;
      mask.update(space.inside);
      twist.value = -space.beta;
      if (host.root) {
        host.root.dataset.hyper = space.inside ? "in" : "out";
        host.root.dataset.hyperCell = space.cell.key;
      }
      cost += performance.now() - t;
      costFrames++;
    },
    dispose() {
      if (import.meta.env.DEV) delete (window as unknown as { __hyper?: typeof probe }).__hyper;
      offs.forEach((off) => off());
      jug.dispose();
      space.dispose();
      mask.dispose();
      for (const b of frameBodies) host.world.remove(b);
      parts.dispose();
      pickGeometry.dispose();
      pickMaterial.dispose();
      disposeTree(group);
      disposeTree(frame);
      frame.removeFromParent();
      group.removeFromParent();
      boxGeometry.dispose();
    },
  };
}

function loop(order: string[], unlock: string) {
  let at = -1;
  let way = 0;
  let steps = 0;
  return (key: string) => {
    const i = order.indexOf(key);
    if (i < 0) {
      at = -1;
      steps = 0;
      return;
    }
    if (at >= 0) {
      const d = (i - at + order.length) % order.length;
      const s = d === 1 ? 1 : d === order.length - 1 ? -1 : 0;
      steps = s !== 0 && (way === 0 || s === way) ? steps + 1 : s === 0 ? 0 : 1;
      way = s;
    } else {
      way = 0;
      steps = 0;
    }
    at = i;
    if (steps >= order.length) pocket.unlock(unlock);
  };
}

function wallsOf(edges: EdgeKind[], root: boolean, bare: Set<number>): Wall[] {
  const out: Wall[] = [];
  const t = WALL.thick;
  const g = along(DOOR.width / 2);
  const rot = (e: number, x: number, z: number): [number, number] => {
    const a = (e * Math.PI) / 2;
    return [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
  };
  edges.forEach((kind, e) => {
    const seg = (z0: number, z1: number) => out.push({ a: rot(e, M, z0), b: rot(e, M, z1), thick: t, y0: 0, y1: WALL.height });
    if (kind === "solid" || kind === "window") seg(-M, M);
    else if (kind === "door" || kind === "portal") {
      seg(-M, -g);
      seg(g, M);
    }
    if (kind === "portal" && root) out.push({ a: rot(e, M + BACKING + 0.04, -g - 0.1), b: rot(e, M + BACKING + 0.04, g + 0.1), thick: 0.08, y0: 0, y1: DOOR.height });
    if (bare.has(e)) return;
    const p = rot(e, M, M);
    const q = rot(e, M - POST * 0.7, M - POST * 0.7);
    out.push({ a: q, b: p, thick: POST * 2, y0: 0, y1: WALL.height + 0.2 });
  });
  return out;
}
