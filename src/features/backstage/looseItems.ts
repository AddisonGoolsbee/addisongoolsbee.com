export type LooseId = "jug" | "ball-red" | "ball-gold" | "ball-teal" | "soap" | "basket" | "tally" | "ghost" | "sandbag-a" | "sandbag-b";

export type Shape = { x: number; y: number; w: number; h: number; round?: number; circle?: boolean; density?: number };

export type Feel = { mass: number; friction: number; bounce: number };

export type LooseDef = { id: LooseId; name: string; w: number; h: number; shapes: Shape[]; feel: Feel };

const ball = (id: LooseId, name: string): LooseDef => ({
  id,
  name,
  w: 2.9,
  h: 2.9,
  shapes: [{ x: 0, y: 0, w: 2.9, h: 2.9, circle: true }],
  feel: { mass: 0.25, friction: 0.25, bounce: 0.6 },
});

const sandbag = (id: LooseId): LooseDef => ({
  id,
  name: "Sandbag",
  w: 7,
  h: 3.6,
  shapes: [{ x: 0, y: 0.4, w: 7, h: 3.2, round: 1.4 }],
  feel: { mass: 11, friction: 1, bounce: 0.02 },
});

export const LOOSE: LooseDef[] = [
  {
    id: "jug",
    name: "Water jug",
    w: 8.5,
    h: 12.6,
    shapes: [
      { x: 0, y: 3.7, w: 8.5, h: 8.9, round: 1.8, density: 1 },
      { x: 2.95, y: 1.3, w: 2.6, h: 2.6, density: 0.1 },
      { x: 2.6, y: 0, w: 3.3, h: 1.4, round: 0.3, density: 0.1 },
    ],
    feel: { mass: 19, friction: 0.7, bounce: 0.08 },
  },
  ball("ball-red", "Red ball"),
  ball("ball-gold", "Gold ball"),
  ball("ball-teal", "Teal ball"),
  { id: "soap", name: "Soap", w: 4.4, h: 2.1, shapes: [{ x: 0, y: 0, w: 4.4, h: 2.1, round: 0.8 }], feel: { mass: 0.15, friction: 0.12, bounce: 0.2 } },
  {
    id: "basket",
    name: "Basket",
    w: 6.4,
    h: 5,
    shapes: [{ x: 0, y: 2.4, w: 6.4, h: 2.6, round: 0.5 }],
    feel: { mass: 0.6, friction: 0.6, bounce: 0.1 },
  },
  { id: "tally", name: "Tally counter", w: 0, h: 0, shapes: [], feel: { mass: 1.4, friction: 0.6, bounce: 0.1 } },
  {
    id: "ghost",
    name: "Ghost light",
    w: 7.6,
    h: 34,
    shapes: [
      { x: 0, y: 32.6, w: 7.6, h: 1.4, round: 0.4, density: 9 },
      { x: 3.35, y: 3.6, w: 0.9, h: 29.2, density: 1 },
      { x: 2.2, y: 0.4, w: 3.2, h: 3.2, circle: true, density: 1 },
    ],
    feel: { mass: 6, friction: 0.8, bounce: 0.05 },
  },
  sandbag("sandbag-a"),
  sandbag("sandbag-b"),
];

export type Spot = { x: number; y: number };

export function bounds(shapes: Shape[]) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const s of shapes) {
    x0 = Math.min(x0, s.x);
    y0 = Math.min(y0, s.y);
    x1 = Math.max(x1, s.x + s.w);
    y1 = Math.max(y1, s.y + s.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
