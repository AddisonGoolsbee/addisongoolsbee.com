import { blank, Climb, terrain, type ClimbEvent } from "./climb";
import { BELL, SECTIONS } from "./mountain";
import { charge, footX, footY, gripLeft, REACH, STEP, type Input } from "./rig";

export interface ProbeHost {
  climb(): Climb;
  set(c: Climb): void;
  advance(steps: number, read: () => Input): ClimbEvent[];
  pause(on: boolean): void;
  render(): void;
  reset(): void;
}

export type Step = { aim?: number; hold?: boolean; ms?: number };
export type Run = [number, number, number][];

const DEG = Math.PI / 180;
const round = (v: number) => Math.round(v * 10) / 10;

function describe(c: Climb, events: ClimbEvent[]) {
  const r = c.rig;
  const fx = footX(r);
  const fy = footY(r);
  const surfaces: { from: number[]; to: number[]; kind: string; facing: string }[] = [];
  for (const id of terrain.near(fx - 11, fy - 7, fx + 11, fy + 9)) {
    const s = terrain.segs[id];
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay);
    if (len < 0.3) continue;
    const facing = s.ny > 0.55 ? "up" : s.ny < -0.55 ? "down" : s.nx > 0 ? "right" : "left";
    if (facing === "down") continue;
    surfaces.push({ from: [round(s.ax - fx), round(s.ay - fy)], to: [round(s.bx - fx), round(s.by - fy)], kind: s.mat, facing });
  }
  surfaces.sort((a, b) => Math.hypot(...a.from) - Math.hypot(...b.from));
  const bell = Math.hypot(BELL[0] - fx, BELL[1] - fy) < 40 ? { right: round(BELL[0] - fx), up: round(BELL[1] - fy) } : undefined;
  const said = events
    .map((e) => {
      if (e.kind === "fall") return `fell ${Math.round(e.drop)}m`;
      if (e.kind === "plant") return `planted on ${e.mat}`;
      if (e.kind === "hop") return e.mat === "drum" ? "bounced off a drum" : e.charged ? `jumped ${round(e.speed)}m/s` : "hopped";
      if (e.kind === "bonk") return "bonked";
      if (e.kind === "slip") return "slipped off";
      if (e.kind === "summit") return "rang the bell";
      if (e.kind === "enter") return `entered ${SECTIONS[e.section].id}`;
      if (e.kind === "spark") return "picked up a spark";
      return e.kind;
    })
    .filter((s, i, all) => s !== "hopped" || all[i - 1] !== "hopped");
  return {
    t: round(c.time),
    height: round(fy),
    peak: Math.floor(c.peak),
    section: SECTIONS[c.section].id,
    state: r.mode === "planted" ? "planted" : "air",
    tilt: Math.round(r.a / DEG),
    charge: r.mode === "planted" ? round(charge(r.hold)) : 0,
    wallGripSeconds: gripLeft(r) === null ? undefined : round(gripLeft(r)!),
    foot: { x: round(fx), y: round(fy) },
    velocity: { right: round(r.vx), up: round(r.vy) },
    falls: c.falls.reduce((a, b) => a + b, 0),
    surfaces: surfaces.slice(0, 18),
    bell,
    events: said.slice(-14),
    done: c.done,
  };
}

export function installProbe(host: ProbeHost) {
  const w = window as unknown as { __hopspire?: unknown };
  const api = {
    pause: (on: boolean) => host.pause(on),
    observe: () => describe(host.climb(), []),
    place(x: number, y: number) {
      host.set(new Climb({ v: 2, camp: 0, x, y, time: 0, peak: y, started: true, done: false, attempts: blank(), falls: blank(), fallen: 0, longest: 0, trail: [], sparks: [] }));
      host.render();
    },
    reset: () => host.reset(),
    act(steps: Step[]) {
      let aim = host.climb().rig.a;
      const events: ClimbEvent[] = [];
      for (const s of steps) {
        if (s.aim !== undefined) aim = Math.max(-REACH, Math.min(REACH, s.aim * DEG));
        const n = Math.round(Math.min(8000, Math.max(0, s.ms ?? 0)) / 1000 / STEP);
        const input = { aim, hold: !!s.hold };
        events.push(...host.advance(n, () => input));
      }
      host.render();
      return describe(host.climb(), events);
    },
    play(run: Run) {
      const events: ClimbEvent[] = [];
      for (const [aim, hold, n] of run) {
        const input = { aim, hold: hold === 1 };
        events.push(...host.advance(n, () => input));
      }
      host.render();
      return describe(host.climb(), events);
    },
    render: () => host.render(),
  };
  w.__hopspire = api;
  return () => {
    if (w.__hopspire === api) delete w.__hopspire;
  };
}
