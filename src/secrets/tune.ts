import { siteAudio } from "../engine/audio/context";
import { play } from "../engine/sound";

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
      return t + b.duration;
    });
  });
}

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
