import type { Object3D } from "three";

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

export const handBusy = () => props.size > 0;
