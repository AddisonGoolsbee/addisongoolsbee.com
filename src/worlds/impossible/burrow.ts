import { block, lamp, room, stub, tiles, world, type Build } from "./kit";
import { BURROW, BURROW_HOLES, NICHE, TINY } from "./layout";

export function buildBurrow(b: Build) {
  const shell = room(b, BURROW);
  const start = shell.frames.get(BURROW_HOLES.start)!;
  const end = shell.frames.get(BURROW_HOLES.end)!;
  stub(b, start, BURROW_HOLES.start.size, "gold-deep");
  stub(b, end, BURROW_HOLES.end.size);
  const [cx] = BURROW.center;
  const { x0, x1, z0, z1, y1 } = shell.inner;
  for (let z = z0 + 0.7, i = 0; z < z1 - 0.3; z += 0.7, i++) {
    for (const x of [x0 + 0.05, x1 - 0.05]) block(b, [0.1, y1, 0.12], [x, y1 / 2, z], i % 2 ? "plum" : "gold-deep", { solid: false });
    block(b, [x1 - x0, 0.1, 0.12], [cx, y1 - 0.05, z], i % 2 ? "plum" : "gold-deep", { solid: false });
  }
  lamp(b, [0.3, 0.04, 2.5], [cx, y1 - 0.12, (z0 + z1) / 2], "paper");
  return { start, end };
}

export function buildNiche(b: Build) {
  const { x0, x1, z0, z1, h } = NICHE;
  const t = 0.12;
  tiles(b, x0 - 0.3, x1, z0, z1, 0, 0.1, "gold-deep", "plum-deep");
  block(b, [x1 - x0 + t * 2, t, z1 - z0 + t * 2], [(x0 + x1) / 2, h + t / 2, (z0 + z1) / 2], "ink");
  block(b, [t, h, z1 - z0 + t * 2], [x1 + t / 2, h / 2, (z0 + z1) / 2], "plum-deep");
  for (const z of [z0 - t / 2, z1 + t / 2]) block(b, [x1 - x0, h, t], [(x0 + x1) / 2, h / 2, z], "plum-deep");
  lamp(b, [0.08, 0.06, 0.08], [x1 - 0.2, h - 0.04, (z0 + z1) / 2], "gold");
  lamp(b, [0.5, 0.012, 0.22], [x0 + 0.05, 0.006, (z0 + z1) / 2], "gold");
  block(b, [0.36, 0.12, 0.2], [x1 - 0.3, 0.06, z0 + 0.2], "paper-dim");
  block(b, [0.06, 0.14, 0.06], [x1 - 0.3, 0.19, z0 + 0.2], "gold", { solid: false });
  return { jug: world(b, [(x0 + x1) / 2 + 0.15, 0.02, (z0 + z1) / 2 + 0.15]), scale: TINY };
}
