import { describe, expect, it } from "vitest";
import { arena, CELL, COLS, CRYSTAL, FLOOR, HANDMADE, index, reachable, RIFT, ROWS, WALL } from "../../src/worlds/arcade/games/caromite/arenas";
import { ENEMIES, KINDS, POINTS } from "../../src/worlds/arcade/games/caromite/kinds";
import { IDLE, step } from "../../src/worlds/arcade/games/caromite/sim";
import { cellAt, createWorld, dropMine, MINE_RADIUS, shoot, STEP, type World } from "../../src/worlds/arcade/games/caromite/world";

function open(level = 0): World {
  const w = createWorld(level, 1, 0);
  w.grid.fill(FLOOR);
  for (let c = 0; c < COLS; c++) w.grid[index(c, 0)] = w.grid[index(c, ROWS - 1)] = WALL;
  for (let r = 0; r < ROWS; r++) w.grid[index(0, r)] = w.grid[index(COLS - 1, r)] = WALL;
  w.freeze = 100;
  place(w, 1, 18, 1);
  return w;
}

function place(w: World, i: number, c: number, r: number) {
  const p = cellAt(c, r);
  Object.assign(w.tanks[i], { x: p.x, y: p.y, tread: { ...p }, cool: 0 });
  return w.tanks[i];
}

const run = (w: World, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) {
    step(w, IDLE, STEP);
    w.events.length = 0;
  }
};

describe("caromite arenas", () => {
  it("has at least twenty hand made arenas, each closed, with a start and foes on open floor", () => {
    expect(HANDMADE).toBeGreaterThanOrEqual(20);
    const names = new Set<string>();
    for (let level = 0; level < HANDMADE; level++) {
      const a = arena(level);
      names.add(a.name);
      for (let c = 0; c < COLS; c++) expect([a.grid[index(c, 0)], a.grid[index(c, ROWS - 1)]]).toEqual([WALL, WALL]);
      for (let r = 0; r < ROWS; r++) expect([a.grid[index(0, r)], a.grid[index(COLS - 1, r)]]).toEqual([WALL, WALL]);
      expect(a.grid[index(a.start.c, a.start.r)]).toBe(FLOOR);
      expect(a.foes.length).toBeGreaterThan(0);
      for (const f of a.foes) {
        expect(a.grid[index(f.c, f.r)]).toBe(FLOOR);
        expect(Math.hypot(f.c - a.start.c, f.r - a.start.r)).toBeGreaterThan(4);
      }
    }
    expect(names.size).toBe(HANDMADE);
  });

  it("brings in every enemy kind across the hand made arenas and gets harder", () => {
    const seen = new Set<string>();
    const threat: number[] = [];
    for (let level = 0; level < HANDMADE; level++) {
      const a = arena(level);
      a.foes.forEach((f) => seen.add(f.kind));
      threat.push(a.foes.reduce((n, f) => n + POINTS[f.kind], 0));
    }
    expect([...seen].sort()).toEqual([...ENEMIES].sort());
    const block = (i: number) => threat.slice(i * 5, i * 5 + 5).reduce((a, b) => a + b, 0);
    for (let i = 1; i < 4; i++) expect(block(i)).toBeGreaterThan(block(i - 1));
  });

  it("keeps generating closed, mirrored, reachable arenas after the last hand made one", () => {
    for (let level = HANDMADE; level < HANDMADE + 30; level++) {
      const a = arena(level);
      expect(arena(level).grid).toEqual(a.grid);
      expect(a.foes.length).toBeGreaterThanOrEqual(3);
      for (let r = 1; r < ROWS - 1; r++)
        for (let c = 1; c < COLS - 1; c++) expect(a.grid[index(c, r)]).toBe(a.grid[index(COLS - 1 - c, r)]);
      const seen = reachable(a.grid, a.start, (v) => v === FLOOR || v === CRYSTAL);
      for (const f of a.foes) expect(seen.has(index(f.c, f.r))).toBe(true);
    }
    expect(arena(HANDMADE + 12).foes.some((f) => f.kind === "warden")).toBe(true);
  });
});

describe("caromite shells", () => {
  it("ricochets exactly as many times as the tank allows, then dies on the next wall", () => {
    const w = open();
    const me = place(w, 0, 3, 7);
    me.turret = 0;
    expect(shoot(w, me)).toBe(true);
    let bounces = 0;
    for (let i = 0; i < 600 && w.shells.length; i++) {
      step(w, IDLE, STEP);
      bounces += w.events.filter((e) => e.type === "bounce").length;
      w.events.length = 0;
      if (!me.alive) break;
    }
    expect(bounces).toBe(KINDS.you.bounces);
    expect(w.shells).toHaveLength(0);
  });

  it("caps how many shells a tank can have in flight", () => {
    const w = open();
    const me = place(w, 0, 2, 7);
    let fired = 0;
    for (let i = 0; i < 20; i++) {
      me.cool = 0;
      me.turret = -Math.PI / 2 + (i % 2) * 0.01;
      if (shoot(w, me)) fired++;
    }
    expect(fired).toBe(KINDS.you.live);
  });

  it("shatters crystal and dies in it, but flies straight over a rift that stops tanks", () => {
    const w = open();
    const me = place(w, 0, 3, 7);
    w.grid[index(6, 7)] = RIFT;
    w.grid[index(10, 7)] = CRYSTAL;
    me.turret = 0;
    shoot(w, me);
    const events: string[] = [];
    for (let i = 0; i < 120 && w.shells.length; i++) {
      step(w, IDLE, STEP);
      events.push(...w.events.map((e) => e.type));
      w.events.length = 0;
    }
    expect(events).toContain("break");
    expect(events).not.toContain("bounce");
    expect(w.grid[index(10, 7)]).toBe(FLOOR);
    expect(w.grid[index(6, 7)]).toBe(RIFT);
    w.freeze = 0;
    for (let i = 0; i < 120; i++) step(w, { ...IDLE, mx: 1 }, STEP);
    expect(me.x).toBeLessThan(6 * CELL - me.r + 1);
  });

  it("lets a shell that has bounced come back and wreck its own tank", () => {
    const w = open();
    const me = place(w, 0, 5, 7);
    me.turret = Math.PI;
    shoot(w, me);
    run(w, 2);
    expect(me.alive).toBe(false);
    expect(w.over).toBe("dead");
  });

  it("cancels two shells that meet", () => {
    const w = open();
    const me = place(w, 0, 3, 7);
    const foe = place(w, 1, 16, 7);
    me.turret = 0;
    foe.turret = Math.PI;
    foe.cool = 0;
    shoot(w, me);
    shoot(w, foe);
    const kinds: string[] = [];
    for (let i = 0; i < 120 && w.shells.length; i++) {
      w.freeze = 1;
      step(w, IDLE, STEP);
      kinds.push(...w.events.map((e) => e.type));
      w.events.length = 0;
    }
    expect(kinds).toContain("clash");
    expect(me.alive && foe.alive).toBe(true);
  });
});

describe("caromite mines", () => {
  it("blows on its fuse, wrecking everything in reach including its layer and nearby crystal", () => {
    const w = open();
    const me = place(w, 0, 5, 7);
    const near = place(w, 1, 6, 7);
    w.grid[index(5, 8)] = CRYSTAL;
    w.grid[index(5, 11)] = CRYSTAL;
    expect(dropMine(w, me)).toBe(true);
    expect(me.mines).toBe(KINDS.you.mines - 1);
    w.freeze = 10;
    run(w, 3.3);
    expect(me.alive).toBe(false);
    expect(near.alive).toBe(false);
    expect(w.grid[index(5, 8)]).toBe(FLOOR);
    expect(w.grid[index(5, 11)]).toBe(CRYSTAL);
    expect(MINE_RADIUS).toBeLessThan(CELL * 2);
  });

  it("arms after half a second and then trips early when another tank rolls over it", () => {
    const w = open();
    const me = place(w, 0, 3, 7);
    const foe = place(w, 1, 12, 3);
    dropMine(w, me);
    const mine = w.mines[0];
    w.freeze = 10;
    run(w, 0.3);
    me.x += 120;
    Object.assign(foe, { x: mine.x, y: mine.y });
    run(w, 0.1);
    expect(mine.t).toBeGreaterThan(2);
    run(w, 0.4);
    expect(mine.t).toBeLessThan(0.4);
    run(w, 0.4);
    expect(foe.alive).toBe(false);
    expect(me.alive).toBe(true);
  });
});

describe("caromite enemies", () => {
  it("never moves the still kinds and keeps a cloaked tank hidden until it fires", () => {
    const w = createWorld(9, 3, 0);
    const posts = w.tanks.filter((t) => t.kind.id === "post");
    const at = posts.map((t) => [t.x, t.y]);
    const wisp = w.tanks.find((t) => t.kind.cloak)!;
    expect(wisp.seen).toBe(0);
    w.player.guard = Infinity;
    let revealed = false;
    for (let i = 0; i < 60 * 8; i++) {
      step(w, IDLE, STEP);
      if (w.events.some((e) => e.type === "fire") && wisp.seen > 0) revealed = true;
      w.events.length = 0;
    }
    expect(posts.map((t) => [t.x, t.y])).toEqual(at);
    expect(revealed).toBe(true);
  });

  it("has sowers lay mines and darts chase the player down", () => {
    const w = createWorld(10, 4, 0);
    w.player.guard = Infinity;
    place(w, 0, 12, 7);
    const dart = w.tanks.find((t) => t.kind.id === "dart")!;
    const gap = () => Math.hypot(dart.x - w.player.x, dart.y - w.player.y);
    const before = gap();
    let mines = 0;
    for (let i = 0; i < 60 * 6; i++) {
      step(w, IDLE, STEP);
      mines += w.events.filter((e) => e.type === "mine").length;
      w.events.length = 0;
    }
    expect(mines).toBeGreaterThan(0);
    expect(gap()).toBeLessThan(before - 100);
  });

  it("clears an arena when the last enemy goes and protects the winner", () => {
    const w = createWorld(0, 1, 0);
    w.tanks.filter((t) => !t.player).forEach((t) => (t.alive = false));
    step(w, IDLE, STEP);
    expect(w.over).toBe("clear");
    expect(w.player.guard).toBe(Infinity);
  });
});
