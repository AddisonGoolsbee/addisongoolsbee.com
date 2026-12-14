import { speeds, steer, type Rand } from "../../src/worlds/arcade/games/tiltglobe/bot";
import { create, step, take, type Input, type Sim } from "../../src/worlds/arcade/games/tiltglobe/sim";
import { tracks } from "../../src/worlds/arcade/games/tiltglobe/tracks";
import { seeded } from "./harness";

type Seen = Pick<Sim, "track" | "node" | "p" | "v" | "align" | "saws" | "done">;

const DT = 1 / 120;

export function clumsy(rnd: Rand, sim0: Sim) {
  const table = speeds(sim0.track);
  const lag = 0.25 + rnd() * 0.15;
  const past: { t: number; s: Seen }[] = [];
  let t = 0;
  let next = 0;
  const key: [number, number] = [0, 0];
  const linger: [number, number] = [0, 0];
  let burst = 0;
  let burstKey: [number, number] = [0, 1];
  let fumble = 0;
  let fumbleKey = 0;
  const digital = (want: number, axis: 0 | 1) => {
    const k = Math.abs(want) > 0.35 ? Math.sign(want) : 0;
    if (k === 0 && key[axis] !== 0 && linger[axis] <= 0) linger[axis] = 0.12 + rnd() * 0.2;
    if (k !== 0 || linger[axis] <= 0) key[axis] = k;
  };
  return (sim: Sim): Input => {
    t += DT;
    linger[0] -= DT;
    linger[1] -= DT;
    burst -= DT;
    fumble -= DT;
    past.push({ t, s: { track: sim.track, node: sim.node, p: [...sim.p], v: [...sim.v], align: [...sim.align], saws: sim.saws.map((x) => ({ ...x })), done: sim.done } });
    while (past.length > 2 && past[1].t <= t - lag) past.shift();
    if (t >= next) {
      next = t + 1 / 30;
      const seen = past[0].s as Sim;
      const want = steer(seen, table, 0.8, 0.6);
      digital(want.x * 1.4, 0);
      digital(want.y * 1.4, 1);
      if (burst <= 0 && rnd() < 0.15 / 30) {
        burst = 0.6 + rnd() * 0.6;
        burstKey = [key[0], 1];
      }
      if (fumble <= 0 && rnd() < 0.05 / 30) {
        fumble = 0.3;
        fumbleKey = rnd() < 0.5 ? -1 : 1;
      }
    }
    if (burst > 0) return { x: burstKey[0], y: burstKey[1] };
    if (fumble > 0) return { x: fumbleKey, y: key[1] };
    return { x: key[0], y: key[1] };
  };
}

export function clumsyRun(index: number, seed: number, cap: number) {
  const track = tracks()[index];
  const sim = create(track);
  const drive = clumsy(seeded(seed), sim);
  const gates: number[] = [];
  while (!sim.done && sim.t < cap) {
    step(sim, drive(sim));
    for (const e of take(sim)) if (e.kind === "gate") gates.push(e.k);
  }
  return { finished: sim.done, time: sim.t, gates: sim.cp, falls: sim.falls };
}
