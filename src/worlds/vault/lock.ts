export const POSITIONS = 40;
export const DIGITS = 3;

export type LockEvent =
  | { type: "detent"; value: number }
  | { type: "near"; value: number }
  | { type: "set"; index: number; value: number }
  | { type: "reset" }
  | { type: "rattle"; tried: number[] }
  | { type: "short"; have: number }
  | { type: "undo"; value: number }
  | { type: "unlock" };

export interface Lock {
  readonly value: number;
  readonly dir: -1 | 0 | 1;
  readonly entered: readonly number[];
  readonly open: boolean;
}

export const wrap = (n: number) => ((n % POSITIONS) + POSITIONS) % POSITIONS;

export const lockedAt = (value = 0): Lock => ({ value: wrap(value), dir: 0, entered: [], open: false });

export const openLock = (combination: readonly number[]): Lock => ({
  value: combination[DIGITS - 1],
  dir: 0,
  entered: [...combination],
  open: true,
});

export function step(lock: Lock, delta: -1 | 1, combination: readonly number[]): [Lock, LockEvent[]] {
  if (lock.open) return [lock, []];
  const events: LockEvent[] = [];
  let entered = lock.entered;
  if (lock.dir !== 0 && delta !== lock.dir) {
    if (entered.length === DIGITS) {
      entered = [];
      events.push({ type: "reset" });
    }
    entered = [...entered, lock.value];
    events.push({ type: "set", index: entered.length - 1, value: lock.value });
  }
  const value = wrap(lock.value + delta);
  events.push({ type: "detent", value });
  if (entered.length < DIGITS && combination[entered.length] === value) events.push({ type: "near", value });
  return [{ value, dir: delta, entered, open: false }, events];
}

export const tried = (lock: Lock) => (lock.entered.length === DIGITS ? [...lock.entered] : [...lock.entered, lock.value]);

export function pull(lock: Lock, combination: readonly number[]): [Lock, LockEvent[]] {
  if (lock.open) return [lock, []];
  const attempt = tried(lock);
  if (attempt.length < DIGITS) return [lock, [{ type: "short", have: attempt.length }]];
  if (attempt.length === DIGITS && attempt.every((v, i) => v === combination[i])) {
    return [{ ...lock, entered: attempt, open: true }, [{ type: "unlock" }]];
  }
  return [{ value: lock.value, dir: 0, entered: [], open: false }, [{ type: "rattle", tried: attempt }]];
}

export function undo(lock: Lock): [Lock, LockEvent[]] {
  if (lock.open || !lock.entered.length) return [lock, []];
  const value = lock.entered[lock.entered.length - 1];
  return [{ ...lock, dir: 0, entered: lock.entered.slice(0, -1) }, [{ type: "undo", value }]];
}

export class DialDrag {
  detent = 0;
  constructor(private readonly hysteresis = 0.14) {}

  moveTo(raw: number): (-1 | 1)[] {
    const steps: (-1 | 1)[] = [];
    while (raw > this.detent + 0.5 + this.hysteresis) {
      this.detent++;
      steps.push(1);
    }
    while (raw < this.detent - 0.5 - this.hysteresis) {
      this.detent--;
      steps.push(-1);
    }
    return steps;
  }

  shown(raw: number) {
    const off = Math.max(-0.5, Math.min(0.5, raw - this.detent));
    return this.detent + off * off * off * 2.4 + off * 0.1;
  }
}
