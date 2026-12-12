export const LAYERS = {
  wall: 1,
  card: 2,
  piece: 4,
  planet: 8,
  cord: 16,
  particle: 32,
  button: 64,
  moon: 128,
  prop: 256,
} as const;

export type Layer = keyof typeof LAYERS;

export const STAGE = { step: 1 / 60, maxSteps: 3, gravity: 1350 };
