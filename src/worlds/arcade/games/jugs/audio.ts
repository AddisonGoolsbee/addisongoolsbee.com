import { followMute } from "../../../../engine/audio/context";
const LEVEL = 0.2;

export class Sound {
  muted = false;
  private ctx?: AudioContext;
  private master?: GainNode;
  private noise?: AudioBuffer;
  private last = 0;
  private blowing = false;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : LEVEL;
    this.master.connect(followMute(ctx));
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(muted ? 0 : LEVEL, this.ctx.currentTime, 0.05);
  }

  suspend() {
    if (this.ctx?.state === "running") void this.ctx.suspend();
  }

  resume() {
    if (this.ctx?.state === "suspended") void this.ctx.resume();
  }

  close() {
    void this.ctx?.close();
    this.ctx = undefined;
  }

  thunk(speed: number, fill: number, hard: boolean) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    if (now - this.last < 0.05) return;
    this.last = now;
    const level = Math.min(1, speed / 14);
    const pitch = (hard ? 150 : 210) * (1.6 - fill) * (0.9 + Math.random() * 0.2);
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(pitch * 1.8, now);
    osc.frequency.exponentialRampToValueAtTime(pitch, now + 0.06);
    const body = ctx.createGain();
    body.gain.setValueAtTime(0.0001, now);
    body.gain.exponentialRampToValueAtTime(0.5 * level + 0.02, now + 0.006);
    body.gain.exponentialRampToValueAtTime(0.0001, now + 0.18 + fill * 0.25);
    osc.connect(body).connect(this.master!);
    osc.start(now);
    osc.stop(now + 0.5);
    this.burst(now, 0.05, hard ? 900 : 1600, 0.35 * level, 4);
  }

  pop() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(700, now);
    osc.frequency.exponentialRampToValueAtTime(1500, now + 0.05);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(gain).connect(this.master!);
    osc.start(now);
    osc.stop(now + 0.1);
    this.burst(now, 0.4, 2400, 0.25, 1.2);
  }

  glug() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const f = 260 + Math.random() * 120;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 1.7, now + 0.07);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    osc.connect(gain).connect(this.master!);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  gust(seconds: number, strength: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running" || this.blowing) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(300, now);
    filter.frequency.linearRampToValueAtTime(900 + 300 * strength, now + seconds * 0.4);
    filter.frequency.linearRampToValueAtTime(250, now + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.35 * strength, now + seconds * 0.3);
    gain.gain.linearRampToValueAtTime(0.0001, now + seconds);
    src.connect(filter).connect(gain).connect(this.master!);
    src.start(now);
    src.stop(now + seconds + 0.05);
    this.blowing = true;
    src.onended = () => (this.blowing = false);
  }

  chime() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    [659.25, 987.77].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = f;
      const gain = ctx.createGain();
      const t = now + i * 0.14;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      osc.connect(gain).connect(this.master!);
      osc.start(t);
      osc.stop(t + 1.25);
    });
  }

  private burst(at: number, length: number, freq: number, level: number, q: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level + 0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(filter).connect(gain).connect(this.master!);
    src.start(at, Math.random() * 0.5);
    src.stop(at + length + 0.02);
  }
}
