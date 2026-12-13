import { describe, expect, it } from "vitest";
import { think } from "../../src/worlds/arcade/games/skyfork/brain";
import { GROUND, LIVES, rivalSkill, Storm, STUN, targetOf, type Event } from "../../src/worlds/arcade/games/skyfork/sim";

const idle = { dir: 0 as const, dash: false };

function until(s: Storm, pred: (e: Event) => boolean, limit = 120) {
  const start = s.clock;
  while (s.clock - start < limit) {
    s.step(idle);
    const hit = s.take().find(pred);
    if (hit) return hit;
  }
  throw new Error("event never came");
}

describe("skyfork", () => {
  it("a bolt that lands on you stuns you for a while and spills sparks, it does not end the run", () => {
    const s = new Storm(3);
    s.begin();
    s.me.sparks = 5;
    const strike = until(s, (e) => e.kind === "strike") as Extract<Event, { kind: "strike" }>;
    s.me.x = strike.x;
    s.bolts.push({ id: 99, tips: [{ x: s.me.x, y: GROUND - 0.1, ox: s.me.x, oy: 0, vx: 0, vy: 20, life: 1 }], segs: [], strike: 0, sx: 0 });
    const stun = until(s, (e) => e.kind === "stun" && e.who === "me") as Extract<Event, { kind: "stun" }>;
    expect(stun.drop).toBe(2);
    expect(s.me.sparks).toBe(3);
    expect(s.me.stun).toBeGreaterThan(STUN - 0.1);
    const x = s.me.x;
    for (let i = 0; i < 30; i++) s.step({ dir: 1, dash: true });
    expect(s.me.x).toBeCloseTo(x, 0);
    for (let i = 0; i < 80; i++) s.step({ dir: 1, dash: false });
    expect(s.me.x).toBeGreaterThan(x + 5);
    expect(s.phase).toBe("storm");
  });

  it("the storm goes to whoever reaches the target first; a loss costs one life and replays the storm", () => {
    const s = new Storm(5, think);
    s.begin();
    const end = until(s, (e) => e.kind === "end", 200) as Extract<Event, { kind: "end" }>;
    expect(end.won).toBe(false);
    expect(end.theirs).toBe(targetOf(1));
    expect(s.lives).toBe(LIVES - 1);
    until(s, (e) => e.kind === "storm");
    expect(s.storm).toBe(1);
  });

  it("the rival gets quicker and sharper every storm", () => {
    for (let n = 1; n < 10; n++) {
      const a = rivalSkill(n);
      const b = rivalSkill(n + 1);
      expect(b.speed).toBeGreaterThanOrEqual(a.speed);
      expect(b.react).toBeLessThanOrEqual(a.react);
      expect(b.caution).toBeLessThanOrEqual(a.caution);
    }
  });
});
