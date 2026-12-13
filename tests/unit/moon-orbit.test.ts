import { describe, expect, it } from "vitest";
import { MOONLET, createMoonlet, knockMoonlet, orbitCenter, stepMoonlet } from "../../src/worlds/moon/moonlet";
import { decode, decodeHere, encode, encodeHere } from "../../src/worlds/moon/save";
import { CHARACTER } from "../../src/engine/physics3d";
import { DIP, GRAVITY, surfaceRadius } from "../../src/worlds/moon/terrain";
import { angleBetween, length, normalize } from "../../src/worlds/moon/vec";

const altitude = (phase: number) => {
  const c = orbitCenter(phase);
  return length(c) - surfaceRadius(normalize(c));
};

describe("the gold moonlet", () => {
  it("swoops low enough over the dip to be jumped onto, and stays high elsewhere", () => {
    expect(angleBetween(normalize(orbitCenter(0)), DIP)).toBeLessThan(1e-6);
    const top = altitude(0) + MOONLET.radius;
    expect(top).toBeLessThan(CHARACTER.jump ** 2 / (2 * GRAVITY));
    expect(altitude(0) - MOONLET.radius).toBeGreaterThan(0.5);
    expect(altitude(Math.PI)).toBeCloseTo(MOONLET.high, 3);
  });

  it("lingers at the bottom of its swoop and still laps the moon in under a minute", () => {
    const m = createMoonlet(0);
    const dt = 1 / 60;
    stepMoonlet(m, dt);
    const slow = m.phase;
    let t = dt;
    while (m.phase < Math.PI * 2) {
      stepMoonlet(m, dt);
      t += dt;
    }
    expect(slow).toBeLessThan(((Math.PI * 2) / MOONLET.period) * dt * 0.5);
    expect(t).toBeGreaterThan(MOONLET.period);
    expect(t).toBeLessThan(60);
  });

  it("springs back onto its orbit after a knock", () => {
    const m = createMoonlet(2);
    knockMoonlet(m, [0, 0, 4]);
    let peak = 0;
    for (let i = 0; i < 60 * 8; i++) {
      stepMoonlet(m, 1 / 60);
      peak = Math.max(peak, length(m.offset));
    }
    expect(peak).toBeGreaterThan(0.5);
    expect(length(m.offset)).toBeLessThan(0.02);
  });
});

describe("saved footprints, flag and log", () => {
  const empty = { prints: [], flag: null, ride: null, pod: null, found: [], seen: [], best: 0 };

  it("round-trips through storage text, rounded to centimetres", () => {
    const text = encode({ prints: [{ pos: [1.234, 36.001, -2], fwd: [0, 0, -1] }], flag: { pos: [0, 36, 0], fwd: [1, 0, 0] }, ride: { pos: [0.6, 0.8, 0], fwd: [0, 0, 1] }, pod: { pos: [8.306, 30.409, 14.387], fwd: [0, 0, 1] }, found: ["flag", "kick"], seen: ["hatch"], best: 12.345 });
    expect(decode(text)).toEqual({ prints: [{ pos: [1.23, 36, -2], fwd: [0, 0, -1] }], flag: { pos: [0, 36, 0], fwd: [1, 0, 0] }, ride: { pos: [0.6, 0.8, 0], fwd: [0, 0, 1] }, pod: { pos: [8.31, 30.41, 14.39], fwd: [0, 0, 1] }, found: ["flag", "kick"], seen: ["hatch"], best: 12.35 });
  });

  it("ignores missing or damaged data", () => {
    expect(decode(null)).toEqual(empty);
    expect(decode("{nope")).toEqual(empty);
    expect(decode(JSON.stringify({ prints: [[1, 2], [0, 36, 0, 1, 0, 0]], flag: "x", found: [1, "ride"], best: -3 }))).toEqual({
      ...empty,
      prints: [{ pos: [0, 36, 0], fwd: [1, 0, 0] }],
      found: ["ride"],
    });
  });

  it("reads an older save without a log", () => {
    expect(decode(JSON.stringify({ prints: [], flag: [0, 36, 0, 1, 0, 0] }))).toEqual({ ...empty, flag: { pos: [0, 36, 0], fwd: [1, 0, 0] } });
  });
});

describe("where you were standing", () => {
  it("round-trips position, heading, pitch and the hatch", () => {
    const here = decodeHere(encodeHere({ pos: [1.234, 35.9, -2], fwd: [0, 0, -1], pitch: -0.333, hatch: true }));
    expect(here).toEqual({ pos: [1.23, 35.9, -2], fwd: [0, 0, -1], pitch: -0.33, hatch: true });
  });

  it("rejects anything that is not a full spot", () => {
    expect(decodeHere(null)).toBeNull();
    expect(decodeHere("[1,2,3]")).toBeNull();
    expect(decodeHere("oops")).toBeNull();
  });
});
