import { describe, expect, it } from "vitest";
import { CODE, DASH, GAP, JUMP, LEARNED, LIVES, markFor, Morse, spawnFor, travelFor, WAVE, WAVES } from "../../src/worlds/arcade/games/morse-game/rules";

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const key = (m: Morse, code: string) => {
  for (const c of code) m.mark(c as "." | "-");
  m.advance(GAP + 0.01);
};

describe("morse", () => {
  it("covers the whole alphabet across its waves, starting with the short codes", () => {
    expect(WAVES.join("").split("").sort().join("")).toBe(Object.keys(CODE).sort().join(""));
    for (const ch of WAVES[0]) expect(CODE[ch].length).toBeLessThanOrEqual(2);
  });

  it("reads a short press as a dot and a long one as a dash", () => {
    expect(markFor(DASH - 0.05)).toBe(".");
    expect(markFor(DASH + 0.05)).toBe("-");
    const m = new Morse(seeded(1));
    m.start();
    m.down();
    m.advance(1);
    expect(m.marks).toBe("");
    m.up(0.3);
    expect(m.marks).toBe("-");
  });

  it("waits for the gap after the last mark, then sends; the right code clears the front letter", () => {
    const m = new Morse(seeded(2));
    m.start();
    const f = m.front!;
    m.mark(CODE[f.ch][0] as "." | "-");
    m.advance(GAP * 0.5);
    expect(m.score).toBe(0);
    for (const c of CODE[f.ch].slice(1)) m.mark(c as "." | "-");
    m.advance(GAP + 0.01);
    expect(m.score).toBe(1);
    expect(m.letters.find((l) => l.id === f.id)).toBeUndefined();
    expect(m.take().some((e) => e.kind === "right")).toBe(true);
  });

  it("a wrong code pushes the letter closer and breaks the combo", () => {
    const m = new Morse(seeded(3));
    m.start();
    const f = m.front!;
    const x = f.x;
    key(m, CODE[f.ch] === "...." ? "-" : "....");
    expect(m.score).toBe(0);
    expect(m.front!.id).toBe(f.id);
    expect(m.front!.x).toBeLessThan(x - JUMP * 0.9);
    expect(m.take().some((e) => e.kind === "wrong")).toBe(true);
  });

  it("a letter that reaches the lighthouse costs a heart, and the third ends the run", () => {
    const m = new Morse(seeded(4));
    m.start();
    for (let t = 0; t < 60 && m.phase === "play"; t += 1 / 60) m.advance(1 / 60);
    expect(m.phase).toBe("over");
    expect(m.lives).toBe(0);
    const kinds = m.take().map((e) => e.kind);
    expect(kinds.filter((k) => k === "hurt")).toHaveLength(LIVES - 1);
    expect(kinds).toContain("over");
  });

  it("brings in new letters every wave and gets faster", () => {
    const m = new Morse(seeded(5));
    m.start();
    expect(m.pool).toBe(WAVES[0]);
    m.time = WAVE * 2 - 0.01;
    m.advance(0.02);
    expect(m.pool).toBe(WAVES[0] + WAVES[1] + WAVES[2]);
    expect(spawnFor(120)).toBeLessThan(spawnFor(0));
    expect(travelFor(120)).toBeLessThan(travelFor(0));
  });

  it("shows a letter's code until it has been sent right twice", () => {
    const m = new Morse(seeded(6));
    m.start();
    for (let n = 0; n < 300 && (m.seen.E ?? 0) < LEARNED; n++) {
      const f = m.front;
      if (!f) {
        m.advance(0.5);
        continue;
      }
      if (f.ch === "E") expect(m.hint("E")).toBe(1);
      key(m, CODE[f.ch]);
    }
    expect(m.hint("E")).toBe(0);
  });
});
