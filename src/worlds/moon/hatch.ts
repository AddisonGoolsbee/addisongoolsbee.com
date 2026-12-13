export type HatchPhase = "closed" | "swinging" | "open" | "closing";

export interface Hatch {
  phase: HatchPhase;
  wheel: number;
  lid: number;
  lidSpeed: number;
  unlocked: boolean;
}

export interface HatchEvent {
  type: "unlock" | "slam" | "rest";
  strength: number;
}

export const HATCH_SPEC = {
  spinTurns: 1.75,
  stop: 1.95,
  gravity: 7.5,
  push: 30,
  pushUntil: 0.7,
  restitution: 0.32,
  settle: 0.35,
  closeKick: -2.2,
  passable: 0.6,
  play: 0.3,
  spring: 6,
};

export const createHatch = (phase: "closed" | "open"): Hatch => ({
  phase,
  wheel: 0,
  lid: phase === "open" ? HATCH_SPEC.stop : 0,
  lidSpeed: 0,
  unlocked: false,
});

export function turnWheel(h: Hatch, angle: number, locked = false) {
  if (h.phase !== "closed") return 0;
  if (locked) {
    const next = Math.max(-HATCH_SPEC.play, Math.min(HATCH_SPEC.play, h.wheel + angle));
    const applied = next - h.wheel;
    h.wheel = next;
    return applied;
  }
  const limit = HATCH_SPEC.spinTurns * Math.PI * 2;
  const next = Math.max(-limit, Math.min(limit, h.wheel + angle));
  const applied = next - h.wheel;
  h.wheel = next;
  if (Math.abs(next) >= limit) {
    h.phase = "swinging";
    h.lidSpeed = 0;
    h.unlocked = true;
  }
  return applied;
}

export function springBack(h: Hatch, dt: number) {
  if (h.phase === "closed") h.wheel *= Math.exp(-HATCH_SPEC.spring * dt);
}

export function closeHatch(h: Hatch) {
  if (h.phase !== "open") return false;
  h.phase = "closing";
  h.wheel = 0;
  h.lidSpeed = HATCH_SPEC.closeKick;
  return true;
}

export const isPassable = (h: Hatch) => h.lid > HATCH_SPEC.passable;

export function stepHatch(h: Hatch, dt: number): HatchEvent[] {
  const events: HatchEvent[] = [];
  if (h.unlocked) {
    h.unlocked = false;
    events.push({ type: "unlock", strength: 1 });
  }
  if (h.phase !== "swinging" && h.phase !== "closing") return events;

  let accel = -HATCH_SPEC.gravity * Math.cos(h.lid);
  if (h.phase === "swinging" && h.lid < HATCH_SPEC.pushUntil) accel += HATCH_SPEC.push * (1 - h.lid / HATCH_SPEC.pushUntil);
  h.lidSpeed += accel * dt;
  h.lid += h.lidSpeed * dt;

  const bounce = (at: number, settled: HatchPhase) => {
    h.lid = at;
    const speed = Math.abs(h.lidSpeed);
    events.push({ type: "slam", strength: speed });
    h.lidSpeed = -h.lidSpeed * HATCH_SPEC.restitution;
    if (Math.abs(h.lidSpeed) < HATCH_SPEC.settle) {
      h.lidSpeed = 0;
      h.phase = settled;
      events.push({ type: "rest", strength: speed });
    }
  };
  if (h.lid >= HATCH_SPEC.stop && h.lidSpeed > 0) bounce(HATCH_SPEC.stop, "open");
  else if (h.lid <= 0 && h.lidSpeed < 0) bounce(0, "closed");
  return events;
}
