import { Box3, BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector3, type Object3D } from "three";
import { box, type Body } from "../../../engine/physics3d";
import { CubeTiling } from "../../../engine/hyper/cube";
import { apply, identity, mul, rotation, type M3, type P3 } from "../../../engine/hyper/lorentz";
import { createMask } from "../../../engine/hyper/mask";
import { Parts } from "../../../engine/hyper/parts";
import { HyperSpace } from "../../../engine/hyper/space";
import { boost, invert, logPoint } from "../../../engine/hyper/sphere";
import { turn } from "../../../engine/hyper/tiling";
import { hyperUniforms, skyMaterial } from "../../../engine/hyper/warp";
import { disposeTree } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { HYPER_ITEM, HYPER_UNLOCK } from "../../../pocket/hyperbolic";
import { frameModel } from "../build";
import { loop } from "../loop";
import type { PlaceHost } from "../place";
import { globeGeometry, orbGeometry, orbPlinthGeometry, selfGeometry, sphereFloor, spherePost, sphereTrim } from "./build";
import { DOOR_S, ENTRANCE_S, HALL, MS, RS, SELF } from "./layout";
import { DOOR_FRAME, equator, makeSpherePlan, rampHeight } from "./plan";

const FLOORS = ["#7a3d63", "#5c3a73", "#6a3550", "#4f3a6e", "#76425f", "#5a3360"].map((c) => new Color(c));

export function mountSphere(host: PlaceHost, neighbors: Object3D[]) {
  const tiling = new CubeTiling();
  const plan = makeSpherePlan(tiling);
  const uniforms = hyperUniforms(RS, 1);
  uniforms.hFogRange.value.set(18, 40);
  const group = new Group();
  group.name = "sphere";
  host.scene.add(group);
  const parts = new Parts(uniforms);
  group.add(parts.group);
  parts.define("floor", sphereFloor(12), { capacity: 8, outline: false });
  parts.define("trim", sphereTrim(), { capacity: 16, outline: false });
  parts.define("post", spherePost(), { capacity: 12 });
  parts.define("orb", orbGeometry(), { capacity: 1, glow: 0.7, clear: 0.4 });
  parts.define("orb-plinth", orbPlinthGeometry(), { capacity: 1 });
  parts.define("globe", globeGeometry(), { capacity: 1, glow: 0.4 });
  const lift = { value: 0 };
  parts.define("self", selfGeometry(), { capacity: 1, images: [1], lift });
  for (const [name, g] of plan.geometries) parts.define(name, g, { capacity: 1 });

  const twist = { value: 0 };
  const sky = new Mesh(new SphereGeometry(34, 32, 16), skyMaterial(uniforms, twist));
  sky.frustumCulled = false;
  sky.renderOrder = -2000;
  sky.raycast = () => {};
  group.add(sky);

  const frame = frameModel(DOOR_S, "berry");
  frame.position.copy(ENTRANCE_S.origin);
  frame.rotation.y = Math.atan2(ENTRANCE_S.forward.x, ENTRANCE_S.forward.z);
  host.scene.add(frame);
  frame.traverse((o) => (o.renderOrder = -1500));
  const axis = new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), frame.rotation.y);
  const skyWindow = new Mesh(new PlaneGeometry(DOOR_S.width, DOOR_S.height), skyMaterial(uniforms, twist, { window: true }));
  skyWindow.position.copy(ENTRANCE_S.origin).addScaledVector(ENTRANCE_S.forward, 0.02).setY(DOOR_S.height / 2);
  skyWindow.rotation.y = frame.rotation.y;
  skyWindow.renderOrder = -2100;
  skyWindow.raycast = () => {};
  group.add(skyWindow);
  const mask = createMask(ENTRANCE_S.origin, axis, ENTRANCE_S.forward, DOOR_S.width, DOOR_S.height);
  group.add(mask.mesh);
  const frameBodies: Body[] = [];
  const fixed = (size: [number, number, number], at: Vector3) =>
    frameBodies.push(host.world.add({ shape: box(...size), kind: "static", position: at, quaternion: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), frame.rotation.y), name: "sphere-frame" }));
  for (const s of [-1, 1]) fixed([0.16, DOOR_S.height + 0.16, 0.34], ENTRANCE_S.origin.clone().addScaledVector(axis, s * (DOOR_S.width / 2 + 0.08)).setY((DOOR_S.height + 0.16) / 2));
  fixed([DOOR_S.width + 0.32, 0.16, 0.34], ENTRANCE_S.origin.clone().setY(DOOR_S.height + 0.08));

  const proxies = new Group();
  group.add(proxies);
  const boxGeometry = new BoxGeometry(1, 1, 1);

  const space = new HyperSpace({
    world: host.world,
    character: host.character,
    look: host.look,
    tiling,
    radius: RS,
    sight: Math.PI,
    entry: { across: HALL.out / RS, depth: HALL.leg / RS },
    reach: 2,
    door: { cell: tiling.root, edge: 0, frame: DOOR_FRAME, width: DOOR_S.width, height: DOOR_S.height, origin: ENTRANCE_S.origin, forward: ENTRANCE_S.forward },
    walls: (cell) => plan.walls.get(cell)!,
    uniforms,
    proxies,
    boxGeometry,
    held: host.held,
  });

  const cells = [...tiling.cells.values()];
  const tint = new Map(cells.map((c, i) => [c, FLOORS[i]]));
  const key = (p: ArrayLike<number>) => `${Math.round(p[0] * 40)},${Math.round(p[1] * 40)},${Math.round(p[2] * 40)}`;
  const statics = new Map<string, { name: string; m: M3 }[]>();
  {
    const done = new Set<string>();
    for (const c of cells) {
      const f = tiling.frames.get(c)!;
      const list = [{ name: "floor", m: identity() }];
      for (let e = 0; e < 4; e++) {
        const m = turn(e);
        const edge = key(apply(mul(f, m), [MS / Math.hypot(MS, RS), 0, RS / Math.hypot(MS, RS)]));
        if (!done.has(edge)) {
          done.add(edge);
          list.push({ name: "trim", m });
        }
        const g = Math.hypot(MS, MS, RS);
        const corner = key(apply(mul(f, m), [MS / g, MS / g, RS / g]));
        if (!done.has(corner)) {
          done.add(corner);
          list.push({ name: "post", m });
        }
      }
      for (const it of plan.items.get(c)!) list.push(it);
      statics.set(c.key, list);
    }
  }

  const deckCell = plan.deck.cell;
  const self = new Float64Array(9);
  const behind = boost(0, SELF.back / RS);
  const draw = () => {
    parts.begin();
    for (const s of space.seen.values()) {
      for (const it of statics.get(s.cell.key)!) parts.put(it.name, mul(s.m, it.m), it.name === "floor" ? tint.get(s.cell) : undefined);
      if (s.cell === deckCell && !pocket.has(HYPER_ITEM.world)) parts.put("globe", mul(s.m, plan.deck.local));
    }
    if (space.inside) {
      lift.value = host.character.feet.y;
      parts.put("self", mul(mul(space.pose, rotation(-space.heading), self), behind, self));
    }
    parts.end();
  };

  const offs: (() => void)[] = [];
  const pickMaterial = new MeshBasicMaterial({ visible: false });
  const pickGeometry = new SphereGeometry(0.28, 8, 6);
  const globe = new Mesh(pickGeometry, pickMaterial);
  globe.visible = false;
  globe.name = HYPER_ITEM.world;
  group.add(globe);
  offs.push(
    host.interact.register({
      id: HYPER_ITEM.world,
      label: "A small globe",
      object: globe,
      enabled: () => globe.visible,
      act: () => {
        if (pocket.give(HYPER_ITEM.world)) globe.visible = false;
      },
    }),
  );
  const placeGlobe = () => {
    const s = space.inside && !pocket.has(HYPER_ITEM.world) ? space.seen.get(deckCell.key) : undefined;
    globe.visible = !!s && s.d < 1.2 && host.character.feet.y > plan.deck.y - 0.3;
    if (s && globe.visible) space.chart(s, plan.deck.local, plan.deck.y + 0.2, globe.position);
  };

  const loops = [loop(plan.corner.map((c) => c.key), HYPER_UNLOCK.three), loop(plan.belt.map((c) => c.key), HYPER_UNLOCK.round)];
  let lastCell = "";
  const track = () => {
    const k = space.inside ? space.cell.key : "";
    if (k === lastCell) return;
    lastCell = k;
    for (const l of loops) l(k);
  };

  const beltCell = (p: P3) => plan.belt.reduce((best, c) => (apply(invert(tiling.frames.get(c)!), p)[2] > apply(invert(tiling.frames.get(best)!), p)[2] ? c : best));
  let cost = 0;
  let costFrames = 0;
  const probe = {
    get root() {
      return tiling.root.key;
    },
    plan: { belt: plan.belt.map((c) => c.key), corner: plan.corner.map((c) => c.key), far: plan.far.key, deck: deckCell.key },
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
    pose() {
      return space.pose.slice();
    },
    travel(a: number, b: number) {
      space.travel(a, b);
    },
    visit(cellKey: string) {
      const cell = tiling.cells.get(cellKey);
      if (cell) space.teleport(cell, identity());
      return !!cell;
    },
    equator(psi: number, off = 0, turnTo = 0, y?: number) {
      const p = equator(psi, off);
      const cell = beltCell(p);
      const inv = invert(tiling.frames.get(cell)!);
      const [dx, dy] = logPoint(apply(inv, p));
      const [ax, ay] = logPoint(apply(inv, equator(psi + 0.01, off)));
      space.teleport(cell, mul(boost(dx, dy), rotation(Math.atan2(ay - dy, ax - dx) + turnTo)));
      if (y !== undefined) {
        const b = host.character.body.position;
        host.character.teleport(new Vector3(b.x, y + 0.02, b.z));
      }
      return { cell: cell.key, height: rampHeight(psi) };
    },
    toward(psi: number, y = 1.4) {
      const p = equator(psi);
      const cell = beltCell(p);
      const s = space.seen.get(cell.key);
      if (!s) return false;
      const [dx, dy] = logPoint(apply(invert(tiling.frames.get(cell)!), p));
      const d = space.chart(s, boost(dx, dy), y, new Vector3()).at.sub(host.camera.position);
      host.look.set(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
      return true;
    },
    face(cellKey: string, y = 1.4) {
      const s = space.seen.get(cellKey);
      if (!s) return false;
      const at = space.chart(s, identity(), y, new Vector3()).at;
      const d = at.sub(host.camera.position);
      host.look.set(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z)));
      return true;
    },
    reachable() {
      return globe.visible;
    },
    intrusions() {
      const mine = new Set<Object3D>([group, frame, skyWindow, mask.mesh, ...neighbors]);
      const room = new Box3(new Vector3(ENTRANCE_S.origin.x - 4, -1, ENTRANCE_S.origin.z + 0.02), new Vector3(ENTRANCE_S.origin.x + 4, 6, ENTRANCE_S.origin.z + 5));
      const out: string[] = [];
      host.scene.traverse((o) => {
        if (!(o instanceof Mesh) || !o.visible) return;
        for (let a: Object3D | null = o; a; a = a.parent) if (mine.has(a)) return;
        const b = new Box3().setFromObject(o);
        if (b.intersectsBox(room)) out.push(`${o.name || o.type} ${b.min.toArray().map((v) => v.toFixed(2))} ${b.max.toArray().map((v) => v.toFixed(2))}`);
      });
      return out;
    },
    cost() {
      return costFrames ? cost / costFrames : 0;
    },
    resetCost() {
      cost = 0;
      costFrames = 0;
    },
  };
  if (import.meta.env.DEV) (window as unknown as { __sphere?: typeof probe }).__sphere = probe;

  const dir = new Vector3();
  const forward = new Vector3();
  return {
    space,
    probe,
    objects: [group, frame, skyWindow, mask.mesh],
    step() {
      const t = performance.now();
      space.update();
      track();
      cost += performance.now() - t;
    },
    frame() {
      const t = performance.now();
      space.frame();
      const toDoor = dir.subVectors(ENTRANCE_S.origin, host.camera.position);
      const seesDoor = space.inside || (toDoor.dot(ENTRANCE_S.forward) > 0 && toDoor.length() < 60 && host.camera.getWorldDirection(forward).dot(toDoor.normalize()) > 0.1);
      group.visible = seesDoor;
      if (seesDoor) draw();
      placeGlobe();
      sky.position.copy(host.camera.position);
      sky.visible = space.inside;
      skyWindow.visible = !space.inside;
      mask.update(space.inside);
      twist.value = -space.beta;
      if (host.root) {
        host.root.dataset.sphere = space.inside ? "in" : "out";
        host.root.dataset.sphereCell = space.cell.key;
      }
      cost += performance.now() - t;
      costFrames++;
    },
    dispose() {
      if (import.meta.env.DEV) delete (window as unknown as { __sphere?: typeof probe }).__sphere;
      offs.forEach((off) => off());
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
