import confetti from "canvas-confetti";
import { palette } from "../../palette";
import type { ParticleMode } from "../../secrets/look";

type Burst = { shapes?: confetti.Shape[]; colors?: string[]; scalar?: number; flat?: boolean };

const never = (x: never): never => {
  throw new Error(`unhandled ${JSON.stringify(x)}`);
};

const SHARDS = ["M0 -9L8 6L-7 4Z", "M-2 -8L9 2L-8 7Z", "M-8 -6L7 -8L6 7L-6 5Z", "M-5 -9L8 -3L4 8L-8 2Z"];
const SHARD_COLORS = [palette.gold, palette.go, palette.paper, palette.turquoise, palette.berry, palette.crystal, palette.portal];
let shards: confetti.Shape[] | undefined;

const images = new Map<string, Promise<confetti.Shape>>();

function imageShape(src: string) {
  let shape = images.get(src);
  if (!shape) {
    shape = (async () => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const bitmap = await createImageBitmap(img, { resizeWidth: 48, resizeHeight: Math.max(1, Math.round((48 * img.naturalHeight) / Math.max(1, img.naturalWidth))) });
      return { type: "bitmap", bitmap, matrix: new DOMMatrix([1 / 24, 0, 0, 1 / 24, -1, -1]) } as confetti.Shape;
    })();
    images.set(src, shape);
  }
  return shape;
}

export async function burstFor(mode: ParticleMode): Promise<Burst> {
  switch (mode.kind) {
    case "circle":
      shards ??= SHARDS.map((path) => confetti.shapeFromPath({ path }));
      return { shapes: shards, colors: SHARD_COLORS };
    case "emoji":
      return { shapes: [confetti.shapeFromText({ text: mode.emoji, scalar: 2 })], scalar: 2, flat: true };
    case "image":
      return { shapes: [await imageShape(mode.src)], scalar: 2, flat: true };
    case "moons":
      return { shapes: ["circle"], colors: [palette.moon, palette.moonlit, palette["paper-dim"]] };
    case "highlight":
      return { shapes: ["star"], colors: [palette.gold, palette["gold-deep"], palette.cream] };
    case "commits":
      return { shapes: ["square"], colors: ["#9be9a8", "#40c463", "#30a14e", "#216e39"] };
    default:
      return never(mode);
  }
}

export function startConfetti(canvas: HTMLCanvasElement, mode: () => ParticleMode) {
  const mobile = window.innerWidth < 768;
  const shoot = confetti.create(canvas, { resize: true, disableForReducedMotion: true });
  let alive = true;
  const fire = async () => {
    const b = await burstFor(mode());
    if (!alive) return;
    void shoot({
      particleCount: mobile ? 50 : 100,
      scalar: (b.scalar ?? 1) * (Math.random() * 0.5 + (mobile ? 0.8 : 1.5)),
      spread: Math.random() * (mobile ? 40 : 120) + 30,
      startVelocity: mobile ? 20 : 40,
      angle: Math.random() * 360,
      origin: { x: Math.random(), y: Math.random() },
      shapes: b.shapes,
      colors: b.colors,
      flat: b.flat,
    });
  };
  const interval = setInterval(fire, 400);
  const stop = () => {
    alive = false;
    clearInterval(interval);
  };
  return {
    stop,
    dispose() {
      stop();
      shoot.reset();
    },
  };
}
