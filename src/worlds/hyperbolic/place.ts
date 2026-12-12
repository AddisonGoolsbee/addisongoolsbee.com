import { BoxGeometry, Color, Group, Mesh, Quaternion, SphereGeometry, Vector3, type PerspectiveCamera, type Scene } from "three";
import { box, type Body, type CharacterController, type World } from "../../engine/physics3d";
import type { Look } from "../../engine/look";
import { apply, identity, invert, logPoint, mul, split, type M3 } from "../../engine/hyper/lorentz";
import { Parts } from "../../engine/hyper/parts";
import { HyperSpace, type Wall } from "../../engine/hyper/space";
import { KLEIN, TILE, Tiling, turn, type Cell } from "../../engine/hyper/tiling";
import type { Seen } from "../../engine/hyper/view";
import { hyperUniforms, skyMaterial } from "../../engine/hyper/warp";
import { createMask } from "../../engine/hyper/mask";
import { disposeTree } from "../../engine/style";
import { BACKING, backingGeometry, floorGeometry, frameModel, postGeometry, trimGeometry, wallGeometry } from "./build";
import { DOOR, ENTRANCE, M, POST, R, SIGHT, WALL, along, edgeKind, hashKey, type EdgeKind } from "./layout";

export interface PlaceHost {
  scene: Scene;
  world: World;
  character: CharacterController;
  look: Look;
  camera: PerspectiveCamera;
  root?: HTMLElement;
}

interface Design {
  edges: EdgeKind[];
  floor: Color;
  walls: Wall[];
}

const FLOORS = ["#1d5f66", "#22717a", "#184f5a", "#2a7f86"].map((c) => new Color(c));

export function mountHyperbolic(host: PlaceHost) {
  const tiling = new Tiling();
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
  parts.define("trim-solid", trimGeometry("solid"), { capacity: 900, outline: false });
  parts.define("trim-door", trimGeometry("door"), { capacity: 900, outline: false });
  parts.define("trim-open", trimGeometry("open"), { capacity: 900, outline: false });
  parts.define("post", postGeometry(), { capacity: 900 });
  parts.define("backing", backingGeometry(), { capacity: 2 });

  const sky = new Mesh(new SphereGeometry(34, 32, 16), skyMaterial(uniforms));
  sky.frustumCulled = false;
  sky.renderOrder = -2000;
  sky.raycast = () => {};
  group.add(sky);

  const frame = frameModel();
  frame.position.copy(ENTRANCE.origin);
  frame.rotation.y = Math.atan2(ENTRANCE.forward.x, ENTRANCE.forward.z);
  host.scene.add(frame);
  frame.traverse((o) => (o.renderOrder = -1500));
  const mask = createMask();
  group.add(mask.mesh);
  const w2 = DOOR.width / 2;
  const corners = [
    ENTRANCE.origin.clone().addScaledVector(new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), frame.rotation.y), -w2),
    ENTRANCE.origin.clone().addScaledVector(new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), frame.rotation.y), w2),
  ];
  corners.push(corners[1].clone().setY(DOOR.height), corners[0].clone().setY(DOOR.height));
  const axis = new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), frame.rotation.y);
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
    const edges = [0, 1, 2, 3].map((e) => {
      if (cell === tiling.root && e === ENTRANCE.edge) return "portal" as const;
      const n = tiling.neighbor(cell, e);
      if (n === tiling.root && n.next.indexOf(cell) === ENTRANCE.edge) return "portal" as const;
      if (cell === tiling.root || n === tiling.root) return "door" as const;
      return edgeKind(cell.key, n.key);
    });
    d = { edges, floor: FLOORS[Math.floor(hashKey(cell.key) * FLOORS.length)], walls: wallsOf(edges, cell === tiling.root) };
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
  });

  interface Item {
    name: string;
    m: M3;
    tint?: Color;
  }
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
          else if (kind === "door" || kind === "portal") items.push({ name: "door", m }, { name: "trim-door", m });
          else items.push({ name: "trim-open", m });
        }
        const pid = at(m, kv * R, kv * R);
        if (!postsDone.has(pid)) {
          postsDone.add(pid);
          items.push({ name: "post", m });
        }
      }
      if (s.cell === tiling.root) items.push({ name: "backing", m: mul(s.m, turn(ENTRANCE.edge)) });
      entries.push({ seen: s, items });
    }
  };

  const FAR = new Set(["floor", "solid", "door"]);
  const forward = new Vector3();
  const dir = new Vector3();
  const inv = new Float64Array(9);
  const draw = () => {
    const cam = host.camera;
    cam.getWorldDirection(forward).setY(0).normalize();
    const pitch = Math.abs(host.look.pitch);
    const cone = pitch > 0.95 ? Math.PI : Math.atan(Math.tan(((cam.fov / 2) * Math.PI) / 180) * cam.aspect) + 0.25 + pitch * 0.5;
    invert(space.pose, inv);
    const cb = Math.cos(space.beta);
    const sb = Math.sin(space.beta);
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
      for (const it of e.items) parts.put(far && FAR.has(it.name) ? `${it.name}-far` : it.name, it.m, it.tint);
    }
    parts.end();
  };

  let cost = 0;
  let costFrames = 0;
  const probe = {
    get root() {
      return tiling.root.key;
    },
    pose() {
      return split(space.pose);
    },
    travel(a: number, b: number) {
      space.travel(a, b);
    },
    center() {
      space.settle(identity());
    },
    cost() {
      return costFrames ? cost / costFrames : 0;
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
      cost += performance.now() - t;
    },
    frame() {
      const t = performance.now();
      space.frame();
      const toDoor = dir.subVectors(ENTRANCE.origin, host.camera.position);
      const seesDoor = space.inside || (toDoor.dot(ENTRANCE.forward) > 0 && toDoor.length() < 60 && host.camera.getWorldDirection(forward).dot(toDoor.normalize()) > 0.1);
      group.visible = seesDoor;
      if (seesDoor) draw();
      sky.position.copy(host.camera.position);
      mask.update(host.camera, corners, space.inside);
      (sky.material as unknown as { uniforms: { uTwist: { value: number } } }).uniforms.uTwist.value = -space.beta;
      if (host.root) {
        host.root.dataset.hyper = space.inside ? "in" : "out";
        host.root.dataset.hyperCell = space.cell.key;
      }
      cost += performance.now() - t;
      costFrames++;
    },
    dispose() {
      if (import.meta.env.DEV) delete (window as unknown as { __hyper?: typeof probe }).__hyper;
      space.dispose();
      mask.dispose();
      for (const b of frameBodies) host.world.remove(b);
      parts.dispose();
      disposeTree(group);
      disposeTree(frame);
      frame.removeFromParent();
      group.removeFromParent();
      boxGeometry.dispose();
    },
  };
}

function wallsOf(edges: EdgeKind[], root: boolean): Wall[] {
  const out: Wall[] = [];
  const t = WALL.thick;
  const g = along(DOOR.width / 2);
  const rot = (e: number, x: number, z: number): [number, number] => {
    const a = (e * Math.PI) / 2;
    return [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
  };
  edges.forEach((kind, e) => {
    const seg = (z0: number, z1: number) => out.push({ a: rot(e, M, z0), b: rot(e, M, z1), thick: t, y0: 0, y1: WALL.height });
    if (kind === "solid") seg(-M, M);
    else if (kind === "door" || kind === "portal") {
      seg(-M, -g);
      seg(g, M);
    }
    if (kind === "portal" && root) out.push({ a: rot(e, M + BACKING + 0.04, -g - 0.1), b: rot(e, M + BACKING + 0.04, g + 0.1), thick: 0.08, y0: 0, y1: DOOR.height });
    const p = rot(e, M, M);
    const q = rot(e, M - POST * 0.7, M - POST * 0.7);
    out.push({ a: q, b: p, thick: POST * 2, y0: 0, y1: WALL.height + 0.2 });
  });
  return out;
}
