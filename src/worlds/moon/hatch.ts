export type HatchPhase = "closed" | "spinning" | "swinging" | "open" | "closing";

export interface Hatch {
  phase: HatchPhase;
  wheel: number;
  spin: number;
  lid: number;
  lidSpeed: number;
}

export interface HatchEvent {
  type: "unlock" | "slam" | "rest";
  strength: number;
}

export const HATCH_SPEC = {
  spinTime: 1.4,
  spinTurns: 1.75,
  stop: 1.95,
  gravity: 7.5,
  push: 30,
  pushUntil: 0.7,
  restitution: 0.32,
  settle: 0.35,
  closeKick: -2.2,
  passable: 0.6,
};

export const createHatch = (phase: "closed" | "open"): Hatch => ({
  phase,
  wheel: 0,
  spin: 0,
  lid: phase === "open" ? HATCH_SPEC.stop : 0,
  lidSpeed: 0,
});

export function interactHatch(h: Hatch) {
  if (h.phase !== "closed") return false;
  h.phase = "spinning";
  h.spin = 0;
  return true;
}

export function closeHatch(h: Hatch) {
  if (h.phase !== "open") return false;
  h.phase = "closing";
  h.lidSpeed = HATCH_SPEC.closeKick;
  return true;
}

export const isPassable = (h: Hatch) => h.lid > HATCH_SPEC.passable;

const easeOutBack = (t: number) => {
  const c = 1.9;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
};

export function stepHatch(h: Hatch, dt: number): HatchEvent[] {
  const events: HatchEvent[] = [];
  if (h.phase === "spinning") {
    h.spin = Math.min(1, h.spin + dt / HATCH_SPEC.spinTime);
    h.wheel = easeOutBack(h.spin) * HATCH_SPEC.spinTurns * Math.PI * 2;
    if (h.spin >= 1) {
      h.phase = "swinging";
      h.lidSpeed = 0;
      events.push({ type: "unlock", strength: 1 });
    }
    return events;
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
