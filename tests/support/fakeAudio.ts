export class FakeParam {
  value = 0;
  target: number | null = null;
  setValueAtTime(v: number) {
    this.value = v;
    return this;
  }
  linearRampToValueAtTime(v: number) {
    this.value = v;
    return this;
  }
  exponentialRampToValueAtTime(v: number) {
    this.value = v;
    return this;
  }
  setTargetAtTime(v: number) {
    this.target = v;
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
}

export class FakeNode {
  gain = new FakeParam();
  frequency = new FakeParam();
  playbackRate = new FakeParam();
  Q = new FakeParam();
  threshold = new FakeParam();
  knee = new FakeParam();
  ratio = new FakeParam();
  attack = new FakeParam();
  release = new FakeParam();
  pan = new FakeParam();
  type = "";
  buffer: unknown = null;
  loop = false;
  onended: (() => void) | null = null;
  outputs: unknown[] = [];
  constructor(readonly context: FakeContext) {}
  connect<T>(x: T) {
    this.outputs.push(x);
    return x;
  }
  disconnect() {
    this.outputs = [];
  }
  start() {}
  stop() {}
}

export class FakeContext {
  static made: FakeContext[] = [];
  state: AudioContextState = "running";
  sampleRate = 8000;
  currentTime = 0;
  destination: unknown = { real: true };
  nodes = 0;
  constructor() {
    FakeContext.made.push(this);
  }
  addEventListener() {}
  suspend() {
    this.state = "suspended";
    return Promise.resolve();
  }
  resume() {
    this.state = "running";
    return Promise.resolve();
  }
  close() {
    this.state = "closed";
    return Promise.resolve();
  }
  private node() {
    this.nodes++;
    return new FakeNode(this);
  }
  createGain() {
    return this.node();
  }
  createOscillator() {
    return this.node();
  }
  createBufferSource() {
    return this.node();
  }
  createBiquadFilter() {
    return this.node();
  }
  createStereoPanner() {
    return this.node();
  }
  createDynamicsCompressor() {
    return this.node();
  }
  createBuffer(_: number, length: number) {
    return { duration: length / this.sampleRate, getChannelData: () => new Float32Array(length) };
  }
}

export function installFakeAudio() {
  FakeContext.made = [];
  (globalThis as unknown as { AudioContext: unknown }).AudioContext = FakeContext;
}

export const hidden = (h: boolean) => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
  document.dispatchEvent(new Event("visibilitychange"));
};
