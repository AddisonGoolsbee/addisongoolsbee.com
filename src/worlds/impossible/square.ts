import { Vector3 } from "three";
import { frame } from "../../engine/portal";
import { block, lamp, room, stub, world, type Build, type Hole, type RoomSpec } from "./kit";
import { RING } from "./layout";

const Y = new Vector3(0, 1, 0);

export function buildSquare(b: Build, spec: RoomSpec, door: Hole, tint: string) {
  const shell = room(b, spec);
  const f = shell.frames.get(door)!;
  stub(b, f, door.size, "gold-deep");
  const [cx, , cz] = spec.center;
  const { x0, x1, z0, z1, y1 } = shell.inner;
  const core = RING.size - RING.lane * 2;
  block(b, [core, y1, core], [cx, y1 / 2, cz], "paper-dim", { jitter: 0.02 });
  block(b, [core + 0.06, 0.9, core + 0.06], [cx, 0.45, cz], "lagoon-deep", { solid: false });
  block(b, [core + 0.12, 0.08, core + 0.12], [cx, 0.94, cz], "gold", { solid: false });
  const mid = RING.lane / 2;
  for (const [x, z] of [
    [x0 + mid, z0 + mid],
    [x1 - mid, z0 + mid],
    [x1 - mid, z1 - mid],
    [x0 + mid, z1 - mid],
  ])
    lamp(b, [0.5, 0.05, 0.5], [x, y1 - 0.03, z], tint);
  for (const [x, z, sx, sz] of [
    [cx, z0 + mid, 2.2, 0.16],
    [x1 - mid, cz, 0.16, 2.2],
    [cx, z1 - mid, 2.2, 0.16],
    [x0 + mid, cz, 0.16, 2.2],
  ])
    lamp(b, [sx, 0.04, sz], [x, y1 - 0.03, z], "paper");
  const gate = frame(world(b, [cx + RING.gate, 0, z1 - mid]), new Vector3(-1, 0, 0), Y);
  return { door: f, gate, back: frame(world(b, [cx + RING.gate, 0, z1 - mid]), new Vector3(1, 0, 0), Y) };
}
