import { BoxGeometry, Mesh, Vector3 } from "three";
import { frame } from "../../engine/portal";
import { faceted, paint } from "../../engine/style";
import { WALL, block, footprint, lamp, painted, slope, stub, tiles, trim, wallRun, world, type Build, type Hole } from "./kit";
import { DOOR_H, DOOR_W, STAIRS } from "./layout";

const Y = new Vector3(0, 1, 0);

export function buildStairs(b: Build) {
  const { x, width, top, steps, run, head, landing, foot } = STAIRS;
  const length = run * steps;
  const zTop = -length;
  const zBack = zTop - landing;
  const rise = top / steps;
  const x0 = x - width / 2;
  const x1 = x + width / 2;
  const roof = top + head;
  for (const side of [-1, 1]) block(b, [WALL, roof + 0.4, foot - zBack + WALL * 2], [x + side * (width / 2 + WALL / 2), (roof + 0.4) / 2, (foot + zBack) / 2], "dusk", { jitter: 0.02 });
  const door: Hole = { wall: "n", at: x, size: [DOOR_W, DOOR_H], trim: "gold" };
  const out: Hole = { wall: "s", at: x, size: [DOOR_W, DOOR_H], trim: "gold" };
  wallRun(b, "x", zBack - WALL / 2, x0, x1, top, head, [door], "dusk");
  wallRun(b, "x", foot + WALL / 2, x0, x1, 0, head, [out], "dusk");
  block(b, [width, top, landing], [x, top / 2, zBack + landing / 2], "plum-deep", { solid: false, jitter: 0.02 });
  tiles(b, x0, x1, zBack, zTop, top, 0.6, "plum", "plum-deep");
  tiles(b, x0, x1, 0, foot, 0, 0.6, "plum", "plum-deep");
  for (let k = 0; k < steps - 1; k++) {
    const h = top - (k + 1) * rise;
    block(b, [width, h, run], [x, h / 2, zTop + (k + 0.5) * run], k % 2 ? "moonlit" : "paper-dim", { solid: false, jitter: 0.015 });
    block(b, [width, 0.03, 0.05], [x, h + 0.012, zTop + (k + 1) * run - 0.025], "gold", { solid: false });
    if (k > 1 && k < steps - 2) footprint(b, [x + (k % 2 ? 0.2 : -0.2), h + 0.008, zTop + (k + 0.5) * run], 0);
  }
  for (let i = 0; i < 4; i++) footprint(b, [x + (i % 2 ? -0.2 : 0.2), 0.008, 0.45 + i * 0.6], 0);
  const angle = Math.atan2(top, length);
  const slant = Math.hypot(top, length);
  const n = new Vector3(0, Math.cos(angle), Math.sin(angle));
  const mid = new Vector3(x, top / 2, zTop / 2);
  const under = mid.clone().addScaledVector(n, -0.26);
  slope(b, [width, 0.4, slant + 0.4], [under.x, under.y, under.z], angle);
  const over = mid.clone().addScaledVector(n, 0.2).add(new Vector3(0, head, 0));
  const lid = new Mesh(paint(faceted(new BoxGeometry(width + 0.2, 0.4, slant + 0.6)), "ink", 0.02), painted());
  lid.position.copy(world(b, [over.x, over.y, over.z]));
  lid.rotation.x = angle;
  b.group.add(lid);
  block(b, [width + 0.2, 0.4, landing + 0.2], [x, roof + 0.2, zBack + landing / 2], "ink", { solid: false });
  block(b, [width + 0.2, 0.4, foot + 0.2], [x, head + 0.2, foot / 2], "ink", { solid: false });
  for (let k = 2; k < steps; k += 5) {
    const z = zTop + (k + 0.5) * run;
    lamp(b, [0.9, 0.04, 0.14], [x, top - (k + 0.5) * rise + head - 0.03, z], "paper").rotation.x = angle;
  }
  lamp(b, [0.5, 0.04, 0.5], [x, head - 0.03, foot / 2], "gold");
  lamp(b, [0.5, 0.04, 0.5], [x, roof - 0.03, zBack + landing / 2], "paper");
  const entry = frame(world(b, [x, top, zBack - WALL / 2]), new Vector3(0, 0, -1), Y);
  const exit = frame(world(b, [x, 0, foot + WALL / 2]), new Vector3(0, 0, 1), Y);
  for (const [f, h] of [
    [entry, door],
    [exit, out],
  ] as const) {
    stub(b, f, h.size, "gold-deep");
    trim(b, f, h.size, "gold");
  }
  return {
    entry,
    exit,
    loop: frame(world(b, [x, 0, 0]), new Vector3(0, 0, 1), Y),
    head: frame(world(b, [x, top, zTop]), new Vector3(0, 0, -1), Y),
    size: [width, head] as [number, number],
  };
}
