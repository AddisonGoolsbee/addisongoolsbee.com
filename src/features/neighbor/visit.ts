import type { Vector3 } from "three";
import { createChat, type ChatHooks } from "./chat";
import type { Line } from "./dialogue";

export const NEAR = { start: 3.6, leave: 6.5 };

export type VisitState = "waiting" | "talking" | "away" | "done";

export function createVisit(lines: readonly Line[], hooks: Omit<ChatHooks, "end"> & { done(): void }) {
  let state: VisitState = "waiting";
  const chat = createChat(lines, {
    ...hooks,
    end() {
      state = "done";
      hooks.done();
    },
  });
  const join = () => {
    if (state === "away") chat.again();
    state = "talking";
  };
  return {
    get state() {
      return state;
    },
    get chat() {
      return chat;
    },
    step(dt: number, distance: number) {
      if (state === "done") return;
      if (state === "talking" && distance > NEAR.leave) state = "away";
      if (state !== "talking") {
        if (distance > NEAR.start) return;
        join();
      }
      chat.step(dt);
    },
    poke(distance: number) {
      if (state === "done") return;
      if (state === "talking") chat.skip();
      else if (distance <= NEAR.leave) join();
    },
  };
}

export type Visit = ReturnType<typeof createVisit>;

type Spot = { x: number; y: number };

export interface Intercom {
  at: Vector3;
  screen(): Spot | null;
  glow(): void;
}

export interface Viewer {
  feet: Vector3;
  screen(p: Vector3): Spot | null;
  here(p: Vector3): Vector3;
  intercom?: Intercom;
}

export type Heard = { at: Spot; voice(head: Vector3): Vector3 };

export function heardAt(v: Viewer | null, above: Vector3): Heard | null {
  if (!v) return null;
  const over = v.screen(above);
  if (over) return { at: over, voice: (h) => v.here(h) };
  const box = v.intercom;
  const at = box?.screen();
  return box && at ? { at, voice: () => (box.glow(), box.at) } : null;
}

let outside: Viewer | null = null;
export const watchFromOutside = (v: Viewer | null) => void (outside = v);
export const outsideViewer = () => outside;
