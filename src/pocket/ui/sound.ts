let ctx: AudioContext | undefined;

const MUTE_KEY = "pocket:muted";
export const isMuted = () => localStorage.getItem(MUTE_KEY) === "1";
export const setMuted = (m: boolean) => localStorage.setItem(MUTE_KEY, m ? "1" : "0");

function audio() {
  if (isMuted() || !navigator.userActivation?.hasBeenActive) return undefined;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, at: number, length: number, gain: number, type: OscillatorType = "sine") {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + length + 0.05);
}

export const sounds = {
  reveal() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.09, 0.9, 0.045));
    tone(1567.98, 0.42, 1.4, 0.02, "triangle");
  },
  combine() {
    tone(392, 0, 0.25, 0.05, "triangle");
    tone(587.33, 0.1, 0.4, 0.05, "triangle");
  },
  nope() {
    tone(180, 0, 0.18, 0.06, "square");
    tone(150, 0.08, 0.2, 0.04, "square");
  },
  pick() {
    tone(880, 0, 0.12, 0.03);
  },
  open() {
    tone(330, 0, 0.18, 0.035, "triangle");
    tone(495, 0.06, 0.22, 0.03, "triangle");
  },
  whoosh() {
    const a = audio();
    if (!a) return;
    const len = 1.4;
    const buf = a.createBuffer(1, a.sampleRate * len, a.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
    const src = a.createBufferSource();
    src.buffer = buf;
    const filter = a.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(400, a.currentTime);
    filter.frequency.exponentialRampToValueAtTime(3000, a.currentTime + len);
    const g = a.createGain();
    g.gain.value = 0.05;
    src.connect(filter).connect(g).connect(a.destination);
    src.start();
  },
};

export function closeAudio() {
  void ctx?.close();
  ctx = undefined;
}
