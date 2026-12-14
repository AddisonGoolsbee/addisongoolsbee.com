import { describe, expect, it } from "vitest";
import { BLOWN, dayOf, FLAG, Field, HIDDEN, LIVES, OPEN, PENALTY, SIZES, sizeOf } from "../../src/worlds/arcade/games/minesweeper/rules";

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const mineAt = (f: Field) => f.mine.findIndex((m) => m === 1);
const safeHidden = (f: Field) => f.state.findIndex((s, i) => s === HIDDEN && !f.mine[i]);

describe("minesweeper rules", () => {
  it("every size fits a 4:3 screen and keeps a sane mine density", () => {
    for (const s of SIZES) {
      expect(s.w / s.h).toBeGreaterThanOrEqual(1);
      expect(s.w / s.h).toBeLessThanOrEqual(1.5);
      expect(s.mines / (s.w * s.h)).toBeGreaterThan(0.1);
      expect(s.mines / (s.w * s.h)).toBeLessThan(0.21);
    }
  });

  it("the first reveal is always safe and opens a zero", () => {
    for (let seed = 1; seed < 200; seed++) {
      const f = new Field(sizeOf("large"), seeded(seed));
      const at = (seed * 37) % (f.w * f.h);
      f.reveal(at);
      expect(f.mine[at]).toBe(0);
      expect(f.count[at]).toBe(0);
      expect(f.lives).toBe(LIVES);
      expect(f.mine.reduce((a, b) => a + b, 0)).toBe(f.mines);
      expect(f.phase).toBe("play");
    }
  });

  it("floods every connected zero and its border, and stops at numbers", () => {
    const f = new Field(sizeOf("medium"), seeded(5));
    f.reveal(0);
    for (let i = 0; i < f.state.length; i++) {
      if (f.state[i] !== OPEN || f.count[i] !== 0) continue;
      for (const j of f.neighbours(i)) expect(f.state[j]).toBe(OPEN);
    }
    expect(f.board()).not.toContain("*");
  });

  it("a mine costs a heart, adds the penalty, stays shown, and the third ends the board", () => {
    const f = new Field(sizeOf("small"), seeded(9));
    f.reveal(40);
    f.advance(3);
    const m = mineAt(f);
    f.reveal(m);
    expect(f.state[m]).toBe(BLOWN);
    expect(f.lives).toBe(LIVES - 1);
    expect(f.penalty).toBe(PENALTY);
    expect(f.board()).toContain("*");
    expect(f.phase).toBe("play");
    const events = f.take().map((e) => e.kind);
    expect(events).toContain("hurt");
    f.reveal(m);
    expect(f.lives).toBe(LIVES - 1);
    for (let k = 0; k < 2; k++) f.reveal(f.mine.findIndex((v, i) => v === 1 && f.state[i] === HIDDEN));
    expect(f.lives).toBe(0);
    expect(f.phase).toBe("over");
    expect(f.take().map((e) => e.kind)).toContain("over");
  });

  it("flags toggle, block nothing on reveal, and a flagged square cannot be opened", () => {
    const f = new Field(sizeOf("small"), seeded(3));
    f.reveal(40);
    const s = safeHidden(f);
    f.flag(s);
    expect(f.state[s]).toBe(FLAG);
    f.reveal(s);
    expect(f.state[s]).toBe(FLAG);
    f.flag(s);
    expect(f.state[s]).toBe(HIDDEN);
  });

  it("chords a satisfied number and refuses an unsatisfied one", () => {
    const f = new Field(sizeOf("medium"), seeded(11));
    f.reveal(f.w * 6 + 8);
    const num = f.state.findIndex((s, i) => s === OPEN && f.count[i] > 0 && f.neighbours(i).some((j) => f.state[j] === HIDDEN && !f.mine[j]));
    expect(num).toBeGreaterThanOrEqual(0);
    f.take();
    f.chord(num);
    expect(f.take().map((e) => e.kind)).toEqual(["wrong"]);
    for (const j of f.neighbours(num)) if (f.mine[j]) f.flag(j);
    f.chord(num);
    for (const j of f.neighbours(num)) expect(f.state[j]).toBe(f.mine[j] ? FLAG : OPEN);
    expect(f.lives).toBe(LIVES);
  });

  it("wins when every safe square is open, flags the rest, and scores time plus penalties", () => {
    const f = new Field(sizeOf("small"), seeded(21));
    f.reveal(40);
    f.advance(20.4);
    f.reveal(mineAt(f));
    for (let i = 0; i < f.state.length; i++) if (!f.mine[i]) f.reveal(i);
    expect(f.phase).toBe("won");
    expect(f.score).toBe(Math.round(20.4 + PENALTY));
    expect(f.board()).not.toContain("#");
    const won = f.take().find((e) => e.kind === "won");
    expect(won).toEqual({ kind: "won", score: 30 });
    f.advance(5);
    expect(f.score).toBe(30);
  });

  it("the clock only runs once the first square is open", () => {
    const f = new Field(sizeOf("small"), seeded(2));
    f.advance(4);
    expect(f.time).toBe(0);
    f.reveal(0);
    f.advance(1.5);
    expect(f.time).toBe(1.5);
  });

  it("today's board is the same all day, differs tomorrow, and its gold start square opens the biggest clearing", () => {
    const a = Field.daily("2026-12-13");
    const b = Field.daily("2026-12-13");
    const c = Field.daily("2026-12-14");
    expect([...a.mine]).toEqual([...b.mine]);
    expect([...a.mine]).not.toEqual([...c.mine]);
    expect(a.mine.reduce((n, m) => n + m, 0)).toBe(a.mines);
    const start = a.start!;
    expect(a.mine[start]).toBe(0);
    expect(a.count[start]).toBe(0);
    const before = [...a.mine];
    a.reveal(start);
    expect([...a.mine]).toEqual(before);
    expect(a.phase).toBe("play");
    const opened = a.state.filter((s) => s === OPEN).length;
    expect(opened).toBeGreaterThan(8);
    expect(dayOf(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});
