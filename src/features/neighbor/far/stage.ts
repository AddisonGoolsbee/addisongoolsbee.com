import type { Group, Object3D, Scene, Vector3 } from "three";
import type { Source } from "../../../engine/interact";
import type { CharacterController, World } from "../../../engine/physics3d";
import type { PlaceContext } from "../../../engine/realm";
import type { Line } from "../dialogue";

export interface Spot {
  position: Vector3;
  front: Vector3;
  radius: number;
}

export interface Cues {
  drip(at?: Vector3): void;
  chime(note: number, gain?: number): void;
  rattle(at?: Vector3): void;
  shh(at?: Vector3): void;
}

export interface Figure {
  group: Group;
  body: Group;
  head: Group;
  arms: [Group, Group];
  cup: Object3D[];
  earmuffs: Group;
  hold(on: boolean): void;
}

export interface FarHouse {
  ctx: PlaceContext;
  scene: Scene;
  world: World;
  player: CharacterController;
  stage: Spot;
  wall: { position: Vector3; normal: Vector3 };
  ripple(x: number, z: number, amp: number): void;
  cues: Cues;
  neighbor: Figure;
  time(): number;
  hud(): HTMLElement | null;
  listen(on: boolean): void;
  say(lines: Line[], end?: () => void): void;
  talking(): boolean;
}

export interface Act {
  enter?(): void;
  attach?(): void;
  frame?(dt: number): void;
  idle?(dt: number): void;
  leave?(): void;
  talk?(): boolean;
  greet?(): boolean;
  intercept?(source: Source): boolean;
  dispose(): void;
}

export type ActBuild = (house: FarHouse) => Generator<unknown, Act | null>;
