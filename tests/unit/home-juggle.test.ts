import { describe, expect, test } from "vitest";
import { wallOf } from "../../src/features/juggle/area";
import { addAt, APEX, CATCH_LINE, GRAVITY, HOLD, Juggle, rng, type Area, type Ball } from "../../src/features/juggle/engine";

const area = (w = 600, h = 900): Area => ({ w, h, wall: () => w });
const fresh = (seed = 7, x = 300) => new Juggle(area(), 40, seed, x);
const kinds = (g: Juggle) => g.drain().map((e) => e.kind);

function fallTo(g: Juggle, y: number) {
  const b = g.balls[0];
  while (b.y < y || b.vy < 0) g.advance(1 / 60);
  return b;
}

describe("juggle engine", () => {
  test("the first ball drops in from above the screen where it was asked to", () => {
    const g = fresh();
    expect(g.balls).toHaveLength(1);
    expect(g.balls[0].x).toBe(300);
    expect(g.balls[0].y).toBeLessThan(0);
    expect(kinds(g)).toEqual(["add"]);
  });

  test("a click on a falling ball sends it back up to the same apex and counts one juggle", () => {
    const g = fresh();
    g.drain();
    const b = fallTo(g, 700);
    expect(g.hit(b.x, b.y)).toBe(b);
    expect(g.juggles).toBe(1);
    expect(kinds(g)).toEqual(["juggle"]);
    let top = Infinity;
    while (b.vy < 0) {
      g.advance(1 / 120);
      top = Math.min(top, b.y);
    }
    expect(top).toBeGreaterThan(APEX * 900 - 12);
    expect(top).toBeLessThan(APEX * 900 + 12);
  });

  test("a click that misses every ball does nothing", () => {
    const g = fresh();
    const b = fallTo(g, 600);
    expect(g.hit(b.x + b.r * 2, b.y)).toBeNull();
    expect(g.juggles).toBe(0);
  });

  test("a rising ball can't be juggled again until it nears its apex, but the click is still taken", () => {
    const g = fresh();
    const b = fallTo(g, 700);
    g.hit(b.x, b.y);
    g.drain();
    g.advance(0.05);
    expect(g.hit(b.x, b.y)).toBe(b);
    expect(g.juggles).toBe(1);
    expect(kinds(g)).toEqual(["early"]);
  });

  test("hitting a ball off centre pushes it the other way", () => {
    const g = fresh();
    const b = fallTo(g, 700);
    g.hit(b.x - b.r * 0.8, b.y);
    expect(b.vx).toBeGreaterThan(0);
  });

  test("balls bounce off the left edge and off the card's edge", () => {
    const g = new Juggle({ w: 300, h: 900, wall: () => 300 }, 40, 1, 60);
    const b = g.balls[0];
    b.vx = -500;
    g.advance(0.2);
    expect(b.x).toBeGreaterThanOrEqual(b.r);
    expect(b.vx).toBeGreaterThan(0);
    b.vx = 900;
    g.advance(0.4);
    expect(b.x + b.r).toBeLessThanOrEqual(300 + 1e-6);
  });

  test("more balls arrive on a widening schedule with no cap", () => {
    expect([1, 2, 3, 4].map(addAt)).toEqual([3, 25, 60, 120]);
    const gaps = Array.from({ length: 30 }, (_, i) => addAt(i + 2) - addAt(i + 1));
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThan(gaps[i - 1]);
  });

  test("the second ball comes in on the third juggle, from the top", () => {
    const g = fresh();
    g.drain();
    for (let i = 0; i < 3; i++) {
      const b = fallTo(g, 700);
      g.hit(b.x, b.y);
    }
    expect(g.balls).toHaveLength(2);
    expect(g.balls[1].y).toBeLessThan(0);
    expect(kinds(g)).toEqual([...Array(3).fill("juggle"), "add"]);
  });

  test("a new ball reaches the catch line apart from every other ball and inside the area", () => {
    const line = CATCH_LINE * 900;
    const arrival = (g: Juggle, { y, vy, hold }: Ball) => {
      let t = 0;
      while (!(vy > 0 && y >= line)) {
        if (hold > 0) hold -= 1 / 240;
        else vy += g.g / 240;
        y += vy / 240;
        t += 1 / 240;
      }
      return t;
    };
    for (let seed = 1; seed <= 20; seed++) {
      const g = fresh(seed, 120 + seed * 15);
      while (g.balls.length < 5) {
        const low = g.balls.filter((b) => !b.gone && b.vy >= 0 && b.hold <= 0).sort((a, c) => c.y - a.y)[0];
        if (low && low.y >= 700) {
          const before = g.balls.length;
          g.hit(low.x, low.y);
          if (g.balls.length > before) {
            const added = g.balls.at(-1)!;
            expect(added.x).toBeGreaterThanOrEqual(added.r);
            expect(added.x + added.r).toBeLessThanOrEqual(600);
            const mine = arrival(g, added);
            const others = g.balls.slice(0, -1).filter((b) => !b.gone).map((b) => arrival(g, b));
            expect(Math.min(...others.map((t) => Math.abs(t - mine)))).toBeGreaterThan(0.3);
          }
        }
        g.advance(1 / 120);
        expect(g.phase).toBe("playing");
      }
    }
  });

  test("a new ball eases into view and only starts falling after a short hold", () => {
    const g = fresh();
    const b = g.balls[0];
    const vy = b.vy;
    g.advance(HOLD * 0.9);
    expect(b.vy).toBe(vy);
    expect(b.y).toBeGreaterThan(0);
    expect(b.y).toBeLessThan(b.r * 2);
    g.advance(HOLD * 0.3);
    expect(b.vy).toBeGreaterThan(vy);
  });

  test("a slightly late click just behind a fast falling ball still catches it", () => {
    const g = fresh();
    const b = fallTo(g, 750);
    expect(g.hit(b.x, b.y - b.vy * 0.05 - b.r * 1.4)).toBe(b);
    expect(g.juggles).toBe(1);
  });

  test("a click between a rising ball and a falling one goes to the falling one", () => {
    const g = fresh();
    const b = fallTo(g, 700);
    g.hit(b.x, b.y);
    for (let i = 0; i < 2; i++) {
      const c = fallTo(g, 700);
      g.hit(c.x, c.y);
    }
    const [rising, falling] = g.balls;
    Object.assign(rising, { x: 200, y: 500, vx: 0, vy: -600 });
    Object.assign(falling, { x: 260, y: 500, vx: 0, vy: 300, hold: 0 });
    expect(g.hit(225, 500)).toBe(falling);
    expect(g.juggles).toBe(4);
  });

  test("dropping one ball makes every other one loose, unclickable and falling, then the run ends", () => {
    const g = fresh();
    for (let i = 0; i < 3; i++) {
      const b = fallTo(g, 700);
      g.hit(b.x, b.y);
    }
    const [first, second] = g.balls;
    g.drain();
    while (!first.gone && !second.gone) g.advance(1 / 60);
    expect(g.phase).toBe("falling");
    const other = first.gone ? second : first;
    expect(other.loose).toBe(true);
    expect(other.vy).toBeGreaterThanOrEqual(0);
    expect(g.hit(other.x, other.y)).toBeNull();
    while (g.phase !== "done") g.advance(1 / 60);
    expect(g.balls.every((b) => b.gone)).toBe(true);
    expect(kinds(g)).toContain("done");
  });

  test("the same seed and the same inputs replay the same run", () => {
    const play = () => {
      const g = fresh(99);
      const out: number[] = [];
      for (let i = 0; i < 6; i++) {
        const b = g.balls.filter((x) => !x.gone).sort((a, c) => c.y - a.y)[0];
        while (b.vy < 0 || b.y < 650) g.advance(1 / 50);
        g.hit(b.x + 5, b.y);
        out.push(Math.round(b.vx * 1000), g.balls.length);
      }
      return out;
    };
    expect(play()).toEqual(play());
  });

  test("gravity scales with the screen height so a run feels the same on any screen", () => {
    const small = new Juggle(area(400, 500), 30, 3, 200);
    const big = new Juggle(area(800, 1000), 30, 3, 200);
    expect(big.g / small.g).toBe(2);
    expect(small.g).toBe(GRAVITY * 500);
  });

  test("rng is deterministic and in [0, 1)", () => {
    const a = rng(5);
    const b = rng(5);
    for (let i = 0; i < 100; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("juggle area", () => {
  test("the right wall follows the card's rounded left edge", () => {
    const wall = wallOf({ left: 500, top: 100, bottom: 800, radius: 24 });
    expect(wall(400)).toBe(500);
    expect(wall(50)).toBe(500);
    expect(wall(900)).toBe(500);
    expect(wall(100)).toBeCloseTo(524);
    expect(wall(800)).toBeCloseTo(524);
    expect(wall(112)).toBeGreaterThan(500);
    expect(wall(112)).toBeLessThan(524);
    expect(wall(124)).toBe(500);
  });
});
