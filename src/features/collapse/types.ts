export type Gravity = "down" | "up" | "left" | "right" | "tilt" | "zero";

export interface CollapseOptions {
  onGravity(g: Gravity): void;
}

export interface Collapse {
  fall(): Promise<void>;
  rise(): Promise<void>;
  destroy(): void;
  float?(): boolean;
  tilt?(): void;
}
