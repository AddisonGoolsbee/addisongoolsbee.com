import { STAGES, type PartyTime, type StageId } from "./slots";

export const STAGE_SECONDS: Record<(typeof STAGES)[number], number> = {
  globe: 9,
  drop: 11,
  disco: 14,
  flip: 16,
  swarm: 14,
  breakout: 16,
  vortex: 12,
  nova: 4,
};

export const REFORM_SECONDS = 4;
export const LEAVE_SECONDS = 0.8;
export const CALM_LEVEL_SECONDS = 90;

export const bpm = (level: number) => Math.min(150, 118 + 6 * level);
const pace = (level: number) => Math.max(0.6, 0.92 ** level);

function cycle(level: number) {
  const k = pace(level);
  return STAGES.map((id) => ({ id, seconds: (id === "globe" && level > 0 ? REFORM_SECONDS : STAGE_SECONDS[id]) * k }));
}

export const cycleSeconds = (level: number) => cycle(level).reduce((s, x) => s + x.seconds, 0);

export function timeAt(t: number, reduced: boolean): PartyTime {
  t = Math.max(0, t);
  if (reduced) {
    const level = Math.floor(t / CALM_LEVEL_SECONDS);
    const beat = (t * 72) / 60;
    return { t, beat, bar: Math.floor(beat / 4), stage: "calm", progress: (t % CALM_LEVEL_SECONDS) / CALM_LEVEL_SECONDS, level, reduced };
  }
  let level = 0;
  let start = 0;
  let beats = 0;
  for (;;) {
    const len = cycleSeconds(level);
    if (t < start + len) break;
    start += len;
    beats += (len * bpm(level)) / 60;
    level++;
  }
  const local = t - start;
  let at = 0;
  let stage: StageId = "nova";
  let progress = 1;
  for (const s of cycle(level)) {
    if (local < at + s.seconds) {
      stage = s.id;
      progress = (local - at) / s.seconds;
      break;
    }
    at += s.seconds;
  }
  const beat = beats + (local * bpm(level)) / 60;
  return { t, beat, bar: Math.floor(beat / 4), stage, progress, level, reduced };
}

export function stageStart(stage: (typeof STAGES)[number], level = 0) {
  let t = 0;
  for (let l = 0; l < level; l++) t += cycleSeconds(l);
  for (const s of cycle(level)) {
    if (s.id === stage) return t;
    t += s.seconds;
  }
  return t;
}

export const stageIndex = (stage: StageId) => (stage === "calm" ? -1 : STAGES.indexOf(stage));

export const beatPulse = (t: PartyTime) => (t.reduced || stageIndex(t.stage) < 2 ? 0 : Math.exp(-6 * (t.beat % 1)));
