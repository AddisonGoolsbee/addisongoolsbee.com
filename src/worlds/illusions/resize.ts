import { BoxGeometry, Mesh, Quaternion, Vector3, type Object3D } from "three";
import { box, GRAB, type Body, type CharacterController, type Grabber, type World } from "../../engine/physics3d";
import { HAND } from "../../engine/hand";
import type { Interact } from "../../engine/interact";
import { faceted, toon, withOutline } from "../../engine/style";

export const SIZE = { min: 0.5, hold: 1.6, max: 24, density: 260, heavy: 600, margin: 0.97 };
const SPREAD = Math.hypot(1, HAND.side, HAND.drop);

export const radiusOf = (size: Vector3) => size.length() / 2;

export function heldScale(s: number, distance: number, r1: number) {
  const gap = distance - SPREAD * s * r1;
  if (gap <= 0.05) return Math.min(SIZE.hold, s);
  return Math.max(SIZE.min, Math.min(SIZE.hold, (SPREAD * GRAB.hold * s) / gap));
}

export function castScale(eye: Vector3, points: Vector3[], hit: (from: Vector3, dir: Vector3, max: number) => number | null, far = 80) {
  let k = Infinity;
  const dir = new Vector3();
  for (const p of points) {
    const d0 = p.distanceTo(eye);
    if (d0 < 1e-4) continue;
    dir.subVectors(p, eye).divideScalar(d0);
    const d = hit(eye, dir, far) ?? far;
    k = Math.min(k, d / d0);
  }
  return k * SIZE.margin;
}

export function corners(center: Vector3, q: Quaternion, size: Vector3) {
  const out = [center.clone()];
  for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) out.push(new Vector3(x * size.x, y * size.y, z * size.z).applyQuaternion(q).add(center));
  return out;
}

export interface Toy {
  name: string;
  body: Body;
  mesh: Object3D;
  base: Vector3;
  scale: number;
}

export function createToys(o: { world: World; scene: Object3D; interact: Interact; grabber: Grabber; character: CharacterController; eye(out: Vector3): Vector3; aim(out: Vector3): Vector3; onChange(t: Toy): void }) {
  const toys: Toy[] = [];
  const offs: (() => void)[] = [];
  let pending: Toy | null = null;
  let placing = false;
  let last: Body | null = null;

  const make = (t: Toy, position: Vector3, quaternion: Quaternion) => {
    const size = t.base.clone().multiplyScalar(t.scale);
    const volume = size.x * size.y * size.z;
    const body = o.world.add({ shape: box(size.x, size.y, size.z), position, quaternion, mass: Math.min(SIZE.heavy, Math.max(0.15, volume * SIZE.density)), friction: 0.8, restitution: 0.05, name: t.name });
    o.world.bind(body, t.mesh);
    t.mesh.scale.setScalar(t.scale);
    return body;
  };

  const swap = (t: Toy, scale: number, position: Vector3, quaternion: Quaternion) => {
    o.world.unbind(t.mesh);
    o.world.remove(t.body);
    t.scale = scale;
    t.body = make(t, position, quaternion);
    o.onChange(t);
  };

  const eye = new Vector3();
  const aim = new Vector3();
  const grab = (t: Toy) => {
    o.eye(eye);
    o.aim(aim);
    const r1 = radiusOf(t.base);
    const s = heldScale(t.scale, eye.distanceTo(t.body.position), r1);
    const at = eye.clone().addScaledVector(aim, GRAB.hold + s * r1);
    swap(t, s, at, t.body.quaternion.clone());
    o.grabber.grab(t.body, at, eye);
  };

  const project = (t: Toy) => {
    o.eye(eye);
    const own = new Set([o.character.body, o.character.legs, t.body]);
    const size = t.base.clone().multiplyScalar(t.scale);
    const k = castScale(eye, corners(t.body.position, t.body.quaternion, size), (from, dir, max) => o.world.raycast(from, dir, max, (b) => !own.has(b))?.distance ?? null);
    const scale = Math.max(SIZE.min, Math.min(SIZE.max, t.scale * k));
    const at = eye.clone().addScaledVector(t.body.position.clone().sub(eye), scale / t.scale);
    swap(t, scale, at, t.body.quaternion.clone());
  };

  offs.push(
    o.grabber.onChange((b) => {
      if (b) return;
      const t = toys.find((x) => x.body.held === false && x.body === last);
      last = null;
      if (t && !placing) pending = t;
    }),
    o.world.onStep(() => {
      if (o.grabber.held) {
        placing = o.grabber.placingDown;
        last = o.grabber.held;
      }
      if (!pending) return;
      const t = pending;
      pending = null;
      project(t);
    }),
  );

  return {
    toys,
    add(name: string, label: string, size: [number, number, number], tint: string, position: Vector3, quaternion = new Quaternion()) {
      const mesh = withOutline(new Mesh(faceted(new BoxGeometry(...size)), toon(tint)));
      o.scene.add(mesh);
      const t: Toy = { name, body: null as unknown as Body, mesh, base: new Vector3(...size), scale: 1 };
      t.body = make(t, position, quaternion);
      toys.push(t);
      offs.push(o.interact.register({ id: name, label, object: mesh, enabled: () => !t.body.held, act: () => grab(t) }));
      return t;
    },
    dispose() {
      offs.forEach((f) => f());
      for (const t of toys) {
        o.world.unbind(t.mesh);
        o.world.remove(t.body);
        t.mesh.removeFromParent();
      }
    },
  };
}
