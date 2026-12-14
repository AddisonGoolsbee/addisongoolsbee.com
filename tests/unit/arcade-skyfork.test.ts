import { describe, expect, it } from "vitest";
import { think } from "../../src/worlds/arcade/games/skyfork/brain";
import { BODY, GROUND, LANTERN, LIVES, rivalSkill, Storm, STUN, targetOf, type Event } from "../../src/worlds/arcade/games/skyfork/sim";

const idle = { dir: 0 as const, dash: false, jump: false };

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
    expect(stun.drop).toBe(1);
    expect(s.me.sparks).toBe(4);
    expect(s.me.stun).toBeGreaterThan(STUN - 0.1);
    const x = s.me.x;
    for (let i = 0; i < 30; i++) s.step({ dir: 1, dash: true, jump: true });
    expect(s.me.x).toBeCloseTo(x, 0);
    for (let i = 0; i < 80; i++) s.step({ dir: 1, dash: false, jump: false });
    expect(s.me.x).toBeGreaterThan(x + 5);
    expect(s.phase).toBe("storm");
  });

  it("the storm goes to whoever reaches the target first; a loss costs one life and replays the storm", () => {
    const s = new Storm(5, think);
    s.begin();
    const end = until(s, (e) => e.kind === "end", 200) as Extract<Event, { kind: "end" }>;
    expect(end.won).toBe(false);
    expect(end.theirs).toBeGreaterThanOrEqual(targetOf(1));
    expect(s.lives).toBe(LIVES - 1);
    until(s, (e) => e.kind === "storm");
    expect(s.storm).toBe(1);
  });

  it("a spark caught in the air counts double, a lantern needs a jump and pays three, and a jump clears ball lightning", () => {
    const s = new Storm(9);
    s.begin();
    s.take();
    s.me.x = 50;
    s.sparks.push({ x: 50, y: GROUND - 8, vx: 0, vy: 0, life: 5, wait: 0 });
    s.step(idle);
    expect(s.me.sparks).toBe(1);
    s.step({ dir: 0, dash: false, jump: true });
    for (let i = 0; i < 8; i++) s.step(idle);
    s.take();
    s.sparks.push({ x: 50, y: GROUND - s.me.z - 6, vx: 0, vy: 0, life: 5, wait: 0 });
    s.step(idle);
    const e = s.take().find((x) => x.kind === "spark") as Extract<Event, { kind: "spark" }>;
    expect(e.worth).toBe(2);
    expect(s.me.sparks).toBe(3);
    for (let i = 0; i < 80; i++) s.step(idle);
    s.lanterns.push({ id: 1, x: 50, h: BODY + 8, vx: 0 });
    for (let i = 0; i < 10; i++) s.step(idle);
    expect(s.me.sparks).toBe(3);
    s.step({ dir: 0, dash: false, jump: true });
    for (let i = 0; i < 30; i++) s.step(idle);
    expect(s.me.sparks).toBe(3 + LANTERN);
    s.storm = 3;
    s.me.stun = 0;
    s.balls.push({ x: 44, dir: 1, warn: 0 });
    s.step({ dir: 0, dash: false, jump: true });
    for (let i = 0; i < 30; i++) s.step(idle);
    expect(s.me.stun).toBe(0);
  });

  it("the rival eases off when it is ahead and pushes when it is behind", () => {
    const s = new Storm(4);
    s.rival.sparks = 6;
    expect(s.lead).toBe(1);
    s.rival.sparks = 0;
    s.me.sparks = 6;
    expect(s.lead).toBe(-1);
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
