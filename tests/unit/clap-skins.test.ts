// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import Matter from "matter-js";
import { FakeContext, FakeNode, FakeParam } from "../support/fakeAudio";

const said: string[] = [];
vi.mock("../../src/utils/handlers", () => ({ showSecretMessage: (text: string) => said.push(text) }));
type Build = (ctx: unknown, out: unknown, t: number) => number;
const played: [string, unknown][] = [];
const builds: [string, Build][] = [];
vi.mock("../../src/engine/sound", async (real) => ({
  ...(await real<object>()),
  sample: (url: string, o: unknown) => played.push([url, o]),
  play: (id: string, build: Build) => builds.push([id, build]),
}));
const clip = { duration: 0.3, length: 2400, sampleRate: 8000, getChannelData: () => new Float32Array(2400) };
vi.mock("../../src/engine/sound/decoded", () => ({ decoded: () => Promise.resolve(clip) }));

Object.defineProperty(navigator, "locks", { value: { request: () => new Promise(() => {}) }, configurable: true });

const { pocket } = await import("../../src/pocket");
const hf = await import("../../src/secrets/spots/highfives");
const skins = await import("../../src/features/clapskins/choice");
const { playClap, CLAP_URL } = await import("../../src/features/clapskins/sound");
const { LOOKS } = await import("../../src/features/clapskins/skins");
const { createStage } = await import("../../src/engine/physics2d");
const { SkinSim, IDLE, REST } = await import("../../src/features/clapskins/sim");
const { MITTENS } = await import("../../src/features/neighbor/ids");
const { wearMittens } = await import("../../src/features/neighbor/live");
type EffectDef = import("../../src/features/clapskins/effects").EffectDef;

const seal = (n: number) => {
  localStorage.setItem(hf.HIGH_FIVES_STORE, String(n));
  localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
  hf.readHighFives();
};

class Ctx extends FakeContext {
  createDelay() {
    return Object.assign(new FakeNode(this), { delayTime: new FakeParam() });
  }
  createBuffer(_: number, length: number) {
    return { ...super.createBuffer(_, length), length, sampleRate: this.sampleRate, copyToChannel() {} };
  }
}

const effects = Object.entries(LOOKS).flatMap(([id, l]) => (l.fx === "confetti" ? [] : [[id, l.fx] as [string, EffectDef]]));

const simOf = (def: EffectDef, w = 1000, h = 800) => {
  const stage = createStage(Matter);
  const { field } = stage.particles(def.pool, { radius: def.radius, gravityScale: def.gravity });
  const sim = new SkinSim(def, field);
  sim.setView(w, h);
  return { stage, sim };
};

describe("clap skins", () => {
  beforeEach(() => {
    localStorage.clear();
    pocket.reload(null);
    skins.pickSkin("confetti");
    wearMittens(true);
    said.length = 0;
    played.length = 0;
    builds.length = 0;
  });

  it("are fifty distinct skins, each with a look, cycling round from the arrow", () => {
    expect(skins.SKINS).toHaveLength(50);
    expect(new Set(skins.SKINS.map((s) => s.id)).size).toBe(50);
    expect(new Set(skins.SKINS.map((s) => s.name)).size).toBe(50);
    for (const s of skins.SKINS) expect(LOOKS[s.id]?.id, s.id).toBe(s.id);
    expect(Object.keys(LOOKS)).toHaveLength(50);
    expect(skins.skinAfter("confetti")).toBe(skins.SKINS[1].id);
    expect(skins.skinAfter(skins.SKINS[49].id)).toBe("confetti");
    expect(skins.skinAfter("confetti", -1)).toBe(skins.SKINS[49].id);
    const looks = new Set(effects.map(([, d]) => JSON.stringify([d.shapes, d.ramps, d.emit])));
    expect(looks.size).toBe(effects.length);
  });

  it("stay plain confetti until the 25,600 rung, then the picked skin takes over", () => {
    skins.pickSkin("hearts");
    expect(skins.skinsUnlocked()).toBe(false);
    expect(skins.clapSkin()).toBe("confetti");
    seal(skins.SKINS_AT - 1);
    hf.countHighFive(performance.now() + 10_000);
    expect(said.at(-1)).toBe("You got Clap Skins");
    expect(skins.skinsUnlocked()).toBe(true);
    expect(skins.skinsFresh()).toBe(true);
    expect(skins.clapSkin()).toBe("hearts");
  });

  it("keeps the pick in storage, drops the key for the default and ignores unknown values", async () => {
    skins.pickSkin("galaxy");
    expect(localStorage.getItem(skins.SKIN_STORE)).toBe("galaxy");
    vi.resetModules();
    expect((await import("../../src/features/clapskins/choice")).pickedSkin()).toBe("galaxy");
    skins.pickSkin("confetti");
    expect(localStorage.getItem(skins.SKIN_STORE)).toBeNull();
    localStorage.setItem(skins.SKIN_STORE, "fireworks-2");
    vi.resetModules();
    expect((await import("../../src/features/clapskins/choice")).pickedSkin()).toBe("confetti");
  });

  it("plays the plain clap sample, a variant of it for every other skin, and a soft one in mittens", async () => {
    playClap("confetti");
    expect(played[0][0]).toBe(CLAP_URL);
    for (const s of skins.SKINS.slice(1)) playClap(s.id, 0.5);
    pocket.give(MITTENS);
    playClap("confetti");
    playClap("bells");
    await Promise.resolve();
    await Promise.resolve();
    expect(played).toHaveLength(1);
    expect(builds.map(([id]) => id)).toEqual([...skins.SKINS.slice(1).map((s) => `clap.${s.id}`), "clap.confetti.soft", "clap.bells.soft"]);
    for (const [id, build] of builds) {
      const ctx = new Ctx();
      const end = build(ctx, new FakeNode(ctx), 1);
      expect(end, id).toBeGreaterThan(1);
      expect(end, id).toBeLessThan(4);
    }
  });

  it("every effect bursts, lives and clears itself", () => {
    for (const [id, def] of effects) {
      const { stage, sim } = simOf(def);
      sim.burst(500, 500);
      expect(sim.write(), id).toBe(def.count);
      expect(sim.groups.reduce((n, g) => n + g.count, 0), id).toBe(def.count);
      for (let i = 0; i < 60 * 12; i++) {
        stage.step(1 / 60);
        sim.step(1 / 60);
      }
      expect([...sim.mode].every((m) => m === IDLE), id).toBe(true);
    }
  });

  it("keeps every skin light enough to clap fast: pools stay small and a press never overflows one", () => {
    for (const [id, def] of effects) {
      expect(def.pool, id).toBeLessThanOrEqual(320);
      expect(def.count, id).toBeLessThanOrEqual(24);
      const { stage, sim } = simOf(def);
      for (let i = 0; i < 60 * 2; i++) {
        if (i % 6 === 0) sim.burst(500, 500);
        stage.step(1 / 60);
        sim.step(1 / 60);
        expect(sim.write(), id).toBeLessThanOrEqual(def.pool);
      }
    }
  });

  it("rain falls from above the button and backwards gathers in to it", () => {
    const rain = simOf(LOOKS.rain.fx as EffectDef);
    rain.sim.burst(500, 500);
    rain.sim.write();
    for (let k = 0; k < (LOOKS.rain.fx as EffectDef).count; k++) expect(rain.sim.out[k * 8 + 1]).toBeLessThan(500 - 100);
    const back = simOf(LOOKS.backwards.fx as EffectDef);
    back.sim.burst(500, 500);
    const far = (s: InstanceType<typeof SkinSim>) => {
      const n = s.write();
      let d = 0;
      for (let k = 0; k < n; k++) d += Math.hypot(s.out[k * 8] - 500, s.out[k * 8 + 1] - 500);
      return d / n;
    };
    const start = far(back.sim);
    for (let i = 0; i < 15; i++) {
      back.stage.step(1 / 60);
      back.sim.step(1 / 60);
    }
    expect(far(back.sim)).toBeLessThan(start * 0.6);
  });

  it("petals blow over to the plant and settle on its leaves", () => {
    const def = LOOKS.petals.fx as EffectDef;
    const { stage, sim } = simOf(def, 1400, 900);
    const leaves = Array.from({ length: 8 }, (_, k) => ({ key: k, x0: 1100, y0: 380 + k * 60, x1: 1300, y1: 370 + k * 60 }));
    sim.burst(600, 500);
    let most = 0;
    for (let i = 0; i < 60 * 6; i++) {
      stage.step(1 / 60);
      sim.step(1 / 60, leaves);
      most = Math.max(most, sim.perched);
    }
    expect(most).toBeGreaterThan(def.count / 2);
    const rest = [...sim.mode].findIndex((m) => m === REST);
    sim.step(1 / 60, []);
    expect(sim.mode[rest]).not.toBe(REST);
  });
});
