import type { Group, Quaternion, Vector3 } from "three";
import type { Rig } from "../../engine/rig";
import type { createSynth } from "../../engine/rig/synth";
import type { Jug } from "../../engine/props/jug";
import type { Kit, Space } from "./kit";

export type Host = Pick<Rig, "scene" | "world" | "character" | "grabber" | "interact" | "camera" | "audio" | "aimDir">;

export interface Ctx {
  host: Host;
  space: Space;
  kit: Kit;
  group: Group;
  synth: ReturnType<typeof createSynth>;
  reduced: boolean;
  own(...fn: (() => void)[]): void;
  jugs: Jug[];
  jug(name: string, at: Vector3, fill: number, o?: { capped?: boolean; q?: Quaternion; tint?: string }): Jug;
}

export interface Sense {
  eye: Vector3;
  gaze: Vector3;
  feet: Vector3;
  dt: number;
}

export interface Room {
  frame?(s: Sense): void;
  status?(): Record<string, string | number>;
  probe?: Record<string, (...a: never[]) => unknown>;
}
