import { describe, expect, it } from "vitest";
import { Juggle, type JuggleEvent } from "../../src/worlds/arcade/games/juggle/engine";
import { BALL_R, HAND_Y, handX } from "../../src/worlds/arcade/games/juggle/physics";
import { ADD_AT, beatOf } from "../../src/worlds/arcade/games/juggle/rhythm";

const DT = 1 / 240;

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

function run(j: Juggle, seconds: number, offset = 0, events: JuggleEvent[] = []) {
  const end = j.time + seconds;
  while (j.time < end) {
    j.advance(DT);
    for (const b of j.balls) {
      if (b.mode === "flying" && Math.abs(j.time - (b.arrive + offset)) <= DT / 2) j.press(b.hand);
    }
    events.push(...j.drain());
  }
  return events;
}

function playCatches(j: Juggle, catches: number) {
  const events: JuggleEvent[] = [];
  while (j.catches < catches && j.phase === "playing") run(j, DT * 10, 0, events);
  return events;
}

describe("juggle engine", () => {
  it("waits with one ball in the right hand until the first press", () => {
    const j = new Juggle(seeded(1));
    j.advance(5);
    expect(j.phase).toBe("ready");
    expect(j.position(j.balls[0])).toEqual({ x: handX(1, "throw"), y: HAND_Y });
    j.press(0);
    expect(j.phase).toBe("playing");
    expect(j.balls[0].hand).toBe(0);
    expect(j.drain().map((e) => e.kind)).toEqual(["start", "throw"]);
  });

  it("scores perfect catches and keeps the run going", () => {
    const j = new Juggle(seeded(2));
    j.press(1);
    const events = run(j, 3);
    const catches = events.filter((e) => e.kind === "catch");
    expect(catches.length).toBeGreaterThanOrEqual(2);
    expect(catches.every((e) => e.kind === "catch" && e.perfect)).toBe(true);
    expect(j.phase).toBe("playing");
    expect(j.score).toBe(catches.length * 2);
    expect(j.combo).toBe(catches.length);
  });

  it("alternates hands on a single ball", () => {
    const j = new Juggle(seeded(3));
    j.press(1);
    const hands = run(j, 3)
      .filter((e) => e.kind === "catch")
      .map((e) => (e.kind === "catch" ? e.hand : -1));
    hands.forEach((h, i) => expect(h).toBe(i % 2 === 0 ? 0 : 1));
  });

  it("accepts a slightly late catch as good, not perfect", () => {
    const j = new Juggle(seeded(4));
    j.press(1);
    const events = run(j, 1.5, j.window().late * 0.8);
    const first = events.find((e) => e.kind === "catch");
    expect(first).toMatchObject({ kind: "catch", perfect: false, points: 1 });
  });

  it("whiffs a press with nothing to catch, locking the hand and breaking the combo", () => {
    const j = new Juggle(seeded(5));
    j.press(1);
    run(j, 1.2);
    expect(j.combo).toBe(1);
    j.press(1);
    expect(j.drain()).toEqual([{ kind: "whiff", hand: 1 }]);
    expect(j.combo).toBe(0);
    expect(j.lockedUntil[1]).toBeGreaterThan(j.time);
  });

  it("ends the run when a ball falls past the hand, then settles every ball on the floor", () => {
    const j = new Juggle(seeded(6));
    j.press(1);
    const events: JuggleEvent[] = [];
    for (let t = 0; t < 4; t += DT) {
      j.advance(DT);
      events.push(...j.drain());
    }
    const kinds = events.map((e) => e.kind);
    expect(kinds).toContain("drop");
    expect(kinds.at(-1)).toBe("over");
    expect(j.phase).toBe("over");
    for (const b of j.balls) expect(j.position(b).y).toBeCloseTo(BALL_R, 6);
  });

  it("adds balls on schedule and lands every catch on the beat", () => {
    const j = new Juggle(seeded(7));
    j.press(1);
    const events = playCatches(j, ADD_AT[2]);
    expect(j.phase).toBe("playing");
    expect(j.count).toBe(4);
    expect(events.filter((e) => e.kind === "add")).toHaveLength(3);
    const arrivals = j.balls.map((b) => b.arrive).sort((a, b) => a - b);
    const gaps = arrivals.slice(1).map((a, i) => a - arrivals[i]);
    for (const gap of gaps) expect(gap).toBeGreaterThan(beatOf(4) * 0.4);
  });

  it("survives a long perfect run at full assist with no drop", () => {
    const j = new Juggle(seeded(8));
    j.press(1);
    playCatches(j, 120);
    expect(j.phase).toBe("playing");
    expect(j.count).toBeGreaterThanOrEqual(7);
    expect(j.bestCombo).toBe(120);
  });

  it("marks the hand zone only while a ball is due there", () => {
    const j = new Juggle(seeded(9));
    expect(j.zone()).toEqual([false, false]);
    j.press(1);
    const ball = j.balls[0];
    j.advance(ball.arrive - j.time);
    expect(j.zone()).toEqual([true, false]);
    j.press(0);
    expect(j.zone()).toEqual([false, false]);
  });
});
