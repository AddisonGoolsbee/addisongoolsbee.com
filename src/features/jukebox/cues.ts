import type { Playing, Track } from "./notes";

export interface Cue {
  t: number;
  dur: number;
  fire(out: AudioNode, at: number): void;
}

const LOOKAHEAD = 0.3;
const PUMP_MS = 60;
const LEAD_IN = 0.08;

export function playCues(out: AudioNode, cues: readonly Cue[]): Playing {
  const ctx = out.context;
  const sorted = [...cues].sort((a, b) => a.t - b.t);
  const start = ctx.currentTime + LEAD_IN;
  let i = 0;
  const pump = () => {
    const horizon = ctx.currentTime + LOOKAHEAD - start;
    while (i < sorted.length && sorted[i].t <= horizon) {
      const c = sorted[i++];
      c.fire(out, Math.max(start + c.t, ctx.currentTime + 0.005));
    }
    if (i >= sorted.length) clearInterval(timer);
  };
  const timer = setInterval(pump, PUMP_MS);
  pump();
  const end = start + Math.max(0, ...sorted.map((c) => c.t + c.dur)) + 0.2;
  return { left: () => end - ctx.currentTime, stop: () => clearInterval(timer) };
}

export const cueTrack =
  (cues: () => readonly Cue[]): Track =>
  async (out) =>
    playCues(out, cues());
