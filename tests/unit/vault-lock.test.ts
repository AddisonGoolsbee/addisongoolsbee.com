import { describe, expect, it } from "vitest";
import { DialDrag, lockedAt, openLock, POSITIONS, pull, step, tried, undo, wrap, type Lock, type LockEvent } from "../../src/worlds/vault/lock";

const combo = [11, 6, 23];

function turn(lock: Lock, delta: number) {
  const events: LockEvent[] = [];
  let l = lock;
  for (let i = 0; i < Math.abs(delta); i++) {
    const [next, ev] = step(l, delta > 0 ? 1 : -1, combo);
    l = next;
    events.push(...ev);
  }
  return { lock: l, events };
}

function dialIn(numbers: number[]) {
  let lock = lockedAt(0);
  let dir = 1;
  for (const n of numbers) {
    const distance = dir > 0 ? wrap(n - lock.value) || POSITIONS : -(wrap(lock.value - n) || POSITIONS);
    lock = turn(lock, distance).lock;
    dir = -dir;
  }
  return lock;
}

describe("vault lock", () => {
  it("wraps around the dial", () => {
    expect(wrap(-1)).toBe(39);
    expect(wrap(40)).toBe(0);
    expect(turn(lockedAt(0), -3).lock.value).toBe(37);
  });

  it("sets a number each time the dial reverses", () => {
    let { lock, events } = turn(lockedAt(0), 11);
    expect(lock.entered).toEqual([]);
    ({ lock, events } = turn(lock, -1));
    expect(events).toContainEqual({ type: "set", index: 0, value: 11 });
    expect(lock.entered).toEqual([11]);
    expect(lock.value).toBe(10);
    ({ lock } = turn(lock, -4));
    expect(lock.value).toBe(6);
    ({ lock } = turn(lock, 1));
    expect(lock.entered).toEqual([11, 6]);
  });

  it("reports a detent for every step", () => {
    const { events } = turn(lockedAt(5), 3);
    expect(events.filter((e) => e.type === "detent").map((e) => (e as { value: number }).value)).toEqual([6, 7, 8]);
  });

  it("opens with the right combination and the wheel pull", () => {
    const lock = dialIn(combo);
    expect(tried(lock)).toEqual(combo);
    const [opened, events] = pull(lock, combo);
    expect(events).toEqual([{ type: "unlock" }]);
    expect(opened.open).toBe(true);
    expect(step(opened, 1, combo)).toEqual([opened, []]);
    expect(pull(opened, combo)).toEqual([opened, []]);
  });

  it("rattles, keeps the dial where it is and clears on a wrong try", () => {
    const lock = dialIn([11, 6, 24]);
    const [after, events] = pull(lock, combo);
    expect(events).toEqual([{ type: "rattle", tried: [11, 6, 24] }]);
    expect(after.open).toBe(false);
    expect(after.entered).toEqual([]);
    expect(after.value).toBe(24);
    expect(after.dir).toBe(0);
  });

  it("tells an early pull apart from a wrong one and keeps what was entered", () => {
    const one = turn(turn(lockedAt(0), 11).lock, -5).lock;
    const [after, events] = pull(one, combo);
    expect(events).toEqual([{ type: "short", have: 2 }]);
    expect(after).toEqual(one);
    expect(pull(lockedAt(3), combo)[1]).toEqual([{ type: "short", have: 1 }]);
  });

  it("undoes the last number so an overshoot can be corrected", () => {
    let lock = turn(turn(lockedAt(0), 12).lock, -1).lock;
    expect(lock.entered).toEqual([12]);
    const [undone, events] = undo(lock);
    expect(events).toEqual([{ type: "undo", value: 12 }]);
    expect(undone.entered).toEqual([]);
    expect(undone.dir).toBe(0);
    lock = turn(turn(undone, -1).lock, 1).lock;
    expect(lock.entered).toEqual([10]);
    expect(undo(lockedAt(4))).toEqual([lockedAt(4), []]);
    expect(undo(openLock(combo))[1]).toEqual([]);
  });

  it("accepts a third number set by reversal and restarts on a fourth", () => {
    let lock = dialIn(combo);
    lock = turn(lock, -2).lock;
    expect(lock.entered).toEqual(combo);
    expect(pull(lock, combo)[0].open).toBe(true);
    const { lock: restarted, events } = turn(lock, 1);
    expect(events[0]).toEqual({ type: "reset" });
    expect(restarted.entered).toEqual([21]);
  });

  it("works starting in either direction", () => {
    let lock = turn(lockedAt(0), -(40 - 11)).lock;
    lock = turn(lock, 5).lock;
    lock = turn(lock, -21).lock;
    expect(tried(lock)).toEqual([11, 16, 35]);
  });

  it("whispers when the dial passes the next number of the combination", () => {
    const { events } = turn(lockedAt(9), 3);
    expect(events).toContainEqual({ type: "near", value: 11 });
    const second = turn(turn(lockedAt(0), 11).lock, -6).events;
    expect(second).toContainEqual({ type: "near", value: 6 });
    expect(second.filter((e) => e.type === "near")).toHaveLength(1);
  });

  it("starts open when the session already solved it", () => {
    const lock = openLock(combo);
    expect(lock.open).toBe(true);
    expect(lock.value).toBe(23);
  });
});

describe("dial drag", () => {
  it("clicks once per detent and resists small wobbles", () => {
    const drag = new DialDrag(0.14);
    expect(drag.moveTo(0.6)).toEqual([]);
    expect(drag.moveTo(0.7)).toEqual([1]);
    expect(drag.moveTo(0.45)).toEqual([]);
    expect(drag.moveTo(0.4)).toEqual([]);
    expect(drag.moveTo(-0.7)).toEqual([-1, -1]);
    expect(drag.detent).toBe(-1);
    expect(drag.moveTo(3.9)).toEqual([1, 1, 1, 1, 1]);
  });

  it("sticks near a detent and snaps past the midpoint", () => {
    const drag = new DialDrag(0.14);
    expect(Math.abs(drag.shown(0.2))).toBeLessThan(0.1);
    const before = drag.shown(0.63);
    drag.moveTo(0.65);
    expect(drag.shown(0.65) - before).toBeGreaterThan(0.3);
  });
});
