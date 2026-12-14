export type LockShape = "circle" | "star" | "triangle" | "crescent" | "diamond" | "square";

export const LOCK_SHAPES: readonly LockShape[] = ["circle", "star", "triangle", "crescent", "diamond", "square"];

type Pt = [number, number];

const ring = (n: number, r: number, turn = 0): Pt[] => Array.from({ length: n }, (_, i) => [Math.cos(turn + (i / n) * Math.PI * 2) * r, Math.sin(turn + (i / n) * Math.PI * 2) * r]);

export function outline(shape: LockShape): Pt[] {
  switch (shape) {
    case "circle":
      return ring(16, 1);
    case "star":
      return Array.from({ length: 10 }, (_, i) => {
        const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
        const r = i % 2 ? 0.45 : 1;
        return [Math.cos(a) * r, Math.sin(a) * r] as Pt;
      });
    case "triangle":
      return ring(3, 1.1, Math.PI / 2).map(([x, y]) => [x, y - 0.12] as Pt);
    case "diamond":
      return [
        [0, 1.1],
        [0.75, 0],
        [0, -1.1],
        [-0.75, 0],
      ];
    case "square":
      return ring(4, 1.15, Math.PI / 4);
    case "crescent": {
      const out: Pt[] = [];
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI / 2 + (i / 12) * Math.PI;
        out.push([Math.cos(a), Math.sin(a)]);
      }
      for (let i = 12; i >= 0; i--) {
        const a = Math.PI / 2 + (i / 12) * Math.PI;
        out.push([Math.cos(a) * 0.62 + 0.42, Math.sin(a) * 0.8]);
      }
      return out;
    }
  }
}

export const svgPath = (shape: LockShape, cx: number, cy: number, r: number) =>
  outline(shape)
    .map(([x, y], i) => `${i ? "L" : "M"}${(cx + x * r).toFixed(2)} ${(cy - y * r).toFixed(2)}`)
    .join(" ") + " Z";
