import { muted, probe, type Build, type CueOptions, type Layer } from "./index";
import { CUES } from "./cues";
import { decoded } from "./decoded";
import { RECORDINGS } from "./recordings";
import { rng } from "./scale";
import { Scheduler, type Rule } from "./scheduler";
import { stretch } from "./stretch";
import { voices, type Voices } from "./voices";

const LEVEL = 0.9;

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
      b = by === 1 ? decoded(url) : load(url).then((raw) => {
        const data = stretch(raw.getChannelData(0), by);
        const out = ctx.createBuffer(1, data.length, raw.sampleRate);
        out.copyToChannel(data, 0);
        return out;
      });
      buffers.set(key, b);
    }
    return b;
  };

  const later = (id: string, url: string, rule: Rule, by: number | undefined, play: (v: Voices, t: number, b: AudioBuffer) => number) => {
    const asked = performance.now();
    void load(url, by).then((b) => {
      if (performance.now() - asked > 250) return;
      voice(id, rule, (v, _out, t) => play(v, t, b));
    });
  };

  return {
    cue(id: string, o: CueOptions) {
      const rec = RECORDINGS[id];
      if (rec) {
        const gain = rec.gain * (o.gain ?? 1);
        const rate = rec.rate(o, rand);
        return later(id, rec.url, rec.rule, 1, (v, t, b) =>
          rec.slice ? v.buffer(t, b, gain, rate, rand() * (b.duration - rec.slice.span), rec.slice.span, rec.slice.fade) : v.buffer(t, b, gain, rate),
        );
      }
      const cue = CUES[id];
      if (!cue) throw new Error(`No sound cue ${id}`);
      voice(id, cue.rule, (v, _out, t) => cue.play(v, t, o, rand), cue.level);
    },
    play(id: string, build: Build, level?: number) {
      voice(id, { gap: 0.03, max: 2, priority: 1 }, (_v, out, t) => build(ctx, out, t), level);
    },
    sample(url: string, o: CueOptions) {
      later(url, url, { gap: 0.03, max: 3, priority: 1, renew: true }, o.stretch, (v, t, b) => v.buffer(t, b, o.gain ?? 0.5, o.rate ?? 1));
    },
    preload(url: string, buffer: Promise<AudioBuffer>) {
      buffers.set(url, buffer);
    },
  };
}
