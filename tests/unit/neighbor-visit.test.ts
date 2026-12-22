import { describe, expect, it } from "vitest";
import { dwell, WELCOME } from "../../src/features/neighbor/dialogue";
import { dayKey, lastMonth, logClaps, parseDays, quietDays, DAYS_KEY } from "../../src/features/neighbor/days";
import { Vector3 } from "three";
import { createVisit, heardAt, NEAR, type Viewer } from "../../src/features/neighbor/visit";

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("the welcome at his door", () => {
  const visit = () => {
    let done = 0;
    const v = createVisit(WELCOME, { blip() {}, act() {}, done: () => done++ });
    return { v, done: () => done };
  };
  const longest = Math.max(...WELCOME.map((l) => l.text.length / 34 + dwell(l))) + 0.5;

  it("waits until you come close, and only finishes once every line is heard", () => {
    const { v, done } = visit();
    v.step(1, NEAR.start + 1);
    expect(v.state).toBe("waiting");
    v.step(0.1, 2);
    expect(v.state).toBe("talking");
    for (let i = 0; i < WELCOME.length - 1; i++) v.step(longest, 2);
    expect(done()).toBe(0);
    v.step(longest, 2);
    expect(done()).toBe(1);
    expect(v.state).toBe("done");
  });

  it("walking away pauses him, and coming back picks up the same line from its start", () => {
    const { v, done } = visit();
    v.step(0.1, 2);
    v.step(longest, 2);
    const line = v.chat.index;
    v.step(0.2, NEAR.leave + 1);
    expect(v.state).toBe("away");
    for (let i = 0; i < 20; i++) v.step(longest, 30);
    expect(v.chat.index).toBe(line);
    expect(done()).toBe(0);
    v.step(0.01, 2);
    expect(v.state).toBe("talking");
    expect(v.chat.index).toBe(line);
    expect(v.chat.text.length).toBeLessThan(3);
  });

  it("a click starts him from across the room and skips a line while he talks", () => {
    const { v } = visit();
    v.poke(NEAR.leave + 1);
    expect(v.state).toBe("waiting");
    v.poke(5);
    expect(v.state).toBe("talking");
    v.step(0.05, 5);
    v.poke(5);
    expect(v.chat.text).toBe(WELCOME[0].text);
    v.poke(5);
    expect(v.chat.index).toBe(1);
  });
});

describe("clap days", () => {
  const at = (d: string) => new Date(`${d}T12:00:00`);

  it("counts claps per local day and keeps the first day it saw", () => {
    const s = store();
    logClaps(3, at("2026-12-10"), s);
    logClaps(2, at("2026-12-10"), s);
    logClaps(0, at("2026-12-11"), s);
    logClaps(10, at("2026-12-12"), s);
    expect(parseDays(s.getItem(DAYS_KEY))).toEqual({ v: 1, since: "2026-12-10", days: { "2026-12-10": 5, "2026-12-12": 10 } });
  });

  it("quiet days are the tracked days of the last thirty with no claps", () => {
    const s = store();
    logClaps(1, at("2026-12-10"), s);
    logClaps(4, at("2026-12-13"), s);
    const month = lastMonth(parseDays(s.getItem(DAYS_KEY)), at("2026-12-16"));
    expect(month).toHaveLength(30);
    expect(month.at(-1)).toEqual({ key: "2026-12-16", date: 16, claps: 0 });
    expect(month.filter((d) => d.claps === null)).toHaveLength(23);
    expect(month.find((d) => d.key === "2026-12-13")!.claps).toBe(4);
    expect(quietDays(month)).toBe(5);
    expect(quietDays(lastMonth(null, at("2026-12-16")))).toBe(0);
  });

  it("drops days older than the window it keeps and ignores junk", () => {
    const s = store();
    for (let i = 0; i < 60; i++) logClaps(1, new Date(2026, 9, 1 + i, 12), s);
    expect(Object.keys(parseDays(s.getItem(DAYS_KEY))!.days)).toHaveLength(40);
    expect(dayKey(new Date(2026, 0, 5))).toBe("2026-01-05");
    for (const raw of [null, "", "{", '{"v":2}', '{"v":1,"since":"x","days":{}}']) expect(parseDays(raw)).toBeNull();
    expect(parseDays('{"v":1,"since":"2026-12-01","days":{"2026-12-02":-1,"bad":3,"2026-12-03":2}}')).toEqual({ v: 1, since: "2026-12-01", days: { "2026-12-03": 2 } });
  });
});

describe("where his talk reaches you", () => {
  const head = new Vector3(0, 1.7, 5);
  const viewer = (over: boolean, box: boolean) => {
    const glows: number[] = [];
    const v: Viewer = {
      feet: new Vector3(),
      here: (p) => p.clone().setX(p.x + 100),
      screen: () => (over ? { x: 10, y: 20 } : null),
      intercom: { at: new Vector3(9, 9, 9), screen: () => (box ? { x: 300, y: 400 } : null), glow: () => glows.push(1) },
    };
    return { v, glows };
  };

  it("is above his head whenever you can see him, in his own voice", () => {
    const { v, glows } = viewer(true, true);
    const h = heardAt(v, head)!;
    expect(h.at).toEqual({ x: 10, y: 20 });
    expect(h.voice(head).toArray()).toEqual([100, 1.7, 5]);
    expect(glows).toEqual([]);
  });

  it("comes out of the intercom you're at while he's out of sight", () => {
    const { v, glows } = viewer(false, true);
    const h = heardAt(v, head)!;
    expect(h.at).toEqual({ x: 300, y: 400 });
    expect(h.voice(head).toArray()).toEqual([9, 9, 9]);
    expect(glows).toEqual([1]);
  });

  it("reaches nowhere when you can see neither him nor the intercom, so nothing runs on unseen", () => {
    expect(heardAt(viewer(false, false).v, head)).toBeNull();
    expect(heardAt(null, head)).toBeNull();
    const { v } = viewer(false, true);
    delete v.intercom;
    expect(heardAt(v, head)).toBeNull();
  });
});
