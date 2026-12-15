import { describe, expect, it } from "vitest";
import { BAND, createAirlock, inBand, refusals, RELIEF_AT, SHUT, stepAirlock, TURNS, VENT_TO, type Airlock, type AirlockEvent } from "../../src/worlds/station/airlock";

function run(a: Airlock, seconds: number, input: { torque: number; lever: number | null }) {
  const events: AirlockEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) events.push(...stepAirlock(a, input, 1 / 60));
  return events;
}

function crankOpen(a: Airlock) {
  while (a.wheel < TURNS - 0.01) run(a, 0.1, { torque: 20, lever: null });
}

function crankShut(a: Airlock) {
  const events: AirlockEvent[] = [];
  while (a.wheel > 0.01) events.push(...run(a, 0.05, { torque: -40, lever: null }));
  return events;
}

function turnTo(a: Airlock, goal: number, seconds: number) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) stepAirlock(a, { torque: (((goal - a.wheel) * 6 - a.spin) * (1 - Math.exp(-40 * dt))) / dt, lever: null }, dt);
}

describe("the airlock", () => {
  it("holds vacuum until the valve is turned", () => {
    const a = createAirlock();
    run(a, 3, { torque: 0, lever: null });
    expect(a.pressure).toBe(0);
    expect(a.state).toBe("vacuum");
  });

  it("clicks while cranking and stops at the end of the thread", () => {
    const a = createAirlock();
    const events = run(a, 2, { torque: 30, lever: null });
    expect(events.filter((e) => e === "click").length).toBeGreaterThan(10);
    expect(events).toContain("stop");
    expect(a.wheel).toBeLessThanOrEqual(TURNS);
  });

  it("refuses the lever before the pressure is equal and springs it back", () => {
    const a = createAirlock();
    const events = run(a, 0.2, { torque: 0, lever: 1 });
    expect(events).toContain("deny");
    expect(a.jammed).toBe(true);
    run(a, 1, { torque: 0, lever: 1 });
    expect(a.lever).toBeLessThan(0.2);
  });

  it("stays amber in the band while the valve is open", () => {
    const a = createAirlock();
    crankOpen(a);
    for (let i = 0; i < 1200 && !inBand(a.pressure); i++) stepAirlock(a, { torque: 0, lever: null }, 1 / 60);
    expect(inBand(a.pressure)).toBe(true);
    expect(a.state).toBe("filling");
    expect(run(a, 0.1, { torque: 0, lever: 1 })).toContain("deny");
  });

  it("goes green once the valve is shut in the band, then unbolts and opens on a full pull", () => {
    const a = createAirlock();
    crankOpen(a);
    for (let i = 0; i < 1200 && !inBand(a.pressure); i++) stepAirlock(a, { torque: 0, lever: null }, 1 / 60);
    const fill = [...crankShut(a), ...run(a, 0.2, { torque: 0, lever: null })];
    expect(a.wheel / TURNS).toBeLessThanOrEqual(SHUT);
    expect(fill).toContain("equal");
    expect(a.pressure).toBeGreaterThanOrEqual(BAND[0]);
    const events = run(a, 0.1, { torque: 0, lever: 1 });
    expect(events).toContain("latch");
    const later = run(a, 3, { torque: 0, lever: null });
    expect(later.filter((e) => e === "bolt")).toHaveLength(4);
    expect(later).toContain("open");
    expect(a.state).toBe("open");
    expect(a.door).toBeGreaterThan(0.9);
  });

  it("vents through the relief valve when left to overfill", () => {
    const a = createAirlock();
    crankOpen(a);
    const events = run(a, 20, { torque: 0, lever: null });
    expect(events).toContain("relief");
    expect(events).not.toContain("equal");
    expect(a.pressure).toBeLessThan(RELIEF_AT + 0.02);
    for (let i = 0; i < 600 && a.relief <= 0; i++) stepAirlock(a, { torque: 0, lever: null }, 1 / 60);
    run(a, 1.2, { torque: 0, lever: null });
    expect(a.pressure).toBeGreaterThanOrEqual(VENT_TO);
    expect(a.pressure).toBeLessThan(RELIEF_AT + 0.02);
  });

  it("never vents below the band, so shutting the valve at any point of a relief cycle ends equal or over, never under", () => {
    for (let k = 0; k < 40; k++) {
      const a = createAirlock();
      turnTo(a, 1, 60 + k * 0.1);
      turnTo(a, 0, 3);
      expect(a.pressure).toBeGreaterThanOrEqual(BAND[0]);
      if (a.pressure <= BAND[1]) expect(a.state).toBe("equal");
    }
  });

  it("counts the band by what the gauge reads, so anything that reads 0.94 to 1.11 is in it", () => {
    for (let p = 0.92; p <= 1.14; p += 1e-5) {
      const reads = Number(p.toFixed(2));
      expect(inBand(p), `${p} reads ${p.toFixed(2)}`).toBe(reads >= BAND[0] && reads <= BAND[1]);
    }
  });

  for (const p of [0.9351, 1.1104, 1.1149]) {
    it(`a shut room at ${p}, which reads ${p.toFixed(2)}, goes equal and opens`, () => {
      const a = createAirlock();
      Object.assign(a, { pressure: p, wheel: 0 });
      run(a, 0.1, { torque: 0, lever: null });
      expect(a.state).toBe("equal");
      run(a, 0.5, { torque: 0, lever: 1 });
      expect(a.state).toBe("unbolting");
    });
  }

  it("a shut room that reads 1.12 holds still, refuses as over, and goes equal on a relief push", () => {
    const a = createAirlock();
    Object.assign(a, { pressure: 1.1151, wheel: 0 });
    const events = run(a, 120, { torque: 0, lever: null });
    expect(a.pressure).toBe(1.1151);
    expect(events).not.toContain("relief");
    expect(refusals(a)).toEqual(["over"]);
    expect(run(a, 0.5, { torque: 0, lever: 1 })).toContain("deny");
    a.relief = 0.5;
    run(a, 1, { torque: 0, lever: null });
    expect(a.pressure).toBe(VENT_TO);
    expect(a.state).toBe("equal");
  });

  it("a shut room that reads 0.93 refuses as under", () => {
    const a = createAirlock();
    Object.assign(a, { pressure: 0.9349, wheel: 0 });
    run(a, 0.1, { torque: 0, lever: null });
    expect(a.state).toBe("filling");
    expect(refusals(a)).toEqual(["under"]);
  });

  it("a relief pop with the valve shut leaves the room in the band", () => {
    const a = createAirlock();
    for (let i = 0; i < 7200 && a.relief <= 0; i++) turnTo(a, 1, 1 / 60);
    expect(a.relief).toBeGreaterThan(0);
    turnTo(a, 0, 3);
    expect(inBand(a.pressure)).toBe(true);
    expect(a.state).toBe("equal");
  });
});
