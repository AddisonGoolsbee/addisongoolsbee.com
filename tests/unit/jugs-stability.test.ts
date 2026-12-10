import { describe, expect, it } from "vitest";
import { PLINTH } from "../../src/worlds/arcade/games/jugs/geometry";
import { World } from "../../src/worlds/arcade/games/jugs/physics";
import { gustProfile, windForce } from "../../src/worlds/arcade/games/jugs/queue";
import { isSettled, type Sample } from "../../src/worlds/arcade/games/jugs/score";
import { analyze, orientation, overhangOf, standingSet, type Contact, type Pose } from "../../src/worlds/arcade/games/jugs/structure";

const pose = (id: number, over: Partial<Pose> = {}): Pose => ({ id, x: 0, y: -50, angle: 0, top: -98, fill: 0.9, gilded: false, ...over });

describe("standing set", () => {
  it("follows contacts up from the plinth", () => {
    const contacts: Contact[] = [
      { a: "plinth", b: 1, y: 0 },
      { a: 1, b: 2, y: -98 },
      { a: 2, b: 3, y: -150 },
    ];
    const poses = [pose(1), pose(2, { y: -148 }), pose(3, { y: -200 }), pose(4)];
    expect([...standingSet(poses, contacts, PLINTH)].sort()).toEqual([1, 2, 3]);
  });

  it("drops anything touching the floor and what only it holds up", () => {
    const contacts: Contact[] = [
      { a: "plinth", b: 1, y: 0 },
      { a: 1, b: 2, y: -40 },
      { a: 2, b: "floor", y: 120 },
      { a: 2, b: 3, y: 0 },
    ];
    expect([...standingSet([pose(1), pose(2, { y: 60 }), pose(3, { y: 0 })], contacts, PLINTH)]).toEqual([1]);
  });

  it("treats a jug resting on fallen jugs as rubble", () => {
    const contacts: Contact[] = [
      { a: 1, b: "floor", y: 120 },
      { a: 2, b: 1, y: 80 },
      { a: 2, b: "plinth", y: 0 },
      { a: 3, b: "plinth", y: 0 },
      { a: 3, b: 2, y: -40 },
    ];
    const poses = [pose(1, { x: 140, y: 90 }), pose(2, { x: 110, y: 40 }), pose(3, { y: -50 })];
    expect([...standingSet(poses, contacts, PLINTH)]).toEqual([3]);
  });
});

describe("orientation", () => {
  it("names the four poses", () => {
    expect(orientation(0.1)).toBe("upright");
    expect(orientation(Math.PI)).toBe("inverted");
    expect(orientation(-Math.PI / 2)).toBe("lying");
    expect(orientation(Math.PI / 4)).toBe("corner");
    expect(orientation(Math.PI * 4 + 0.2)).toBe("upright");
  });
});

describe("analyze", () => {
  it("measures height from the plinth top to the highest standing jug", () => {
    const poses = [pose(1, { top: -98 }), pose(2, { top: -300 })];
    const f = analyze(poses, [{ a: "plinth", b: 1, y: 0 }], PLINTH);
    expect(f.standing).toBe(1);
    expect(f.heightCm).toBe(49);
  });

  it("finds cantilevers, bridges, corners and full over empty", () => {
    const poses = [
      pose(1, { x: -40, fill: 0 }),
      pose(2, { x: 40, fill: 0 }),
      pose(3, { x: 0, y: -130, top: -160, angle: Math.PI / 2, gilded: true }),
      pose(4, { x: PLINTH.right + 30, y: -180, top: -220, angle: 0.7, fill: 0 }),
    ];
    const contacts: Contact[] = [
      { a: "plinth", b: 1, y: 0 },
      { a: "plinth", b: 2, y: 0 },
      { a: 1, b: 3, y: -100 },
      { a: 2, b: 3, y: -100 },
      { a: 3, b: 4, y: -150 },
    ];
    const f = analyze(poses, contacts, PLINTH);
    expect(f.standing).toBe(4);
    expect(f.bridges).toBe(1);
    expect(f.heavyOverLight).toBe(1);
    expect(f.corners).toBe(1);
    expect(f.overhangs.map((o) => o.cm)).toEqual([15]);
    expect(f.gildedTop).toBe(false);
    expect(f.heightCm).toBe(110);
  });
});

describe("overhang", () => {
  it("measures the centre of mass from the nearer plinth edge", () => {
    expect(overhangOf(PLINTH.right + 30, -40, PLINTH)).toEqual({ x: PLINTH.right + 30, y: -40, edge: PLINTH.right, cm: 15 });
    expect(overhangOf(PLINTH.left - 20, -40, PLINTH)?.edge).toBe(PLINTH.left);
  });

  it("ignores jugs over the plinth and small slips past the edge", () => {
    expect(overhangOf(0, -40, PLINTH)).toBeUndefined();
    expect(overhangOf(PLINTH.right + 12, -40, PLINTH)).toBeUndefined();
    expect(overhangOf(PLINTH.right + 14, -40, PLINTH)?.cm).toBe(7);
  });
});

describe("settle check", () => {
  const frame = (dx: number, da = 0): Sample[] => [
    { id: 1, x: 10 + dx, y: -50, angle: da },
    { id: 2, x: 0, y: -150, angle: 0 },
  ];

  it("passes a still piece", () => {
    expect(isSettled(Array.from({ length: 30 }, () => frame(0)))).toBe(true);
  });

  it("fails a piece that is still creeping or rocking", () => {
    expect(isSettled(Array.from({ length: 30 }, (_, i) => frame(i * 0.1)))).toBe(false);
    expect(isSettled(Array.from({ length: 30 }, (_, i) => frame(0, Math.sin(i) * 0.05)))).toBe(false);
  });

  it("fails while jugs come and go, and with too few samples", () => {
    expect(isSettled([frame(0), frame(0).slice(0, 1)])).toBe(false);
    expect(isSettled([frame(0)])).toBe(false);
  });
});

describe("real physics", () => {
  const settle = (world: World, steps: number, wind = 0) => {
    for (let i = 0; i < steps; i++) world.step(wind, 1);
  };
  const standing = (world: World) => analyze(world.poses(), world.contacts(), PLINTH);

  it("keeps a full jug standing on the plinth through sleep", () => {
    const world = new World();
    world.add("full", false, { x: 0, y: -80 }, 0, { x: 0, y: 0 }, 0);
    settle(world, 300);
    expect(world.jugs[0].body.isSleeping).toBe(true);
    const f = standing(world);
    expect(f.standing).toBe(1);
    expect(f.heightCm).toBe(49);
    world.dispose();
  });

  it("lets a strong gust take a lone empty jug but not a full one", () => {
    for (const [kind, survives] of [
      ["full", true],
      ["empty", false],
    ] as const) {
      const world = new World();
      world.add(kind, false, { x: 0, y: -60 }, 0, { x: 0, y: 0 }, 0);
      settle(world, 200);
      world.wake();
      for (let i = 0; i < 180; i++) world.step(windForce(4) * gustProfile(i / 180), 1);
      settle(world, 120);
      expect(standing(world).standing).toBe(survives ? 1 : 0);
      world.dispose();
    }
  });

  it("tips a half full jug toward its water", () => {
    const world = new World();
    const jug = world.add("half", false, { x: 0, y: -60 }, 0, { x: 0, y: 0 }, 0);
    jug.slosh.tilt = 0.6;
    world.step(0, 1);
    expect(jug.water.centroid.x).toBeGreaterThan(0);
    world.dispose();
  });
});
