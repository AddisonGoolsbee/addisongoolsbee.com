import { describe, expect, it } from "vitest";
import { Juggle, LIVES, type JuggleEvent } from "../../src/worlds/arcade/games/juggle/engine";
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
    expect(j.position(j.balls[0])).toEqual({ x: handX(1, "catch"), y: HAND_Y });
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

  it("whiffs a press on a hand with nothing coming, locking it briefly", () => {
    const j = new Juggle(seeded(5));
    j.press(1);
    j.advance(0.1);
    j.drain();
    j.press(1);
    expect(j.drain()).toEqual([{ kind: "whiff", hand: 1, cost: 0 }]);
    expect(j.lockedUntil[1]).toBeCloseTo(j.time + 0.25, 9);
    expect(j.phase).toBe("playing");
  });

  it("charges a stray press one ball's worth of points and breaks the streak", () => {
    const j = new Juggle(seeded(13));
    j.press(1);
    playCatches(j, 6);
    const before = j.score;
    const empty = ([0, 1] as const).find((h) => !j.balls.some((b) => b.mode === "flying" && b.hand === h))!;
    j.press(empty);
    expect(j.drain()).toEqual([{ kind: "whiff", hand: empty, cost: j.count }]);
    expect(j.score).toBe(before - j.count);
    expect(j.combo).toBe(0);
    expect(j.strays).toBe(1);
    expect(j.strayCost).toBe(j.count);
  });

  it("lets a premature grab cost that hand its catch, and reports how early it was", () => {
    const j = new Juggle(seeded(10));
    j.press(1);
    const ball = j.balls[0];
    j.advance(0.3);
    j.drain();
    const early = ball.arrive - j.time;
    j.press(0);
    expect(j.drain()).toMatchObject([{ kind: "fumble", hand: 0, early }]);
    j.advance(ball.arrive - j.time);
    j.press(0);
    expect(j.catches).toBe(0);
    run(j, 1);
    expect(j.phase).not.toBe("playing");
    expect(j.miss).toMatchObject({ hand: 0, late: null });
    expect(j.miss!.early).toBeCloseTo(early, 9);
  });

  it("ends the run at a fumble, so catches made while the ball falls never count", () => {
    const j = new Juggle(seeded(4));
    j.press(1);
    playCatches(j, ADD_AT[0] + 2);
    const before = { catches: j.catches, best: j.bestCombo };
    const mine = j.balls.find((b) => b.mode === "flying")!;
    j.press(mine.hand);
    j.drain();
    run(j, 2);
    expect(j.catches).toBe(before.catches);
    expect(j.bestCombo).toBe(before.catches);
    expect(before.best).toBe(before.catches);
  });

  it("reads how late the missed hand pressed after the drop", () => {
    const j = new Juggle(seeded(11));
    j.press(1);
    const ball = j.balls[0];
    while (j.phase === "playing") j.advance(DT);
    j.advance(0.1);
    j.press(1);
    expect(j.miss!.late).toBeNull();
    j.press(0);
    expect(j.miss).toMatchObject({ hand: 0, early: null });
    expect(j.miss!.late).toBeCloseTo(j.time - ball.arrive, 9);
    j.press(0);
    expect(j.miss!.late).toBeCloseTo(j.time - ball.arrive, 9);
  });

  it("gives blind alternating taps nothing, whatever the tempo", () => {
    for (const gap of [0.04, 0.06, 0.1, 0.15, 0.2, 0.3, 0.45]) {
      for (const seed of [1, 2, 3]) {
        const j = new Juggle(seeded(seed));
        let hand: 0 | 1 = 1;
        let next = 0;
        while (j.phase === "ready" || j.phase === "playing") {
          if (j.time >= next) {
            j.press(hand);
            hand = hand ? 0 : 1;
            next += gap;
          }
          j.advance(DT);
        }
        expect(j.score, `gap ${gap} seed ${seed}`).toBe(0);
      }
    }
  });

  it("guides only the first catches, while a ball is about to land", () => {
    const j = new Juggle(seeded(12));
    expect(j.guiding()).toBe(false);
    j.press(1);
    expect(j.guiding()).toBe(false);
    j.advance(j.balls[0].arrive - j.time - 0.3);
    expect(j.guiding()).toBe(true);
    playCatches(j, 2);
    run(j, 0.5);
    expect(j.balls.some((b) => b.arrive - j.time < 0.6)).toBe(true);
    expect(j.guiding()).toBe(false);
  });

  it("a ball past the hand costs a heart and starts again from one ball; the third ends the run and settles every ball", () => {
    const j = new Juggle(seeded(6));
    const events: JuggleEvent[] = [];
    for (let k = 0; k < LIVES; k++) {
      expect(j.phase).toBe("ready");
      j.press(1);
      for (let t = 0; t < 4 && j.phase !== "ready" && j.phase !== "over"; t += DT) {
        j.advance(DT);
        events.push(...j.drain());
      }
      expect(j.lives).toBe(LIVES - 1 - k);
    }
    const kinds = events.map((e) => e.kind);
    expect(kinds.filter((k) => k === "drop")).toHaveLength(LIVES);
    expect(kinds.filter((k) => k === "recover")).toHaveLength(LIVES - 1);
    expect(kinds.at(-1)).toBe("over");
    expect(j.phase).toBe("over");
    run(j, 4);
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
