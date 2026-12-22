import { play, sample } from "../../engine/sound";
import { decoded } from "../../engine/sound/decoded";
import { rng } from "../../engine/sound/scale";
import { voices } from "../../engine/sound/voices";
import { mittensOn } from "../neighbor/live";
import { SKINS, type SkinId } from "./choice";
import { LOOKS, type Voice } from "./skins";

export const CLAP_URL = "/sounds/clap.mp3";
const CLAP_GAIN = 0.2;
export const SOFT = { cutoff: 620, gain: 0.45, rate: 0.9 };
const STALE_MS = 250;

export const clapBuffer = () => decoded(CLAP_URL);

const reversed = new WeakMap<AudioBuffer, AudioBuffer>();
const rand = rng();

function backwards(ctx: BaseAudioContext, b: AudioBuffer) {
  let r = reversed.get(b);
  if (r) return r;
  r = ctx.createBuffer(1, b.length, b.sampleRate);
  r.copyToChannel(b.getChannelData(0).slice().reverse(), 0);
  reversed.set(b, r);
  return r;
}

function build(ctx: BaseAudioContext, out: AudioNode, t: number, clap: AudioBuffer, v: Voice, soft: boolean, gain: number) {
  let head = out;
  const level = CLAP_GAIN * (v.gain ?? 1) * gain;
  let rate = v.rate ?? 1;
  const chain = (node: AudioNode) => {
    node.connect(head);
    head = node;
  };
  if (soft) {
    const quiet = ctx.createGain();
    quiet.gain.value = SOFT.gain;
    chain(quiet);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = SOFT.cutoff;
    f.Q.value = 0.4;
    chain(f);
    rate *= SOFT.rate;
  }
  let tail = 0;
  if (v.echo) {
    const [time, feedback] = v.echo;
    const input = ctx.createGain();
    const delay = ctx.createDelay(1);
    const loop = ctx.createGain();
    delay.delayTime.value = time;
    loop.gain.value = feedback;
    input.connect(head);
    input.connect(delay).connect(loop).connect(delay);
    loop.connect(head);
    head = input;
    tail = time * Math.ceil(Math.log(0.01) / Math.log(feedback));
    setTimeout(() => delay.disconnect(), (t - ctx.currentTime + tail + 1) * 1000);
  }
  if (v.filter) {
    const [type, freq, q = 0.8] = v.filter;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    chain(f);
  }
  const voice = voices(ctx, head);
  const buffer = v.reverse ? backwards(ctx, clap) : clap;
  const at = [0, ...(v.hits ?? []), ...Array.from({ length: v.crowd ?? 0 }, () => rand() * 0.09)];
  const spread = v.crowd ? 0.15 : 0.05;
  let end = t;
  for (const dt of at) end = Math.max(end, voice.buffer(t + dt, buffer, level, rate * (1 - spread + 2 * spread * rand())));
  if (v.accent) end = Math.max(end, v.accent(voice, t, rand));
  return end + tail;
}

const baseOf = (id: SkinId) => {
  const url = LOOKS[id].voice.recording;
  return url ? decoded(url) : clapBuffer();
};

export const warmClap = (id: SkinId) => void baseOf(id);

export function playClap(id: SkinId, gain = 1) {
  const soft = mittensOn();
  if (!soft && id === SKINS[0].id) return sample(CLAP_URL, { gain: CLAP_GAIN * gain, rate: 0.95 + Math.random() * 0.1 });
  const asked = performance.now();
  void baseOf(id).then((b) => {
    if (performance.now() - asked > STALE_MS) return;
    play(soft ? `clap.${id}.soft` : `clap.${id}`, (ctx, out, t) => build(ctx, out, t, b, LOOKS[id].voice, soft, gain));
  });
}
