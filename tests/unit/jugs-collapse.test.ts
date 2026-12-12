import { describe, expect, it } from "vitest";
import { PLINTH } from "../../src/worlds/arcade/games/jugs/geometry";
import { World } from "../../src/worlds/arcade/games/jugs/physics";
import { dealJugs } from "../../src/worlds/arcade/games/jugs/queue";
import { seeded } from "../../src/worlds/arcade/games/jugs/rng";
import { POINTS, scorePiece } from "../../src/worlds/arcade/games/jugs/score";
import { analyze, type Contact, type Pose } from "../../src/worlds/arcade/games/jugs/structure";

const holdY = (world: World) => Math.min(-110, world.jugs.reduce((top, j) => Math.min(top, j.body.bounds.min.y), PLINTH.top) - 82);

function build(seed: number, count: number, wait: (world: World) => number, angle = 0) {
  const world = new World();
  const jugs = dealJugs(seeded(seed)).slice(0, count);
  for (const u of jugs) {
    world.add(u.kind, u.gilded, { x: 0, y: holdY(world) }, angle, { x: 0, y: 0 }, 0);
    const steps = wait(world);
    for (let i = 0; i < steps; i++) world.step(0, 1);
  }
  for (let i = 0; i < 400; i++) world.step(0, 1);
  const f = analyze(world.poses(), world.contacts(), PLINTH);
  const score = scorePiece(f, f.standing, f.standing, count);
  world.dispose();
  return { f, score };
}

const pose = (id: number, over: Partial<Pose> = {}): Pose => ({ id, x: 0, y: -50, angle: 0, top: -98, fill: 0.9, gilded: false, ...over });

const collapsed = () => {
  const poses = [
    pose(1, { x: -100, y: -20, top: -52, angle: 0.5 }),
    pose(2, { x: -150, y: 93, top: 66, angle: Math.PI / 2 }),
    pose(3, { x: -116, y: 70, top: 21, angle: Math.PI }),
    pose(4, { x: 150, y: 93, top: 66, angle: -Math.PI / 2 }),
  ];
  const contacts: Contact[] = [
    { a: "plinth", b: 1, y: 0 },
    { a: 2, b: 1, y: 10 },
    { a: 2, b: "floor", y: 120 },
    { a: 3, b: "floor", y: 120 },
    { a: 3, b: "plinth", y: 60 },
    { a: 4, b: "floor", y: 120 },
  ];
  return analyze(poses, contacts, PLINTH);
};

const stack = () => {
  const poses = [pose(1), pose(2, { y: -148, top: -196 }), pose(3, { y: -246, top: -294 })];
  const contacts: Contact[] = [
    { a: "plinth", b: 1, y: 0 },
    { a: 1, b: 2, y: -98 },
    { a: 2, b: 3, y: -196 },
  ];
  return analyze(poses, contacts, PLINTH);
};

describe("only the plinth counts", () => {
  it("charges a tower that fell onto the floor and leans on the plinth for every fallen jug", () => {
    const f = collapsed();
    expect(f).toMatchObject({ standing: 0, heightCm: 0, inverted: 0, corners: 0, overhangs: [] });
    expect(scorePiece(f, 2, 0, 10).total).toBe(-10 * POINTS.perFallen);
  });

  it("pays a careful three jug stack far more than the collapse", () => {
    const f = stack();
    expect(f).toMatchObject({ standing: 3, heightCm: 147 });
    expect(scorePiece(f, 3, 3, 3).total).toBeGreaterThan(scorePiece(collapsed(), 2, 0, 10).total + 1500);
  });

  it("never pays the upside down bonus for a jug on the floor", () => {
    const poses = [pose(1), pose(2, { x: 113, y: 70, top: 21, angle: Math.PI })];
    const contacts: Contact[] = [
      { a: "plinth", b: 1, y: 0 },
      { a: 2, b: "floor", y: 120 },
      { a: 2, b: "plinth", y: 40 },
    ];
    expect(analyze(poses, contacts, PLINTH)).toMatchObject({ standing: 1, inverted: 0 });
  });
});

describe("real physics", () => {
  it("scores ten careless drops on one spot below careful stacks of three", () => {
    const careless: number[] = [];
    const careful: number[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      careless.push(build(seed, 10, () => 45).score.total);
      careful.push(build(seed, 3, () => 400, Math.PI / 2).score.total);
    }
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
    expect(mean(careless)).toBeLessThan(mean(careful) / 3);
    expect(median(careless)).toBeLessThan(Math.min(...careful));
  });
});
