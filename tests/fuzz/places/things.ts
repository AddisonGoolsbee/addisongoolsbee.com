import type { Probe } from "../kit/driver";
import type { walker } from "../kit/nav";

export type Walker = ReturnType<typeof walker>;

export interface Thing {
  id: string | RegExp;
  how: "use" | "grip" | "walk";
  changes: string;
  done(p: Probe, w: Walker, id: string): boolean;
  start?(p: Probe, w: Walker, id: string): void;
  then?(p: Probe, w: Walker): void;
  gated?: string;
  after?: string;
}

export const matches = (t: Thing, id: string) => (typeof t.id === "string" ? t.id === id : t.id.test(id));
