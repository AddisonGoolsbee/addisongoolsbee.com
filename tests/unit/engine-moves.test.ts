import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { CharacterController, Moves, World, box, sphere, type MoveInput, type MoveKind, zone } from "../../src/engine/physics3d";

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

function setup(walls = false) {
  const w = new World({ gravity: [zone.plane(v(0, -13, 0))] });
  w.add({ shape: box(80, 1, 80), kind: "static", position: v(0, -0.5, 0) });
  if (walls) w.add({ shape: box(20, 20, 1), kind: "static", position: v(0, 10, -4) });
  const c = new CharacterController(w, { position: v(0, 0, 0), speed: 5.5, sprint: 1.5, jump: 7 });
  const m = new Moves(c);
  const kinds: MoveKind[] = [];
  m.on((e) => kinds.push(e.kind));
  return { w, c, m, kinds };
}

function play(s: ReturnType<typeof setup>, seconds: number, input: Partial<MoveInput> = {}) {
  const i: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false, ...input };
  let top = -Infinity;
  for (let k = 0; k < Math.round(seconds * 60); k++) {
    s.c.input = { ...i };
    s.m.input(i);
    s.w.fixedStep();
    top = Math.max(top, s.c.feet.y);
  }
  return top;
}

describe("platformer moves", () => {
  it("cuts a jump short when Space is let go early, and a held jump goes higher", () => {
    const held = setup();
    play(held, 0.5);
    const high = Math.max(play(held, 0.6, { jump: true }), play(held, 1));
    const tap = setup();
    play(tap, 0.5);
    play(tap, 1 / 30, { jump: true });
    const low = play(tap, 1.2);
    expect(high).toBeGreaterThan(1.6);
    expect(low).toBeLessThan(high * 0.6);
    expect(tap.kinds).toContain("jump");
  });

  it("turns a crouched running jump into a long, low jump", () => {
    const plain = setup();
    play(plain, 0.5);
    play(plain, 1, { z: 1, run: true });
    const z0 = plain.c.body.position.z;
    play(plain, 0.05, { z: 1, run: true, jump: true });
    const landed = plain.c.landed;
    for (let k = 0; k < 200 && plain.c.landed === landed; k++) play(plain, 1 / 60, { z: 1, run: true });
    const normal = z0 - plain.c.body.position.z;

    const s = setup();
    play(s, 0.5);
    play(s, 1, { z: 1, run: true });
    const start = s.c.body.position.z;
    play(s, 1 / 30, { z: 1, run: true, crouch: true });
    play(s, 1 / 30, { z: 1, run: true, crouch: true, jump: true });
    expect(s.kinds).toContain("long");
    play(s, 1.2, { z: 1, run: true });
    const long = start - s.c.body.position.z;
    expect(long).toBeGreaterThan(normal * 1.4);
    expect(long).toBeGreaterThan(6);
  });

  it("jumps high and a little back from a standing crouch", () => {
    const s = setup();
    play(s, 0.5);
    play(s, 1 / 30, { crouch: true });
    const top = Math.max(play(s, 1 / 30, { crouch: true, jump: true }), play(s, 1.5));
    expect(s.kinds).toContain("high");
    expect(top).toBeGreaterThan(3);
    expect(s.c.body.position.z).toBeGreaterThan(0.3);
  });

  it("pounds straight down after a short hang and reports the slam", () => {
    const s = setup();
    play(s, 0.5);
    play(s, 0.35, { jump: true });
    const x = s.c.body.position.x;
    play(s, 1 / 30, { crouch: true });
    expect(s.m.state).toBe("hang");
    play(s, 0.15);
    expect(Math.abs(s.c.body.velocity.y)).toBeLessThan(0.5);
    play(s, 0.6);
    expect(s.kinds).toContain("slam");
    expect(Math.abs(s.c.body.position.x - x)).toBeLessThan(0.05);
  });

  it("gives one midair spin with a little lift per jump", () => {
    const s = setup();
    play(s, 0.5);
    play(s, 0.5, { jump: true });
    const before = s.c.body.velocity.y;
    play(s, 1 / 30, { jump: false });
    play(s, 1 / 30, { jump: true });
    expect(s.kinds.filter((k) => k === "spin")).toHaveLength(1);
    expect(s.c.body.velocity.y).toBeGreaterThan(before);
    play(s, 1 / 30);
    play(s, 1 / 30, { jump: true });
    expect(s.kinds.filter((k) => k === "spin")).toHaveLength(1);
  });

  it("kicks off a wall it is pressed against, away and up", () => {
    const s = setup(true);
    play(s, 0.5);
    play(s, 0.4, { z: 1, jump: true });
    play(s, 0.45, { z: 1 });
    play(s, 1 / 30, { z: 1, jump: true });
    expect(s.kinds).toContain("kick");
    expect(s.c.body.velocity.z).toBeGreaterThan(3);
    expect(s.c.body.velocity.y).toBeGreaterThan(4);
  });

  it("works on a small where up is wherever the planet is", () => {
    const w = new World({ gravity: [zone.sphere(v(0, 0, 0), 3, { g: 13, range: 9 })] });
    w.add({ shape: sphere(3), kind: "static", position: v(0, 0, 0) });
    const c = new CharacterController(w, { position: v(3, 0, 0), up: v(1, 0, 0), forward: v(0, 0, -1), jump: 7 });
    const m = new Moves(c);
    const s = { w, c, m, kinds: [] as MoveKind[] };
    m.on((e) => s.kinds.push(e.kind));
    play(s, 0.6);
    expect(c.grounded).toBe(true);
    play(s, 0.4, { jump: true });
    play(s, 1 / 30, { crouch: true });
    play(s, 1.2);
    expect(s.kinds).toContain("slam");
    expect(c.feet.length()).toBeCloseTo(3, 0);
  });
});
