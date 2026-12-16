// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Group, Vector3, type Object3D } from "three";
import { CharacterController, Moves, World, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { JUMP_CUE, jumpPulse } from "../../src/worlds/galaxy/kit/cues-jump";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { forgetKeys, grant } from "../../src/secrets/keys";

beforeEach(() => forgetKeys());

function setup(reduced = false) {
  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
  const moves = new Moves(character);
  const scene = new Group();
  const cues: boolean[] = [];
  const runtime = createRuntime({ world, scene, kit: createKit(), reduced, character, moves, interact: { register: () => () => undefined } as unknown as Interact, look: new Look(), planets: PLANETS.filter((p) => ["wick", "sprig"].includes(p.id)), lit: new Set(), glints: new Set(), pieces: new Set(), grab: () => undefined, reaches: () => true, onLit: () => undefined, onGlint: () => undefined, onFly: () => undefined, onCue: (on) => cues.push(on), onPetal: () => undefined, onNote: () => undefined, sees: () => true, onPiece: () => undefined, onDie: () => undefined });
  const idle: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false };
  const eye = new Vector3(0, 40, 40);
  const tick = (i: Partial<MoveInput> = {}, n = 1) => {
    for (let k = 0; k < n; k++) {
      character.input = { ...idle, ...i };
      moves.input(character.input);
      world.fixedStep();
      runtime.frame(1 / 60, eye);
    }
  };
  const pad = (id: string) => {
    const b = runtime.blooms.find((x) => x.id === id)!;
    runtime.land(b.pad);
    return b;
  };
  const glyph = scene.getObjectByName("jump-cue") as Object3D;
  return { runtime, character, tick, pad, cues, glyph };
}

describe("the bloom jump cue", () => {
  it("floats a jump glyph over an open bloom only after you stand on it for a while", () => {
    const s = setup();
    const b = s.pad("wick-sprig");
    s.tick({}, 60);
    expect(s.character.grounded).toBe(true);
    expect(s.runtime.cue).toBeNull();
    expect(s.glyph.visible).toBe(false);
    s.tick({}, 30);
    expect(s.runtime.cue).toBe("wick-sprig");
    expect(s.runtime.status().jumpCue).toBe("wick-sprig");
    expect(s.cues).toEqual([true]);
    expect(s.glyph.visible).toBe(true);
    const lift = s.glyph.position.clone().sub(b.pad.at).dot(b.pad.up);
    expect(lift).toBeGreaterThan(JUMP_CUE.lift - JUMP_CUE.bob - 0.01);
    expect(lift).toBeLessThan(JUMP_CUE.lift + JUMP_CUE.bob + 0.01);
  });

  it("hides when you jump and the bloom launches you", () => {
    const s = setup();
    s.pad("wick-sprig");
    s.tick({}, 90);
    expect(s.runtime.cue).toBe("wick-sprig");
    s.tick({ jump: true }, 4);
    expect(s.runtime.flying?.id).toBe("wick-sprig");
    expect(s.runtime.cue).toBeNull();
    expect(s.runtime.status().jumpCue).toBe("");
    expect(s.glyph.visible).toBe(false);
    expect(s.cues).toEqual([true, false]);
  });

  it("hides when you walk off the bloom, and the dwell starts over when you come back", () => {
    const s = setup();
    s.pad("wick-sprig");
    s.tick({}, 90);
    expect(s.runtime.cue).toBe("wick-sprig");
    s.tick({ z: 1 }, 40);
    expect(s.runtime.cue).toBeNull();
    expect(s.glyph.visible).toBe(false);
    expect(s.cues).toEqual([true, false]);
    s.pad("wick-sprig");
    s.tick({}, 50);
    expect(s.runtime.cue).toBeNull();
  });

  it("never shows on a shut bloom, and shows once it opens", () => {
    const s = setup();
    s.pad("wick-perigee");
    s.tick({}, 180);
    expect(s.runtime.openBloom(s.runtime.blooms.find((b) => b.id === "wick-perigee")!)).toBe(false);
    expect(s.runtime.cue).toBeNull();
    expect(s.glyph.visible).toBe(false);
    expect(s.cues).toEqual([]);
    grant("station");
    s.tick({}, 90);
    expect(s.runtime.cue).toBe("wick-perigee");
  });

  it("never shows on a bloom still waiting on lamps", () => {
    const s = setup();
    s.pad("wick-cube");
    s.tick({}, 180);
    expect(s.runtime.cue).toBeNull();
    expect(s.cues).toEqual([]);
  });

  it("bobs and grows in with motion, and just sits there with reduced motion", () => {
    const moving = setup();
    moving.pad("wick-sprig");
    moving.tick({}, 85);
    const a = moving.glyph.position.clone();
    moving.tick({}, 20);
    expect(moving.glyph.position.distanceTo(a)).toBeGreaterThan(0.01);
    const still = setup(true);
    still.pad("wick-sprig");
    still.tick({}, 85);
    expect(still.glyph.visible).toBe(true);
    expect(still.glyph.scale.x).toBe(1);
    const b = still.glyph.position.clone();
    still.tick({}, 20);
    expect(still.glyph.position.distanceTo(b)).toBeLessThan(1e-6);
  });
});

describe("the touch Jump button's cue", () => {
  const button = () => {
    const el = document.createElement("button");
    const cancel = vi.fn();
    const animate = vi.fn(() => ({ cancel }) as unknown as Animation);
    el.animate = animate as unknown as typeof el.animate;
    return { el, animate, cancel };
  };

  it("rings and pulses while the cue shows and stops when it hides", () => {
    const { el, animate, cancel } = button();
    const pulse = jumpPulse(el, false);
    pulse(true);
    expect(el.hasAttribute("data-cue")).toBe(true);
    expect(el.classList.contains("ring-gold")).toBe(true);
    expect(animate).toHaveBeenCalledTimes(1);
    pulse(false);
    expect(el.hasAttribute("data-cue")).toBe(false);
    expect(el.classList.contains("ring-gold")).toBe(false);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("only rings with reduced motion", () => {
    const { el, animate } = button();
    jumpPulse(el, true)(true);
    expect(el.classList.contains("ring-gold")).toBe(true);
    expect(animate).not.toHaveBeenCalled();
  });
});
