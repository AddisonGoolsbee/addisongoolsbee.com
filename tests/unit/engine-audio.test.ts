import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { acquireAudio, createWorldAudio, holdAudio, sharedAudio } from "../../src/engine/audio";
import { acquireSound, clunk, releaseSound } from "../../src/engine/props/jug/sound";

class FakeContext {
  static made: FakeContext[] = [];
  state: AudioContextState = "running";
  sampleRate = 8000;
  currentTime = 0;
  destination = {};
  nodes = 0;
  constructor() {
    FakeContext.made.push(this);
  }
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
    const param = { value: 0, setValueAtTime: () => param, exponentialRampToValueAtTime: () => param };
    const n = { gain: param, frequency: param, Q: param, type: "", buffer: null, connect: (x: unknown) => x, start: () => undefined, stop: () => undefined };
    return n;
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
  createBuffer(_: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
}

const hidden = (h: boolean) => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
  document.dispatchEvent(new Event("visibilitychange"));
};
const gesture = () => window.dispatchEvent(new Event("pointerdown"));

beforeEach(() => {
  FakeContext.made = [];
  (globalThis as unknown as { AudioContext: unknown }).AudioContext = FakeContext;
  hidden(false);
});
afterEach(() => hidden(false));

describe("shared audio", () => {
  it("opens one context on the first gesture for every world, suspends while any world holds it or the tab is hidden, and closes with the last user", () => {
    const a = acquireAudio();
    const b = acquireAudio();
    expect(sharedAudio()).toBeNull();
    gesture();
    gesture();
    expect(FakeContext.made).toHaveLength(1);
    const ctx = sharedAudio()!;
    expect(ctx.state).toBe("running");
    const one = holdAudio();
    const two = holdAudio();
    expect(ctx.state).toBe("suspended");
    one();
    one();
    expect(ctx.state).toBe("suspended");
    two();
    expect(ctx.state).toBe("running");
    hidden(true);
    expect(ctx.state).toBe("suspended");
    hidden(false);
    expect(ctx.state).toBe("running");
    a();
    a();
    expect(ctx.state).toBe("running");
    b();
    expect(ctx.state).toBe("closed");
    expect(sharedAudio()).toBeNull();
  });

  it("gives each world named holds that stack, and leaving drops them all", () => {
    const moon = createWorldAudio();
    const lab = createWorldAudio();
    gesture();
    const ctx = moon.ctx!;
    expect(lab.ctx).toBe(ctx);
    moon.hold("mute", true);
    moon.hold("pause", true);
    moon.hold("pause", true);
    moon.hold("mute", false);
    expect(ctx.state).toBe("suspended");
    moon.hold("pause", false);
    expect(ctx.state).toBe("running");
    moon.hold("pause", true);
    lab.hold("mute", true);
    moon.dispose();
    expect(ctx.state).toBe("suspended");
    lab.hold("mute", false);
    expect(ctx.state).toBe("running");
    lab.dispose();
    expect(ctx.state).toBe("closed");
  });

  it("silences the jug prop while a world holds the audio", () => {
    acquireSound();
    gesture();
    const ctx = sharedAudio() as unknown as FakeContext;
    clunk(5, 0.5);
    const playing = ctx.nodes;
    expect(playing).toBeGreaterThan(0);
    const resume = holdAudio();
    clunk(5, 0.5);
    expect(ctx.nodes).toBe(playing);
    resume();
    clunk(5, 0.5);
    expect(ctx.nodes).toBeGreaterThan(playing);
    releaseSound();
    expect(ctx.state).toBe("closed");
  });
});
