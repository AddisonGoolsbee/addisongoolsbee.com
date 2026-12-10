import { Box3, Group, Vector3, type Object3D, type PerspectiveCamera, type Scene } from "three";
import { disposeTree } from "../style";

export const HAND = { reach: 0.16, size: 0.045, side: 0.44, drop: 0.34, raise: 0.22, show: 0.7 };

export interface Hand {
  hold(item: Object3D | null): void;
  lift(item: Object3D): void;
  update(dt: number): void;
  dispose(): void;
}

type Use = (onTarget: boolean) => boolean;
const uses = new Set<Use>();

export function onHandUse(fn: Use) {
  uses.add(fn);
  return () => void uses.delete(fn);
}

const props = new Set<Object3D>();

export function holdProp(objects: Object3D[], on: boolean) {
  for (const object of objects) {
    if (on) props.add(object);
    else props.delete(object);
  }
}

export function inHand(object: Object3D) {
  for (let node: Object3D | null = object; node; node = node.parent) if (props.has(node)) return true;
  return false;
}

export const handUse = (onTarget: boolean) => props.size === 0 && [...uses].some((fn) => fn(onTarget));

const box = new Box3();
const size = new Vector3();

function holder(item: Object3D, span: number) {
  const g = new Group();
  box.setFromObject(item);
  const big = Math.max(...box.getSize(size).toArray(), 1e-3);
  item.position.sub(box.getCenter(size));
  g.userData.size = span / big;
  g.add(item);
  return g;
}

export function createHand(scene: Scene, camera: PerspectiveCamera, o: { reach?: number; calm?: boolean } = {}): Hand {
  const reach = o.reach ?? HAND.reach;
  const span = (HAND.size * reach) / HAND.reach;
  const rest = new Vector3();
  const up = new Vector3(0, -HAND.drop * reach * 0.4, -reach);
  if (!camera.parent) scene.add(camera);
  const grip = new Group();
  camera.add(grip);
  let carried: Group | null = null;
  let shown: { g: Group; t: number } | null = null;
  let rise = 0;

  const drop = (g: Group | null) => {
    if (!g) return;
    g.removeFromParent();
    disposeTree(g);
  };

  const place = (dt: number) => {
    const view = Math.tan((camera.fov * Math.PI) / 360);
    const narrow = Math.min(1, camera.aspect * 1.2);
    rest.set(Math.min(HAND.side, view * camera.aspect * 0.6) * reach, -Math.min(HAND.drop, view * 0.6) * reach, -reach);
    for (const g of [carried, shown?.g]) g?.scale.setScalar(g.userData.size * narrow);
    rise = o.calm ? 1 : Math.min(1, rise + dt / HAND.raise);
    const e = 1 - (1 - rise) ** 3;
    if (carried) {
      carried.visible = !shown && props.size === 0;
      carried.position.copy(rest).y -= (1 - e) * reach * 0.6;
      if (!o.calm) carried.rotation.y += dt * 0.4;
    }
    if (!shown) return;
    shown.t += dt;
    const out = Math.min(1, shown.t / HAND.raise);
    const back = Math.max(0, (shown.t - HAND.show) / HAND.raise);
    const k = o.calm ? 1 : (1 - (1 - out) ** 3) * (1 - back * back);
    shown.g.position.copy(up).y -= (1 - k) * reach;
    if (!o.calm) shown.g.rotation.y += dt * 1.6;
    if (o.calm ? shown.t > HAND.show : back >= 1) {
      drop(shown.g);
      shown = null;
      rise = 0;
    }
  };

  return {
    hold(item) {
      drop(carried);
      carried = item ? holder(item, span) : null;
      if (carried) grip.add(carried);
      rise = 0;
      place(0);
    },
    lift(item) {
      drop(shown?.g ?? null);
      shown = { g: holder(item, span * 1.1), t: 0 };
      grip.add(shown.g);
      place(0);
    },
    update: place,
    dispose() {
      drop(carried);
      drop(shown?.g ?? null);
      carried = shown = null;
      grip.removeFromParent();
    },
  };
}
