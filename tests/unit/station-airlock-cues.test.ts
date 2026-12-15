import { beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { BAND, createAirlock, refusals, stepAirlock, TURNS, type AirlockNote } from "../../src/worlds/station/airlock";
import { createAirlockView } from "../../src/worlds/station/airlockView";
import type { Cue } from "../../src/worlds/station/sound";

beforeAll(() => {
  const ctx: unknown = new Proxy(function () {}, { get: () => ctx, apply: () => ctx, set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as RenderingContext);
});

function room({ calm = false, open = false } = {}) {
  const scene = new THREE.Scene();
  const notes: AirlockNote[] = [];
  const played: Cue[] = [];
  const view = createAirlockView(scene, open, {
    play: (c) => played.push(c),
    hiss: () => {},
    note: (n) => notes.push(n),
    calm,
    opened: () => {},
    relieved: () => {},
  });
  const target = (id: string) => view.targets.find((t) => t.id === id)!;
  const tapLever = () => {
    const grip = target("airlock-lever").grip!;
    grip.start!(new THREE.Vector3());
    grip.end!();
  };
  const set = (pressure: number, wheel: number) => {
    view.model.pressure = pressure;
    view.model.wheel = wheel;
  };
  return { scene, view, notes, played, target, tapLever, set };
}

const cueParts = (scene: THREE.Scene) => {
  const glow: number[] = [];
  let needle = 0;
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    const type = m.geometry?.type;
    if (type === "RingGeometry" || type === "TorusGeometry") glow.push((m.material as THREE.Material).opacity, m.scale.x);
    if (type === "BoxGeometry" && (m.geometry as THREE.BoxGeometry).parameters.width === 0.02) needle = m.rotation.z;
    if ((o as THREE.Sprite).isSprite && o.position.z === -0.05) glow.push((o as THREE.Sprite).material.opacity);
    if (type === "BufferGeometry" && m.material instanceof THREE.MeshLambertMaterial) glow.push(m.material.emissive.r);
  });
  return { needle, glow };
};

describe("airlock refusal reasons", () => {
  it("names what is wrong", () => {
    const a = createAirlock();
    const at = (p: number, w: number) => {
      a.pressure = p;
      a.wheel = w;
      return refusals(a);
    };
    expect(at(1.14, 0)).toEqual(["over"]);
    expect(at(1.14, TURNS)).toEqual(["over", "open"]);
    expect(at(1.0, TURNS)).toEqual(["open"]);
    expect(at(0.5, 0)).toEqual(["under"]);
    expect(at(0.5, TURNS)).toEqual(["under", "open"]);
    expect(at(1.0, 0)).toEqual([]);
  });

  it("holds the band once the valve is nudged one click off shut", () => {
    const a = createAirlock();
    a.pressure = 1.0;
    a.wheel = 1 / 8;
    for (let t = 0; t < 120; t += 1 / 60) stepAirlock(a, { torque: 0, lever: null }, 1 / 60);
    expect(a.pressure).toBe(1.0);
    expect(a.state).toBe("equal");
  });
});

describe("a refused lever shows why", () => {
  const cases: [string, number, number, AirlockNote[]][] = [
    ["over the band", 1.12, 0, ["airlock:over"]],
    ["the valve open", 1.0, TURNS, ["airlock:open"]],
    ["under the band", 0.4, 0, ["airlock:under"]],
    ["over the band with the valve open", 1.12, TURNS, ["airlock:over", "airlock:open"]],
    ["under the band with the valve open", 0.4, TURNS, ["airlock:under", "airlock:open"]],
  ];
  for (const [name, pressure, wheel, want] of cases) {
    it(`a click on the lever with ${name} cues ${want.join(" and ")}`, () => {
      const r = room();
      r.set(pressure, wheel);
      r.tapLever();
      expect(r.played).toContain("deny");
      expect(r.notes).toEqual(want);
      const cue = r.view.cue;
      for (const k of ["over", "under", "open"] as const) expect(cue[k] > 0).toBe(want.includes(`airlock:${k}`));
    });
  }

  it("a full pull that jams cues the reason once", () => {
    const r = room();
    r.set(1.0, TURNS);
    const grip = r.target("airlock-lever").grip!;
    grip.start!(new THREE.Vector3());
    grip.move(1);
    r.view.update(1 / 60, 0);
    grip.end!();
    expect(r.view.model.jammed).toBe(true);
    expect(r.notes).toEqual(["airlock:open"]);
    expect(r.view.cue.open).toBeGreaterThan(0);
  });

  it("a click with the pressure steady refuses nothing", () => {
    const r = room();
    r.set(1.0, 0);
    r.tapLever();
    expect(r.notes).toEqual([]);
    expect(r.played).not.toContain("deny");
  });

  it("the cue lights the gauge and wheel, then clears", () => {
    const r = room();
    const idle = cueParts(r.scene);
    r.set(1.12, TURNS);
    r.tapLever();
    r.view.update(1 / 60, 0.1);
    expect(cueParts(r.scene)).not.toEqual(idle);
    for (let t = 0; t < 4; t += 1 / 60) r.view.update(1 / 60, 0.2 + t);
    expect(r.view.cue).toEqual({ over: 0, under: 0, open: 0 });
  });

  for (const [name, pressure, wheel, part] of [
    ["needle shakes", 1.12, 0, "needle"],
    ["gauge band flashes", 1.12, 0, "glow"],
    ["gauge under stretch pulses", 0.4, 0, "glow"],
    ["valve wheel pulses", 1.0, TURNS, "glow"],
  ] as const) {
    it(`the ${name} only without reduced motion, and holds a steady colour with it`, () => {
      for (const calm of [false, true]) {
        const r = room({ calm });
        r.set(pressure, wheel);
        for (let t = 0; t < 2; t += 1 / 60) r.view.update(1 / 60, t);
        const idle = cueParts(r.scene)[part];
        r.tapLever();
        r.view.update(1 / 60, 2.11);
        const a = cueParts(r.scene)[part];
        r.view.update(1 / 60, 2.17);
        const b = cueParts(r.scene)[part];
        if (calm) expect(b).toEqual(a);
        else expect(b).not.toEqual(a);
        if (part === "glow") expect(a).not.toEqual(idle);
      }
    });
  }

  it("an overfill venting by itself with the valve open shows over and open, without a note", () => {
    const r = room();
    r.set(BAND[1] + 0.019, TURNS);
    for (let i = 0; i < 120 && r.view.model.relief <= 0; i++) r.view.update(1 / 60, i / 60);
    expect(r.view.model.relief).toBeGreaterThan(0);
    expect(r.view.cue.over).toBeGreaterThan(0);
    expect(r.view.cue.open).toBeGreaterThan(0);
    expect(r.notes).toEqual([]);
  });
});

describe("the inner door", () => {
  it("is named while it is shut and not once it is open", () => {
    const r = room();
    const door = r.target("airlock-door");
    expect(door.label()).toBe("Inner door");
    expect(door.enabled!()).toBe(true);
    expect(room({ open: true }).target("airlock-door").enabled!()).toBe(false);
  });
});
