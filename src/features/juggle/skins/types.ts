import type { Object3D } from "three";

export interface Skin {
  id: string;
  name: string;
  ball(index: number, seed: number): Object3D;
}
