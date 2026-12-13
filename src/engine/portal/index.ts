import { Group, Matrix4, Vector3, type Camera, type Object3D, type Scene, type WebGLRenderer } from "three";
import { CHARACTER, capsule, frameQuaternion, type Body, type CharacterController, type Grabber, type Shape, type World } from "../physics3d";
import { crossing, local } from "./math";
import { Portal, type PortalSpec } from "./portal";
import { PortalRenderer, type Pass } from "./render";

export { Portal, type PortalSpec } from "./portal";
export { PORTAL_VIEW, type Pass } from "./render";
export { crossing, frame, link, oblique, clipPlane } from "./math";

export interface PortalsOptions {
  scene: Scene;
  world: World;
  cell: string;
}

export interface Side {
  at: Matrix4;
  cell: string;
}

interface Traveller {
  body: Body;
  object: Object3D | null;
  cell: string;
  doubles: Map<string, Object3D>;
}

export interface Heading {
  yaw: number;
  pitch: number;
  set(yaw: number, pitch: number): void;
}

interface Player {
  character: CharacterController;
  grabber: Grabber | null;
  cell: string;
  look: Heading | null;
}

export interface Crossing {
  body: Body;
  portal: Portal;
  player: boolean;
}

const here = new Vector3();
const dir = new Vector3();
const spot = new Vector3();

function hideable(objects: Object3D[]): Object3D[] {
  const out: Object3D[] = [];
  const walk = (o: Object3D) => {
    if ((o as Object3D & { isLight?: boolean }).isLight) return;
    let lit = false;
    o.traverse((c) => {
      if ((c as Object3D & { isLight?: boolean }).isLight) lit = true;
    });
    if (!lit) out.push(o);
    else for (const c of o.children) walk(c);
  };
  for (const o of objects) walk(o);
  return out;
}

export function scaleShape(shape: Shape, k: number): Shape {
  if (shape.type === "sphere") return { type: "sphere", radius: shape.radius * k };
  if (shape.type === "capsule") return { type: "capsule", radius: shape.radius * k, half: shape.half * k };
  const h = shape.hull;
  return {
    type: "hull",
    hull: {
      ...h,
      verts: h.verts.map((v) => v.clone().multiplyScalar(k)),
      faces: h.faces.map((f) => ({ ...f, offset: f.offset * k })),
      radius: h.radius * k,
    },
  };
}

export function resizeBody(body: Body, k: number) {
  body.reshape(scaleShape(body.shape, k));
  if (!body.dynamic) return;
  body.mass *= k ** 3;
  body.invMass = 1 / body.mass;
  body.invInertiaLocal = body.invInertiaLocal.map((v) => v / k ** 5);
}

export function resizeCharacter(c: CharacterController, k: number) {
  const o = c.o;
  o.radius *= k;
  o.height *= k;
  o.step *= k;
  o.eye *= k;
  o.crouch *= k;
  o.standoff *= k;
  o.head *= k;
  o.speed *= k;
  o.jump *= Math.sqrt(k);
  const length = c.height - o.step;
  c.ride = o.step + length / 2;
  c.body.reshape(capsule(o.radius, length));
  c.legs.reshape(capsule(o.radius, o.step + o.radius - CHARACTER.lift));
  const eye = c as unknown as { eyeHeight: number };
  eye.eyeHeight *= k;
}

function carryBody(body: Body, p: Portal) {
  body.position.applyMatrix4(p.link);
  body.previous.position.applyMatrix4(p.link);
  body.quaternion.premultiply(p.rotation);
  body.previous.quaternion.premultiply(p.rotation);
  body.velocity.applyQuaternion(p.rotation).multiplyScalar(p.scale);
  body.angular.applyQuaternion(p.rotation);
  if (Math.abs(p.scale - 1) > 1e-6) resizeBody(body, p.scale);
  body.updateInertia();
  body.stamp = -1;
  body.wake();
}

export function createPortals(o: PortalsOptions) {
  const { scene, world } = o;
  const view = new PortalRenderer();
  const portals: Portal[] = [];
  const cells = new Map<string, Object3D[]>();
  const loose = new Map<string, Group>();
  const travellers = new Map<Body, Traveller>();
  const passes = new Set<(pass: Pass) => void>();
  const crossings = new Set<(c: Crossing) => void>();
  let player: Player | null = null;
  let camera: Camera | null = null;
  let shown = "";

  const looseGroup = (cell: string) => {
    let g = loose.get(cell);
    if (!g) {
      g = new Group();
      g.name = `portal-loose-${cell}`;
      scene.add(g);
      loose.set(cell, g);
    }
    return g;
  };

  const showCell = (cell: string) => {
    if (cell === shown) return;
    shown = cell;
    for (const [name, objects] of cells) for (const ob of objects) ob.visible = name === cell;
    for (const [name, g] of loose) g.visible = name === cell || !cells.has(name);
  };

  const emit = (c: Crossing) => {
    for (const fn of crossings) fn(c);
  };

  const moveObject = (t: Traveller, p: Portal) => {
    t.cell = p.into;
    if (t.object) looseGroup(p.into).add(t.object);
    if (t.object && Math.abs(p.scale - 1) > 1e-6) t.object.scale.multiplyScalar(p.scale);
    for (const d of t.doubles.values()) d.visible = false;
  };

  const cross = (body: Body, cell: string) => {
    for (const p of portals) {
      if (!p.travel || p.from !== cell || !p.open()) continue;
      if (crossing(p.inverse, p.width, p.height, body.previous.position, body.position) >= 0) return p;
    }
    return null;
  };

  const carryPlayer = (pl: Player, p: Portal) => {
    const c = pl.character;
    const velocity = c.body.velocity.clone().applyQuaternion(p.rotation).multiplyScalar(p.scale);
    const before = c.body.previous.position.clone().applyMatrix4(p.link);
    const feet = c.feet.applyMatrix4(p.link);
    const turned = c.forward.clone().applyQuaternion(p.rotation);
    const up = c.up.clone().applyQuaternion(p.rotation);
    if (pl.look && up.dot(c.up) > 1 - 1e-9) {
      const turn = Math.atan2(spot.crossVectors(c.forward, turned).dot(c.up), c.forward.dot(turned));
      pl.look.set(pl.look.yaw + turn, pl.look.pitch);
      c.yaw += turn;
    } else c.forward.copy(turned);
    if (Math.abs(p.scale - 1) > 1e-6) resizeCharacter(c, p.scale);
    c.teleport(feet, up);
    c.body.velocity.copy(velocity);
    c.body.previous.position.copy(before);
    frameQuaternion(c.up, c.forward, c.body.previous.quaternion);
    pl.cell = p.into;
    const held = pl.grabber?.held;
    if (held) {
      carryBody(held, p);
      const t = travellers.get(held);
      if (t) moveObject(t, p);
      const look = camera ? camera.getWorldDirection(dir).applyQuaternion(p.rotation) : c.heading(dir);
      pl.grabber!.aim(c.eye(1, spot), look);
    }
    emit({ body: c.body, portal: p, player: true });
  };

  const offStep = world.onStepEnd(() => {
    if (player) {
      const p = cross(player.character.body, player.cell);
      if (p) carryPlayer(player, p);
    }
    for (const t of travellers.values()) {
      if (t.body.held || !t.body.dynamic || t.body.sleeping) continue;
      const p = cross(t.body, t.cell);
      if (!p) continue;
      carryBody(t.body, p);
      moveObject(t, p);
      emit({ body: t.body, portal: p, player: false });
    }
  });

  const straddles = (p: Portal, inverse: Matrix4, t: Traveller) => {
    const l = local(inverse, t.body.position, here);
    const r = t.body.radius * Math.cbrt(Math.abs(inverse.determinant()));
    return Math.abs(l.z) < r && Math.abs(l.x) < p.width / 2 + r && l.y > -r && l.y < p.height + r;
  };

  const mirror = (from: Object3D, to: Object3D) => {
    to.visible = from.visible;
    for (let i = 0; i < from.children.length && i < to.children.length; i++) {
      const a = from.children[i];
      const b = to.children[i];
      b.position.copy(a.position);
      b.quaternion.copy(a.quaternion);
      b.scale.copy(a.scale);
      mirror(a, b);
    }
  };

  const updateDoubles = () => {
    for (const t of travellers.values()) {
      if (!t.object) continue;
      const used = new Set<string>();
      for (const p of portals) {
        if (!p.travel) continue;
        const forward = p.from === t.cell && straddles(p, p.inverse, t);
        const backward = !p.pair && p.into === t.cell && straddles(p, p.toInverse, t);
        if (!forward && !backward) continue;
        const key = `${p.id}:${forward ? "f" : "b"}`;
        used.add(key);
        let d = t.doubles.get(key);
        if (!d) {
          d = t.object.clone(true);
          d.matrixAutoUpdate = false;
          d.traverse((n) => (n.raycast = () => {}));
          t.doubles.set(key, d);
        }
        looseGroup(forward ? p.into : p.from).add(d);
        t.object.updateMatrixWorld(true);
        d.matrix.multiplyMatrices(forward ? p.link : p.back, t.object.matrixWorld);
        mirror(t.object, d);
        d.visible = t.object.visible;
      }
      for (const [key, d] of t.doubles) if (!used.has(key)) d.visible = false;
    }
  };

  const anchor = new Vector3();
  const crossedCamera = (cam: Camera) => {
    if (!player) return null;
    const b = player.character.body;
    anchor.lerpVectors(b.previous.position, b.position, world.alpha);
    here.setFromMatrixPosition(cam.matrixWorld);
    for (const p of portals) {
      if (p.from !== player.cell || !p.open()) continue;
      if (crossing(p.inverse, p.width, p.height, anchor, here) >= 0) return p;
    }
    return null;
  };

  const system = {
    portals,
    get renderer() {
      return view;
    },
    get current() {
      return player?.cell ?? o.cell;
    },
    get shown() {
      return shown;
    },
    add(spec: PortalSpec) {
      const p = new Portal(spec);
      portals.push(p);
      return p;
    },
    pair(id: string, a: Side, b: Side, size: [number, number], extra: Partial<PortalSpec> = {}) {
      const ab = system.add({ ...extra, id: `${id}:a`, at: a.at, to: b.at, size, from: a.cell, into: b.cell });
      const ba = system.add({ ...extra, id: `${id}:b`, at: b.at, to: a.at, size, from: b.cell, into: a.cell });
      ab.pair = ba;
      ba.pair = ab;
      return [ab, ba] as const;
    },
    remove(p: Portal) {
      const i = portals.indexOf(p);
      if (i >= 0) portals.splice(i, 1);
      if (p.pair) p.pair.pair = null;
    },
    cell(name: string, objects: Object3D[]) {
      cells.set(name, hideable(objects));
      shown = "";
      return () => {
        cells.delete(name);
        shown = "";
      };
    },
    loose: looseGroup,
    follow(character: CharacterController, grabber: Grabber | null, look: Heading | null, cell = o.cell) {
      player = { character, grabber, cell, look };
    },
    track(body: Body, object: Object3D | null, cell: string) {
      const t: Traveller = { body, object, cell, doubles: new Map() };
      travellers.set(body, t);
      if (object) looseGroup(cell).add(object);
      return () => {
        for (const d of t.doubles.values()) d.removeFromParent();
        travellers.delete(body);
      };
    },
    where(body: Body) {
      if (player && body === player.character.body) return player.cell;
      return travellers.get(body)?.cell ?? null;
    },
    onPass(fn: (pass: Pass) => void) {
      passes.add(fn);
      return () => passes.delete(fn);
    },
    onCross(fn: (c: Crossing) => void) {
      crossings.add(fn);
      return () => crossings.delete(fn);
    },
    render(renderer: WebGLRenderer, sceneToDraw: Scene, cam: Camera) {
      camera = cam;
      for (const p of portals) p.update();
      updateDoubles();
      const crossed = crossedCamera(cam);
      view.render(renderer, sceneToDraw, cam, portals, system.current, crossed, (pass) => {
        showCell(pass.cell);
        for (const fn of passes) fn(pass);
      });
    },
    dispose() {
      offStep();
      for (const t of travellers.values()) for (const d of t.doubles.values()) d.removeFromParent();
      travellers.clear();
      for (const g of loose.values()) g.removeFromParent();
      loose.clear();
      cells.clear();
      portals.length = 0;
      passes.clear();
      crossings.clear();
      player = null;
      view.dispose();
    },
  };
  return system;
}

export type Portals = ReturnType<typeof createPortals>;
