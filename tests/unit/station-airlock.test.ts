import { describe, expect, it } from "vitest";
import { BAND, createAirlock, inBand, RELIEF_AT, stepAirlock, TURNS, type Airlock, type AirlockEvent } from "../../src/worlds/station/airlock";

function run(a: Airlock, seconds: number, input: { torque: number; lever: number | null }) {
  const events: AirlockEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) events.push(...stepAirlock(a, input, 1 / 60));
  return events;
}

function crankOpen(a: Airlock) {
  while (a.wheel < TURNS - 0.01) run(a, 0.1, { torque: 20, lever: null });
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

  it("fills into the green band, then unbolts and opens on a full pull", () => {
    const a = createAirlock();
    crankOpen(a);
    const fill: AirlockEvent[] = [];
    for (let i = 0; i < 600 && !inBand(a.pressure); i++) fill.push(...stepAirlock(a, { torque: 0, lever: null }, 1 / 60));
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
    expect(a.pressure).toBeLessThan(RELIEF_AT + 0.02);
  });
});
