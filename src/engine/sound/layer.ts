import { muted, probe, type Build, type CueOptions, type Layer } from "./index";
import { CUES } from "./cues";
import { rng } from "./scale";
import { Scheduler, type Rule } from "./scheduler";
import { stretch } from "./stretch";
import { voices, type Voices } from "./voices";

const LEVEL = 0.9;

export const decodeEarly = (url: string) =>
  fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      return r.arrayBuffer();
    })
    .then((a) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(a));

export function createLayer(ctx: AudioContext, out: AudioNode): Layer & { preload(url: string, buffer: Promise<AudioBuffer>): void } {
  const bus = ctx.createGain();
  bus.gain.value = LEVEL;
  bus.connect(out);
  const sched = new Scheduler();
  const rand = rng();
  const buffers = new Map<string, Promise<AudioBuffer>>();

  const voice = (id: string, rule: Rule | undefined, build: (v: Voices, out: AudioNode, t: number) => number, level = 0) => {
    if (muted()) return;
    const now = ctx.currentTime;
    const group = ctx.createGain();
    group.gain.value = 10 ** (level / 20);
    const v = sched.admit(id, now, 0.3, rule, () => {
      group.gain.setTargetAtTime(0, ctx.currentTime, 0.008);
      setTimeout(() => group.disconnect(), 80);
    });
    if (!v) return;
    group.connect(bus);
    const t = now + 0.006 + rand() * 0.006;
    v.end = build(voices(ctx, group), group, t);
    setTimeout(() => group.disconnect(), (v.end - now) * 1000 + 150);
    probe?.fired.push(id);
  };

  const load = (url: string, by = 1): Promise<AudioBuffer> => {
    const key = by === 1 ? url : `${url}@${by}`;
    let b = buffers.get(key);
    if (!b) {
      b = by === 1 ? decodeEarly(url) : load(url).then((raw) => {
        const data = stretch(raw.getChannelData(0), by);
        const out = ctx.createBuffer(1, data.length, raw.sampleRate);
        out.copyToChannel(data, 0);
        return out;
      });
      buffers.set(key, b);
    }
    return b;
  };

  return {
    cue(id: string, o: CueOptions) {
      const cue = CUES[id];
      if (!cue) throw new Error(`No sound cue ${id}`);
      voice(id, cue.rule, (v, _out, t) => cue.play(v, t, o, rand), cue.level);
    },
    play(id: string, build: Build, level?: number) {
      voice(id, { gap: 0.03, max: 2, priority: 1 }, (_v, out, t) => build(ctx, out, t), level);
    },
    sample(url: string, o: CueOptions) {
      const asked = performance.now();
      void load(url, o.stretch).then((b) => {
        if (performance.now() - asked > 250) return;
        voice(url, { gap: 0.03, max: 3, priority: 1, renew: true }, (v, _out, t) => v.buffer(t, b, o.gain ?? 0.5, o.rate ?? 1));
      });
    },
    preload(url: string, buffer: Promise<AudioBuffer>) {
      buffers.set(url, buffer);
    },
  };
}
