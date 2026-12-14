const QUANTUM = 128;

// Chrome's oscillator reads frequency and detune (connected inputs too) from the start of its first render quantum,
// so a mid-quantum start plays values from up to 127 samples earlier: the intrinsic value (default 440 Hz) and modulation
// shifted late. Set the intrinsic value, start here, and keep the output gated silent until `at`.
export const quantumStart = (ctx: BaseAudioContext, at: number) =>
  Math.max(0, (Math.floor((at * ctx.sampleRate) / QUANTUM) * QUANTUM - 0.25) / ctx.sampleRate);
