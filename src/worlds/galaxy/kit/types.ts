import type { Group, Object3D, Quaternion, Vector3 } from "three";
import type { Body, BodyOptions, CharacterController, Moves, Shape, ThrowTarget, TriMesh, World, Zone } from "../../../engine/physics3d";
import type { Interact, Target } from "../../../engine/interact";
import type { Jug } from "../../../engine/props/jug";
import type { Look } from "../../../engine/look";
import type { Kit } from "./art";

export type RegionId = "hub" | "sprig" | "hoop" | "inkwell" | "locket" | "open" | "hidden";

export interface Watch {
  at: Vector3;
  ahead: Vector3;
}

export interface Spot {
  at: Vector3;
  up: Vector3;
}

export interface Bloom {
  id: string;
  planet: string;
  pad: Spot;
  to: string;
  time: number;
  need: number;
  tint: string;
  leave?: string;
  hidden?: () => boolean;
  shut?: () => boolean;
}

export interface Beacon {
  id: string;
  planet: string;
  name: string;
  spot: Spot;
  mastery?: boolean;
  locked?: () => boolean;
}

export interface Hazard {
  id: string;
  planet: string;
  kind: string;
  at: Vector3;
  radius: number;
  hit(p: Vector3): boolean;
  active?: () => boolean;
  looks?: () => string;
}

export interface Piece {
  id: string;
  planet: string;
  name: string;
  spot: Spot;
}

export interface PieceHandle {
  done(): void;
  readonly finished: boolean;
}

export interface Checkpoint {
  id: string;
  planet: string;
  spot: Spot;
}

export interface Glint {
  id: string;
  planet: string;
  spot: Spot;
}

export interface Planet {
  id: string;
  name: string;
  region: RegionId;
  center: Vector3;
  size: number;
  dark?: boolean;
  build(b: Builder): void | Generator<unknown, void>;
}

export interface Frame {
  h: number;
  t: number;
}

export interface Hop {
  to: Spot;
  time: number;
}

export interface Builder {
  readonly world: World;
  readonly scene: Group;
  readonly kit: Kit;
  readonly reduced: boolean;
  readonly planet: Planet;
  readonly character: CharacterController;
  readonly moves: Moves;
  readonly interact: Interact;
  readonly look: Look;
  zone<Z extends Zone>(z: Z): Z;
  body(o: BodyOptions): Body;
  still(shape: Shape, position: Vector3, quaternion?: Quaternion, o?: Partial<BodyOptions>): Body;
  mesh(m: TriMesh): TriMesh;
  add(...o: Object3D[]): void;
  spot(id: string, spot: Spot): Spot;
  arrival(spot: Spot, face?: Vector3): void;
  bloom(b: Omit<Bloom, "planet" | "time" | "need" | "tint"> & Partial<Pick<Bloom, "time" | "need" | "tint">>): void;
  beacon(id: string, name: string, spot: Spot, o?: { mastery?: boolean; locked?: () => boolean }): void;
  glint(spot: Spot): void;
  checkpoint(spot: Spot, face?: Vector3): void;
  piece(id: string, name: string, spot: Spot): PieceHandle;
  sees(p: Vector3): boolean;
  hazard(h: Omit<Hazard, "planet" | "id"> & { id?: string }): void;
  jug(spot: Spot, fill: number, capped?: boolean): Jug;
  target(t: Target): void;
  throwTarget(t: ThrowTarget): void;
  find(item: string, label: string, object: Object3D, spot: Spot): void;
  loose(body: Body, object: Object3D, label: string): void;
  bouncy(body: Body, boost: number | Hop): void;
  place(id: string): void;
  step(fn: (f: Frame) => void): void;
  frame(fn: (dt: number, t: number, eye: Vector3) => void): void;
  sky(fn: (on: boolean) => void): void;
  reset(fn: () => void): void;
  status(fn: () => Record<string, string | number | boolean>): void;
  ghost(fn: () => boolean): void;
  watch(fn: () => Watch | null): void;
  pound(fn: (point: Vector3, ground: Body | null) => void): void;
  note(event: string): void;
  lit(id: string): boolean;
  taken(): number;
  count(): number;
  dispose(fn: () => void): void;
  on(event: "lit", fn: (id: string) => void): void;
}
