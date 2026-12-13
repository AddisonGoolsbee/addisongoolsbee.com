import confetti from "canvas-confetti";
import { palette } from "../../palette";
import type { ParticleMode } from "../../secrets/look";

type Matrix = [number, number, number, number, number, number];
type Shape = { kind: "path"; path: Path2D } | { kind: "bitmap"; image: CanvasImageSource; m: Matrix } | { kind: "circle" | "star" | "square" };
export type Burst = { shapes: Shape[]; colors: string[]; scalar?: number; flat?: boolean };

const never = (x: never): never => {
  throw new Error(`unhandled ${JSON.stringify(x)}`);
};

const SHARDS = ["M0 -9L8 6L-7 4Z", "M-2 -8L9 2L-8 7Z", "M-8 -6L7 -8L6 7L-6 5Z", "M-5 -9L8 -3L4 8L-8 2Z"];
const SHARD_COLORS = [palette.gold, palette.go, palette.paper, palette.turquoise, palette.berry, palette.crystal, palette.portal];
const BLACK = ["#000000"];
let shards: Shape[] | undefined;

const unitPath = (shape: confetti.Shape): Shape => {
  const { path, matrix } = shape as unknown as { path: string; matrix: Matrix };
  const p = new Path2D();
  p.addPath(new Path2D(path), new DOMMatrix(matrix));
  return { kind: "path", path: p };
};

const fromLib = (shape: confetti.Shape): Shape => {
  const s = shape as unknown as { bitmap: ImageBitmap; matrix: Matrix };
  return { kind: "bitmap", image: s.bitmap, m: s.matrix };
};

const images = new Map<string, Promise<Shape>>();
const texts = new Map<string, Shape>();

function imageShape(src: string) {
  let shape = images.get(src);
  if (!shape) {
    shape = (async () => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const bitmap = await createImageBitmap(img, { resizeWidth: 48, resizeHeight: Math.max(1, Math.round((48 * img.naturalHeight) / Math.max(1, img.naturalWidth))) });
      return { kind: "bitmap", image: bitmap, m: [1 / 24, 0, 0, 1 / 24, -1, -1] } as Shape;
    })();
    images.set(src, shape);
  }
  return shape;
}

function textShape(text: string) {
  let shape = texts.get(text);
  if (!shape) texts.set(text, (shape = fromLib(confetti.shapeFromText({ text, scalar: 2 }))));
  return shape;
}

export async function burstFor(mode: ParticleMode): Promise<Burst> {
  switch (mode.kind) {
    case "circle":
      shards ??= SHARDS.map((path) => unitPath(confetti.shapeFromPath({ path })));
      return { shapes: shards, colors: SHARD_COLORS };
    case "emoji":
      return { shapes: [textShape(mode.emoji)], colors: BLACK, scalar: 2, flat: true };
    case "image":
      return { shapes: [await imageShape(mode.src)], colors: BLACK, scalar: 2, flat: true };
    case "moons":
      return { shapes: [{ kind: "circle" }], colors: [palette.moon, palette.moonlit, palette["paper-dim"]] };
    case "highlight":
      return { shapes: [{ kind: "star" }], colors: [palette.gold, palette["gold-deep"], palette.cream] };
    case "commits":
      return { shapes: [{ kind: "square" }], colors: ["#9be9a8", "#40c463", "#30a14e", "#216e39"] };
    default:
      return never(mode);
  }
}

export interface Fetti {
  x: number;
  y: number;
  wobble: number;
  wobbleSpeed: number;
  velocity: number;
  angle: number;
  tilt: number;
  color: string;
  shape: Shape;
  tick: number;
  scalar: number;
  flat: boolean;
  wx: number;
  wy: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
}

const TICKS = 200;
const DECAY = 0.9;
const GRAVITY = 3;
const FRAME = 1000 / 60;
export const BURST_MS = 400;

export function spawn(into: Fetti[], b: Burst, width: number, height: number, mobile: boolean) {
  const scalar = (b.scalar ?? 1) * (Math.random() * 0.5 + (mobile ? 0.8 : 1.5));
  const spread = ((Math.random() * (mobile ? 40 : 120) + 30) * Math.PI) / 180;
  const angle = (-Math.random() * 360 * Math.PI) / 180;
  const start = mobile ? 20 : 40;
  const x = width * Math.random();
  const y = height * Math.random();
  for (let n = mobile ? 50 : 100; n--; )
    into.push({
      x,
      y,
      wobble: Math.random() * 10,
      wobbleSpeed: Math.min(0.11, Math.random() * 0.1 + 0.05),
      velocity: start * 0.5 + Math.random() * start,
      angle: angle + (0.5 * spread - Math.random() * spread),
      tilt: (Math.random() * 0.5 + 0.25) * Math.PI,
      color: b.colors[n % b.colors.length],
      shape: b.shapes[Math.floor(Math.random() * b.shapes.length)],
      tick: 0,
      scalar,
      flat: !!b.flat,
      wx: 0,
      wy: 0,
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
      alpha: 1,
    });
}

export function move(f: Fetti, ms: number) {
  const k = Math.min(60, ms / FRAME);
  const run = (f.velocity * (1 - DECAY ** k)) / (1 - DECAY);
  f.x += Math.cos(f.angle) * run;
  f.y += Math.sin(f.angle) * run + GRAVITY * k;
  f.velocity *= DECAY ** k;
  let tiltSin = 0;
  let tiltCos = 0;
  let random = 1;
  f.wx = f.x + 10 * f.scalar;
  f.wy = f.y + 10 * f.scalar;
  if (!f.flat) {
    f.wobble += f.wobbleSpeed * k;
    f.wx = f.x + 10 * f.scalar * Math.cos(f.wobble);
    f.wy = f.y + 10 * f.scalar * Math.sin(f.wobble);
    f.tilt += 0.1 * k;
    tiltSin = Math.sin(f.tilt);
    tiltCos = Math.cos(f.tilt);
    random = Math.random() + 2;
  }
  f.x1 = f.x + random * tiltCos;
  f.y1 = f.y + random * tiltSin;
  f.x2 = f.wx + random * tiltCos;
  f.y2 = f.wy + random * tiltSin;
  f.alpha = Math.max(0, 1 - f.tick / TICKS);
  f.tick += k;
  return f.tick < TICKS;
}

function draw(ctx: CanvasRenderingContext2D, f: Fetti) {
  const sx = Math.abs(f.x2 - f.x1) * 0.1;
  const sy = Math.abs(f.y2 - f.y1) * 0.1;
  const rot = (Math.PI / 10) * f.wobble;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  ctx.globalAlpha = f.alpha;
  ctx.fillStyle = f.color;
  const s = f.shape;
  if (s.kind === "path") {
    ctx.setTransform(cos * sx, sin * sx, -sin * sy, cos * sy, f.x, f.y);
    ctx.fill(s.path);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  } else if (s.kind === "bitmap") {
    const [a, b, c, d, e, g] = s.m;
    const A = cos * sx;
    const B = sin * sx;
    const C = -sin * sy;
    const D = cos * sy;
    ctx.setTransform(A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * g + f.x, B * e + D * g + f.y);
    ctx.drawImage(s.image, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  } else {
    ctx.beginPath();
    if (s.kind === "circle") ctx.ellipse(f.x, f.y, Math.abs(f.x2 - f.x1) * 0.6, Math.abs(f.y2 - f.y1) * 0.6, rot, 0, 2 * Math.PI);
    else if (s.kind === "star") {
      let r = (Math.PI / 2) * 3;
      const step = Math.PI / 5;
      for (let i = 0; i < 5; i++) {
        ctx.lineTo(f.x + Math.cos(r) * 8 * f.scalar, f.y + Math.sin(r) * 8 * f.scalar);
        r += step;
        ctx.lineTo(f.x + Math.cos(r) * 4 * f.scalar, f.y + Math.sin(r) * 4 * f.scalar);
        r += step;
      }
    } else {
      ctx.moveTo(Math.floor(f.x), Math.floor(f.y));
      ctx.lineTo(Math.floor(f.wx), Math.floor(f.y1));
      ctx.lineTo(Math.floor(f.x2), Math.floor(f.y2));
      ctx.lineTo(Math.floor(f.x1), Math.floor(f.wy));
    }
    ctx.closePath();
    ctx.fill();
  }
}

export interface Sprinkles {
  stop(): void;
  dispose(): void;
  count(): number;
}

export function startConfetti(canvas: HTMLCanvasElement, mode: () => ParticleMode): Sprinkles {
  const mobile = window.innerWidth < 768;
  const reduced = window.matchMedia("(prefers-reduced-motion)").matches;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  let fettis: Fetti[] = [];
  let alive = true;
  let raf = 0;
  let last = 0;

  const size = () => {
    canvas.width = Math.max(1, canvas.clientWidth);
    canvas.height = Math.max(1, canvas.clientHeight);
  };
  size();
  window.addEventListener("resize", size);

  const frame = (now: number) => {
    raf = 0;
    const ms = last ? now - last : FRAME;
    last = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    fettis = fettis.filter((f) => move(f, ms) && (draw(ctx, f), true));
    ctx.globalAlpha = 1;
    if (fettis.length) raf = requestAnimationFrame(frame);
    else last = 0;
  };

  const fire = async () => {
    const b = await burstFor(mode());
    if (!alive || document.hidden) return;
    spawn(fettis, b, canvas.width, canvas.height, mobile);
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const interval = reduced ? 0 : window.setInterval(fire, BURST_MS);
  const stop = () => {
    alive = false;
    clearInterval(interval);
  };
  return {
    stop,
    count: () => fettis.length,
    dispose() {
      stop();
      cancelAnimationFrame(raf);
      raf = 0;
      fettis = [];
      window.removeEventListener("resize", size);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
}
