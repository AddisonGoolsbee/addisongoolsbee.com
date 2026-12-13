import { CylinderGeometry, Mesh, Vector3 } from "three";
import { frame } from "../../engine/portal";
import { faceted, paint, withOutline } from "../../engine/style";
import { block, collider, lamp, painted, room, stub, trim, wallRun, world, type Build, type Hole, type V3 } from "./kit";
import { BOOTH, BOOTH_DOOR, CORRIDOR, CORRIDOR_HOLES, FOYER, FOYER_HOLES, HALL, HALL_HOLES, MIDDLE, PEEP, SKIP, TINY } from "./layout";

const Y = new Vector3(0, 1, 0);

function pillar(b: Build, at: V3, height: number, radius: number, tint: string) {
  const mesh = withOutline(new Mesh(paint(faceted(new CylinderGeometry(radius * 0.92, radius, height, 8)), tint, 0.05), painted()));
  mesh.position.copy(world(b, [at[0], at[1] + height / 2, at[2]]));
  b.group.add(mesh);
  collider(b, [radius * 1.8, height, radius * 1.8], [at[0], at[1] + height / 2, at[2]]);
  block(b, [radius * 2.6, 0.24, radius * 2.6], [at[0], at[1] + 0.12, at[2]], "ink", { outline: true, solid: false });
  block(b, [radius * 2.6, 0.24, radius * 2.6], [at[0], at[1] + height - 0.12, at[2]], "ink", { outline: true, solid: false });
}

export function buildFoyer(b: Build) {
  const shell = room(b, FOYER);
  const at = (h: Hole) => shell.frames.get(h)!;
  for (const h of Object.values(FOYER_HOLES)) stub(b, at(h), h.size, "gold-deep");
  const { x0, x1, z0, z1, y1 } = shell.inner;
  for (const [x, z] of [
    [x0 + 0.25, z0 + 0.25],
    [x1 - 0.25, z0 + 0.25],
    [x0 + 0.25, z1 - 0.25],
    [x1 - 0.25, z1 - 0.25],
  ])
    block(b, [0.5, y1, 0.5], [x, y1 / 2, z], "turquoise", { outline: true });
  lamp(b, [1.6, 0.05, 1.6], [0, y1 - 0.03, 0], "paper");
  return { lab: at(FOYER_HOLES.lab), corridor: at(FOYER_HOLES.corridor), square: at(FOYER_HOLES.square), watched: at(FOYER_HOLES.watched), sideways: at(FOYER_HOLES.sideways), booth: buildBooth(b) };
}

function buildBooth(b: Build) {
  const [cx, cy, cz] = BOOTH.center;
  const { half, height, wall } = BOOTH;
  const x0 = cx - half;
  const x1 = cx + half;
  const z0 = cz - half;
  const z1 = cz + half;
  const door = (at: number): Hole => ({ wall: "w", at, size: BOOTH_DOOR });
  wallRun(b, "z", x0 + wall / 2, z0, z1, cy, height, [door(cz)], "turquoise", wall);
  wallRun(b, "z", x1 - wall / 2, z0, z1, cy, height, [door(cz)], "turquoise", wall);
  wallRun(b, "x", z1 - wall / 2, x0 + wall, x1 - wall, cy, height, [{ wall: "s", at: cx, size: PEEP, sill: 1.4 }], "turquoise", wall);
  wallRun(b, "x", z0 + wall / 2, x0 + wall, x1 - wall, cy, height, [], "turquoise", wall);
  block(b, [half * 2 + 0.16, 0.14, half * 2 + 0.16], [cx, cy + height + 0.07, cz], "ink", { outline: true });
  block(b, [half * 2 + 0.04, 0.06, half * 2 + 0.04], [cx, cy + height - 0.32, cz], "gold", { solid: false });
  lamp(b, [0.22, 0.16, 0.22], [cx, cy + height + 0.22, cz], "gold");
  const front = frame(world(b, [x0 + wall / 2, cy, cz]), new Vector3(1, 0, 0), Y);
  const back = frame(world(b, [x1 - wall / 2, cy, cz]), new Vector3(-1, 0, 0), Y);
  const peep = frame(world(b, [cx, cy + 1.4, z1 - wall / 2]), new Vector3(0, 0, -1), Y);
  for (const f of [front, back]) {
    trim(b, f, BOOTH_DOOR, "gold", wall + 0.05);
    stub(b, f, BOOTH_DOOR);
  }
  trim(b, peep, PEEP, "gold", wall + 0.05);
  return { front, back, peep };
}

export function buildHall(b: Build) {
  const shell = room(b, HALL);
  const at = (h: Hole) => shell.frames.get(h)!;
  for (const h of [HALL_HOLES.front, HALL_HOLES.back, HALL_HOLES.corridor, HALL_HOLES.burrow, HALL_HOLES.mouse]) stub(b, at(h), h.size, "gold-deep");
  const { x0, x1, z0, z1, y1 } = shell.inner;
  const [cx] = HALL.center;
  for (let z = z0 + 3; z < z1 - 2; z += 4) for (const x of [cx - 3.6, cx + 3.6]) pillar(b, [x, 0, z], y1, 0.42, "moonlit");
  block(b, [2.2, 0.03, z1 - z0 - 1.2], [cx, 0.015, (z0 + z1) / 2], "plum-deep", { solid: false, jitter: 0.08 });
  for (let z = z0 + 3; z < z1 - 2; z += 4) lamp(b, [0.3, 0.3, 0.3], [cx, y1 - 0.6, z], "paper");
  for (const x of [x0 + 0.02, x1 - 0.02]) block(b, [0.04, 0.12, z1 - z0], [x, 5.4, (z0 + z1) / 2], "gold", { solid: false });
  return {
    front: at(HALL_HOLES.front),
    back: at(HALL_HOLES.back),
    corridor: at(HALL_HOLES.corridor),
    peep: at(HALL_HOLES.peep),
    burrow: at(HALL_HOLES.burrow),
    mouse: at(HALL_HOLES.mouse).clone().scale(new Vector3(TINY, TINY, TINY)),
  };
}

export function buildCorridor(b: Build) {
  const shell = room(b, CORRIDOR);
  const at = (h: Hole) => shell.frames.get(h)!;
  for (const h of Object.values(CORRIDOR_HOLES)) stub(b, at(h), h.size, "gold-deep");
  const { x0, x1, z0, z1, y1 } = shell.inner;
  const [cx] = CORRIDOR.center;
  for (let z = z0 + 2, i = 0; z < z1 - 0.5; z += 2, i++) {
    lamp(b, [x1 - x0 - 0.2, 0.04, 0.16], [cx, y1 - 0.03, z], i % 5 === 4 ? "gold" : "paper");
    for (const x of [x0 + 0.06, x1 - 0.06]) block(b, [0.12, y1, 0.14], [x, y1 / 2, z], "turquoise", { solid: false });
  }
  block(b, [0.45, 0.5, 0.7], [x1 - 0.225, 0.25, MIDDLE], "night", { outline: true });
  const width = x1 - x0;
  const height = y1;
  const skipFrom = frame(world(b, [cx, 0, SKIP.from]), new Vector3(0, 0, 1), Y);
  const skipTo = frame(world(b, [cx, 0, SKIP.to]), new Vector3(0, 0, -1), Y);
  return { start: at(CORRIDOR_HOLES.start), end: at(CORRIDOR_HOLES.end), skip: { from: skipFrom, to: skipTo, size: [width, height] as [number, number] }, plinth: world(b, [x1 - 0.225, 0.5, MIDDLE]) };
}
