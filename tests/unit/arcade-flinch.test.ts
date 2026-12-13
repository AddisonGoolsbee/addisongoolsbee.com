import { describe, expect, it } from "vitest";
import { ANTICIPATION, Flinch, HOLD, LIVES, plan, rivalMs, STAGES, STUN, type Side } from "../../src/worlds/arcade/games/flinch/rules";
import { runBot, seeded, SKILLS, spread } from "./arcade-flinch-bots";

function toSignal(f: Flinch, from: number) {
  let now = from;
  while (f.phase === "standoff") f.advance((now += 5));
  return now;
}

function startAt(round: number, seed = 3) {
  const f = new Flinch(seeded(seed));
  f.press("left", 0, 0);
  let now = 0;
  while (f.round < round) {
    now = toSignal(f, now);
    if (f.duel!.flare === "red") while (f.phase === "signal") f.advance((now += 5));
    else for (const s of f.duel!.sides) f.press(s, f.signalAt + 150, now + 150);
    while (f.phase === "won") f.advance((now += 5));
    f.take();
  }
  return { f, now };
}

describe("flinch", () => {
  it("rivals draw faster every round; past duel 32 the floor keeps sinking toward the fastest humans", () => {
    const mid = () => 0.5;
    const times = [1, 2, 5, 10, 20, 32, 45, 70].map((r) => rivalMs(r, mid));
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeLessThanOrEqual(times[i - 1]);
    expect(times[0]).toBe(640);
    expect(times[5]).toBe(250);
    expect(times.at(-1)).toBe(185);
  });

  it("brings in a new rule at least every 30 seconds of duels", () => {
    const r = seeded(5);
    let seconds = 0;
    const at: number[] = [];
    for (let round = 1; round <= 25; round++) {
      if (STAGES.some((s) => s.from === round)) at.push(seconds);
      seconds += plan(round, r).wait + 1.8;
    }
    expect(at.length).toBe(STAGES.length);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeLessThan(30);
  });

  it("wins on the right side in time and scores faster shots higher", () => {
    const a = new Flinch(seeded(2));
    a.press("left", 0, 0);
    let now = toSignal(a, 0);
    const side = a.duel!.sides[0];
    a.press(side, a.signalAt + 180, now);
    expect(a.phase).toBe("won");
    const fast = a.score;
    const b = new Flinch(seeded(2));
    b.press("left", 0, 0);
    now = toSignal(b, 0);
    b.press(side, b.signalAt + 400, now);
    expect(b.phase).toBe("won");
    expect(fast).toBeGreaterThan(b.score);
  });

  it("a false start, a wild shot or a slow draw costs one life and stuns, not the game", () => {
    const f = new Flinch(seeded(4));
    f.press("left", 0, 0);
    f.press("left", 50, 50);
    expect(f.phase).toBe("hit");
    expect(f.cause).toBe("early");
    expect(f.lives).toBe(LIVES - 1);
    let now = 50;
    while (f.phase === "hit") f.advance((now += 5));
    expect(now - 50).toBeGreaterThanOrEqual(STUN * 1000);
    expect(f.phase).toBe("standoff");
    now = toSignal(f, now);
    const wrong = (["left", "right"] as Side[]).find((s) => !f.duel!.sides.includes(s))!;
    f.press(wrong, f.signalAt + 200, now + 200);
    expect(f.cause).toBe("wild");
    while (f.phase === "hit") f.advance((now += 5));
    now = toSignal(f, now);
    while (f.phase === "signal") f.advance((now += 5));
    expect(f.cause).toBe("slow");
    while (f.phase === "hit") f.advance((now += 5));
    expect(f.phase).toBe("over");
    expect(f.lives).toBe(0);
  });

  it("an anticipated draw under 100 ms is a false start", () => {
    const f = new Flinch(seeded(2));
    f.press("left", 0, 0);
    const now = toSignal(f, 0);
    f.press(f.duel!.sides[0], f.signalAt + ANTICIPATION - 10, now);
    expect(f.cause).toBe("early");
  });

  it("two flares need both shots, and a red flare is won by holding", () => {
    let found = false;
    for (let seed = 1; seed < 40 && !found; seed++) {
      const { f, now: from } = startAt(12, seed);
      let now = toSignal(f, from);
      if (f.duel!.sides.length !== 2) continue;
      found = true;
      f.press(f.duel!.sides[0], f.signalAt + 200, now);
      expect(f.phase).toBe("signal");
      f.press(f.duel!.sides[1], f.signalAt + 300, now);
      expect(f.phase).toBe("won");
      now += 1;
    }
    expect(found).toBe(true);
    found = false;
    for (let seed = 1; seed < 80 && !found; seed++) {
      const { f, now: from } = startAt(17, seed);
      let now = toSignal(f, from);
      if (f.duel!.flare !== "red") continue;
      found = true;
      const score = f.score;
      const start = now;
      while (f.phase === "signal") f.advance((now += 5));
      expect(f.phase).toBe("won");
      expect(now - start).toBeGreaterThanOrEqual(HOLD);
      expect(f.score).toBeGreaterThan(score);
    }
    expect(found).toBe(true);
  });

  it("mashing every key loses fast; a competent player lasts minutes; a near perfect one is still pushed", () => {
    const table = SKILLS.map((skill) => {
      const runs = Array.from({ length: 200 }, (_, i) => runBot(skill, i + 1));
      return { skill: skill.name, time: spread(runs, "time"), score: spread(runs, "score"), rounds: spread(runs, "rounds") };
    });
    console.log(JSON.stringify(table));
    const [random, competent, perfect] = table;
    expect(random.time.p90).toBeLessThan(25);
    expect(competent.time.median).toBeGreaterThan(90);
    expect(competent.time.median).toBeLessThan(300);
    expect(perfect.time.median).toBeGreaterThan(competent.time.median * 2);
    expect(perfect.time.median).toBeLessThan(1200);
    expect(perfect.score.median).toBeGreaterThan(competent.score.median * 2);
  });
});
