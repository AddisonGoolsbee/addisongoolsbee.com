import { siteAudio } from "../engine/audio/context";
import { play } from "../engine/sound";
import { heard } from "../features/jukebox/songs";
import type { Track } from "../features/jukebox/notes";

export const TUNE = "/sounds/gnocchi.mp3";
const GAIN = 0.18;

const owners = new Set<string>();
const live = new Set<AudioBufferSourceNode>();
let timer: ReturnType<typeof setTimeout> | undefined;
let buffer: Promise<AudioBuffer> | undefined;

const load = (ctx: AudioContext) =>
  (buffer ??= fetch(TUNE)
    .then((r) => {
      if (!r.ok) throw new Error(`${TUNE}: HTTP ${r.status}`);
      return r.arrayBuffer();
    })
    .then((a) => ctx.decodeAudioData(a)));

function once() {
  const ctx = siteAudio();
  if (!ctx) return;
  void load(ctx).then((b) => {
    if (!owners.size) return;
    play("gnome.tune", (c, out, t) => {
      const g = c.createGain();
      g.gain.value = GAIN;
      g.connect(out);
      const s = c.createBufferSource();
      s.buffer = b;
      s.connect(g);
      s.onended = () => live.delete(s);
      live.add(s);
      s.start(t);
      heard("gnome");
      return t + b.duration;
    });
  });
}

export const gnomeTrack: Track = async (out) => {
  const ctx = out.context as AudioContext;
  const b = await load(ctx);
  const g = ctx.createGain();
  g.gain.value = GAIN;
  g.connect(out);
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.connect(g);
  const end = ctx.currentTime + 0.05 + b.duration;
  s.start(end - b.duration);
  return { left: () => end - ctx.currentTime, stop: () => s.stop() };
};

const next = (ms: number) => {
  timer = setTimeout(() => {
    once();
    next(5000 + Math.random() * 5000);
  }, ms);
};

export function startTune(owner: string) {
  if (owners.has(owner)) return;
  owners.add(owner);
  if (owners.size === 1) next(1000);
}

export function stopTune(owner: string) {
  owners.delete(owner);
  if (owners.size) return;
  clearTimeout(timer);
  for (const s of live) s.stop();
  live.clear();
}
