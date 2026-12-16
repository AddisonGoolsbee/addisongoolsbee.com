export const TURNS = 2.5;
export const LINE = 1.15;
export const RELIEF_AT = 1.13;
export const BAND: [number, number] = [0.94, RELIEF_AT];
export const EDGE = 0.005;
export const BOLTS = 4;
export const SHUT = 0.06;
export const VENT_TO = 1.06;

const FLOW = 0.42;
const RELIEF_RATE = 0.3;
const RELIEF_TIME = 1.2;
const WHEEL_DRAG = 3.2;
const WHEEL_STOP_BOUNCE = 0.28;
const LEVER_SPRING = 7;
const BOLT_GAP = 0.3;
const DOOR_TIME = 1.25;

export type AirlockState = "vacuum" | "filling" | "stuck" | "equal" | "unbolting" | "open";

export type AirlockEvent = "click" | "stop" | "relief" | "equal" | "deny" | "bolt" | "open" | "latch";

export type Refusal = "over" | "under" | "open";
export type AirlockNote = `airlock:${Refusal}`;

export interface Airlock {
  wheel: number;
  spin: number;
  pressure: number;
  relief: number;
  lever: number;
  bolts: number;
  boltTimer: number;
  door: number;
  jammed: boolean;
  equalOnce: boolean;
  state: AirlockState;
}

export const createAirlock = (): Airlock => ({
  wheel: 0,
  spin: 0,
  pressure: 0,
  relief: 0,
  lever: 0,
  bolts: 0,
  boltTimer: 0,
  door: 0,
  jammed: false,
  equalOnce: false,
  state: "vacuum",
});

export const openedAirlock = (): Airlock => ({ ...createAirlock(), pressure: 1, bolts: BOLTS, door: 1, equalOnce: true, state: "open" });

export const valve = (a: Airlock) => a.wheel / TURNS;
export const shut = (a: Airlock) => valve(a) <= SHUT;
export const flow = (a: Airlock) => (a.state === "open" || shut(a) ? 0 : FLOW * valve(a) * Math.max(0, LINE - a.pressure));
export const inBand = (p: number) => p >= BAND[0] - EDGE && p <= BAND[1] + EDGE;
export const venting = (a: Airlock) => a.relief > 0;
export const steady = (a: Airlock) => inBand(a.pressure) && shut(a) && !venting(a);

export function refusals(a: Airlock): Refusal[] {
  const out: Refusal[] = [];
  if (a.pressure > BAND[1] + EDGE || venting(a)) out.push("over");
  else if (a.pressure < BAND[0] - EDGE) out.push("under");
  if (!shut(a)) out.push("open");
  return out;
}

export interface AirlockInput {
  torque: number;
  lever: number | null;
}

export function stepAirlock(a: Airlock, input: AirlockInput, dt: number): AirlockEvent[] {
  const events: AirlockEvent[] = [];
  const locked = a.state === "unbolting" || a.state === "open";

  if (!locked) {
    a.spin += input.torque * dt;
    a.spin *= Math.exp(-WHEEL_DRAG * dt);
    const before = a.wheel;
    a.wheel += a.spin * dt;
    if (a.wheel < 0 || a.wheel > TURNS) {
      a.wheel = Math.min(TURNS, Math.max(0, a.wheel));
      if (Math.abs(a.spin) > 0.25) events.push("stop");
      a.spin *= -WHEEL_STOP_BOUNCE;
    }
    if (Math.floor(before * 8) !== Math.floor(a.wheel * 8)) events.push("click");

    a.pressure += flow(a) * dt;
    if (a.relief > 0) {
      a.relief -= dt;
      if (a.pressure > VENT_TO) a.pressure = Math.max(VENT_TO, a.pressure - RELIEF_RATE * dt);
    } else if (a.pressure >= RELIEF_AT) {
      a.relief = RELIEF_TIME;
      events.push("relief");
    }
    a.pressure = Math.max(0, a.pressure);

    if (steady(a)) {
      if (!a.equalOnce) events.push("equal");
      a.equalOnce = true;
      a.state = "equal";
    } else a.state = a.pressure <= 0.01 ? "vacuum" : shut(a) && a.relief <= 0 ? "stuck" : "filling";

    if (input.lever === null) a.jammed = false;
    if (input.lever !== null && !a.jammed) a.lever = Math.min(1, Math.max(0, input.lever));
    else a.lever += (0 - a.lever) * (1 - Math.exp(-LEVER_SPRING * dt));
    if (a.lever >= 1) {
      if (a.state === "equal") {
        a.state = "unbolting";
        a.boltTimer = BOLT_GAP;
        events.push("latch");
      } else {
        a.lever = 0.55;
        a.jammed = true;
        events.push("deny");
      }
    }
    return events;
  }

  a.lever = 1;
  if (a.state === "unbolting") {
    a.boltTimer -= dt;
    if (a.boltTimer <= 0 && a.bolts < BOLTS) {
      a.bolts++;
      a.boltTimer = BOLT_GAP;
      events.push("bolt");
    }
    if (a.bolts >= BOLTS && a.boltTimer <= 0) {
      a.state = "open";
      events.push("open");
    }
  } else a.door = Math.min(1, a.door + dt / DOOR_TIME);
  return events;
}
