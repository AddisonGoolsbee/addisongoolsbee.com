import { Box3, Vector3 } from "three";
import { zone } from "../../engine/physics3d";
import { frame } from "../../engine/portal";
import { WALL, block, glow, lamp, room, stub, trim, world, type Build } from "./kit";
import { DOOR_H, DOOR_W, SIDEWAYS, SIDEWAYS_ROOM, SIDEWAYS_TOP } from "./layout";

const X = new Vector3(1, 0, 0);
const DOOR: [number, number] = [DOOR_W, DOOR_H];

export function buildSideways(b: Build) {
  const shell = room(b, SIDEWAYS_ROOM);
  const { x0, x1, y0, y1, z0, z1 } = shell.inner;
  const [cx, , cz] = SIDEWAYS.center;
  const [, sy] = SIDEWAYS.size;
  const { steps, rise, tread, reach } = SIDEWAYS;
  const entry = frame(world(b, [x0, y0 + sy / 2, z0 - WALL / 2]), new Vector3(0, 0, -1), X);
  const exit = frame(world(b, [x0 + SIDEWAYS_TOP, y0 + reach / 2, z1 + WALL / 2]), new Vector3(0, 0, 1), X);
  for (const f of [entry, exit]) {
    stub(b, f, DOOR, "gold-deep");
    trim(b, f, DOOR, "gold");
  }
  const start = z1 - steps * tread;
  for (let i = 0; i < steps; i++) {
    const h = rise * (i + 1);
    block(b, [h, reach, tread], [x0 + h / 2, y0 + reach / 2, start + (i + 0.5) * tread], i % 2 ? "plum-deep" : "gold-deep", { jitter: 0.02 });
  }
  block(b, [0.03, DOOR_W, start - z0 - 0.4], [x0 + 0.015, y0 + sy / 2, (z0 + start) / 2], "plum-deep", { solid: false });
  block(b, [1.8, 0.08, 1.1], [cx + 0.8, y0 + 0.8, cz - 1.5], "paper-dim", { outline: true });
  for (const [dx, dz] of [
    [-0.8, -0.45],
    [0.8, -0.45],
    [-0.8, 0.45],
    [0.8, 0.45],
  ])
    block(b, [0.08, 0.76, 0.08], [cx + 0.8 + dx, y0 + 0.38, cz - 1.5 + dz], "night");
  block(b, [3, 0.02, 2.4], [cx + 0.6, y0 + 0.01, cz - 1.5], "plum", { solid: false });
  block(b, [0.5, 0.06, 0.5], [cx + 0.8, y0 + 0.45, cz - 0.5], "gold-deep", { outline: true });
  block(b, [0.5, 0.6, 0.06], [cx + 0.8, y0 + 0.78, cz - 0.27], "gold-deep", { outline: true });
  for (const [dx, dz] of [
    [-0.21, -0.21],
    [0.21, -0.21],
    [-0.21, 0.21],
    [0.21, 0.21],
  ])
    block(b, [0.05, 0.42, 0.05], [cx + 0.8 + dx, y0 + 0.21, cz - 0.5 + dz], "night", { solid: false });
  block(b, [0.5, 0.5, 0.5], [cx + 1.6, y0 + 1.09, cz - 1.7], "turquoise", { outline: true });
  block(b, [0.04, 1.2, 0.04], [cx + 0.8, y1 - 0.6, cz + 1], "ink", { solid: false });
  lamp(b, [0.5, 0.3, 0.5], [cx + 0.8, y1 - 1.35, cz + 1], "paper");
  block(b, [1.6, 1.1, 0.05], [cx + 0.6, y0 + 2.2, z0 + 0.03], "gold-deep", { solid: false });
  block(b, [1.36, 0.86, 0.06], [cx + 0.6, y0 + 2.2, z0 + 0.04], "lagoon", { solid: false }).material = glow("lagoon");
  const margin = new Vector3(1.5, 1.5, 1.5);
  const region = new Box3(world(b, [x0, y0, z0]).sub(margin), world(b, [x1, y1, z1]).add(margin));
  return { entry, exit, field: zone.plane(new Vector3(-9.81, 0, 0), region.expandByScalar(0.25), { priority: 3, name: "fold" }) };
}
