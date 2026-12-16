// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import Matter from "matter-js";

const said: string[] = [];
vi.mock("../../src/utils/handlers", () => ({ showSecretMessage: (text: string) => said.push(text) }));
const played: [string, unknown][] = [];
vi.mock("../../src/engine/sound", async (real) => ({
  ...(await real<object>()),
  sample: (url: string, o: unknown) => played.push([url, o]),
  sfx: (id: string, o: unknown) => played.push([id, o]),
}));

Object.defineProperty(navigator, "locks", { value: { request: () => new Promise(() => {}) }, configurable: true });

const { pocket } = await import("../../src/pocket");
const hf = await import("../../src/secrets/spots/highfives");
const skins = await import("../../src/features/clapskins/choice");
const { playClap, CLAP_URL } = await import("../../src/features/clapskins/sound");
const { createStage } = await import("../../src/engine/physics2d");
const { SkinSim, IDLE, REST } = await import("../../src/features/clapskins/sim");
const { EFFECT_DEFS } = await import("../../src/features/clapskins/effects");

const seal = (n: number) => {
  localStorage.setItem(hf.HIGH_FIVES_STORE, String(n));
  localStorage.setItem("high-fives-seal", ((n + 1) * 7919).toString(36));
  hf.readHighFives();
};

describe("clap skins", () => {
  beforeEach(() => {
    localStorage.clear();
    pocket.reload(null);
    skins.pickSound("clap");
    skins.pickEffect("confetti");
    said.length = 0;
    played.length = 0;
  });

  it("stay the plain clap and confetti until the 25,600 rung, then the picks take over", () => {
    skins.pickSound("block");
    skins.pickEffect("petals");
    expect(skins.skinsUnlocked()).toBe(false);
    expect([skins.clapSound(), skins.clapEffect()]).toEqual(["clap", "confetti"]);
    seal(skins.SKINS_AT - 1);
    hf.countHighFive(performance.now() + 10_000);
    expect(said.at(-1)).toBe("You got Clap Skins");
    expect(skins.skinsUnlocked()).toBe(true);
    expect(skins.skinsFresh()).toBe(true);
    expect([skins.clapSound(), skins.clapEffect()]).toEqual(["block", "petals"]);
  });

  it("keeps the picks in storage, drops the key for the default and ignores unknown values", async () => {
    skins.pickSound("bell");
    skins.pickEffect("stars");
    expect(localStorage.getItem(skins.SOUND_STORE)).toBe("bell");
    expect(localStorage.getItem(skins.EFFECT_STORE)).toBe("stars");
    vi.resetModules();
    const again = await import("../../src/features/clapskins/choice");
    expect([again.pickedSound(), again.pickedEffect()]).toEqual(["bell", "stars"]);
    skins.pickSound("clap");
    expect(localStorage.getItem(skins.SOUND_STORE)).toBeNull();
    localStorage.setItem(skins.EFFECT_STORE, "fireworks");
    vi.resetModules();
    expect((await import("../../src/features/clapskins/choice")).pickedEffect()).toBe("confetti");
  });

  it("plays the clap sample or the picked synth cue", () => {
    playClap("clap");
    playClap("snap", 0.5);
    expect(played[0][0]).toBe(CLAP_URL);
    expect(played[1]).toEqual(["clap.snap", { gain: 0.5 }]);
  });

  it("every effect bursts, lives and clears itself", () => {
    for (const [id, def] of Object.entries(EFFECT_DEFS)) {
      const stage = createStage(Matter);
      const { field } = stage.particles(def.pool, { radius: def.radius, gravityScale: def.gravity });
      const sim = new SkinSim(def, field);
      sim.setView(1000, 800);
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

  it("petals blow over to the plant and settle on its leaves", () => {
    const stage = createStage(Matter);
    const def = EFFECT_DEFS.petals;
    const { field } = stage.particles(def.pool, { radius: def.radius, gravityScale: def.gravity });
    const sim = new SkinSim(def, field);
    sim.setView(1400, 900);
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
