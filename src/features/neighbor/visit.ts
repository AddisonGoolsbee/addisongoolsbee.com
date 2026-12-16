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

export interface Viewer {
  feet: Vector3;
  screen(p: Vector3): { x: number; y: number } | null;
  here(p: Vector3): Vector3;
}

let outside: Viewer | null = null;
export const watchFromOutside = (v: Viewer | null) => void (outside = v);
export const outsideViewer = () => outside;
