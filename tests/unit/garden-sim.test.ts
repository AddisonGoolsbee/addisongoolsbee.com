import { describe, expect, it } from "vitest";
import { cross, nameOf, rng, wild } from "../../src/worlds/garden/genome";
import { CATWALK, cellAt, ROOM, SOIL_CELLS } from "../../src/worlds/garden/layout";
import { decode, encode } from "../../src/worlds/garden/save";
import { addWater, advance, alive, DAY, drop, emptyState, HOUR, isOpen, plant, sow, stageOf, waterAt, type GardenState } from "../../src/worlds/garden/sim";
import { SPECIES } from "../../src/worlds/garden/species";

const T0 = Date.UTC(2026, 11, 12, 15, 0, 0);
const here = { tz: 0, present: true };
const away = { tz: 0, present: false };
const MIN = 60_000;

const wet = (s: GardenState) => (s.water = s.water.map(() => 0.6));

describe("garden sim", () => {
  it("starts with a planted garden that is the same for the same browser seed", () => {
    const a = sow(T0, 42);
    const b = sow(T0, 42);
    expect(a.plants.length).toBeGreaterThanOrEqual(8);
    expect(encode(a)).toBe(encode(b));
    expect(encode(sow(T0, 43))).not.toBe(encode(a));
  });

  it("changes within the first minute: fronds unfurl and watered seeds sprout", () => {
    const s = sow(T0, 7);
    const fern = s.plants.find((p) => p.g.sp === "fern" && p.growth < 0.01)!;
    const before = fern.growth;
    const seed = s.loose.find((l) => l.g.sp === "bell")!;
    expect(waterAt(s, seed.x, seed.z)).toBeLessThan(0.1);
    advance(s, T0 + 20_000, here);
    expect(fern.growth).toBeGreaterThan(before);
    expect(s.loose.some((l) => l.id === seed.id)).toBe(true);
    addWater(s, seed.x, seed.z, 4);
    const events = [];
    for (let t = 25_000; t <= 60_000; t += 500) events.push(...advance(s, T0 + t, here));
    expect(events.some((e) => e.kind === "sprout")).toBe(true);
    expect(s.loose.some((l) => l.id === seed.id)).toBe(false);
  });

  it("wilts thirsty plants and revives them as soon as the soil is wet", () => {
    const s = emptyState(T0, 1);
    s.water = s.water.map(() => 0.05);
    const p = plant(s, wild("bell", () => 0.5), -5, -12, 1);
    advance(s, T0 + 12 * HOUR, away);
    expect(p.dry).toBeGreaterThan(8);
    expect(p.health).toBeLessThan(0.5);
    addWater(s, p.x, p.z, 6);
    advance(s, T0 + 18 * HOUR, here);
    expect(p.dry).toBe(0);
    expect(p.health).toBeGreaterThan(0.6);
  });

  it("lets annuals die of long thirst and grows nightcaps on them after days of neglect", () => {
    const s = emptyState(T0, 3);
    s.water = s.water.map(() => 0.02);
    const p = plant(s, wild("bell", () => 0.5), -5, -12, 1);
    advance(s, T0 + 2 * DAY, away);
    expect(alive(p)).toBe(false);
    advance(s, T0 + 3.5 * DAY, away);
    expect(s.plants.some((q) => q.g.sp === "cap" && alive(q))).toBe(true);
  });

  it("opens night bloomers only at night and the noon plate only around noon", () => {
    expect(isOpen("night", 23)).toBe(true);
    expect(isOpen("night", 12)).toBe(false);
    expect(isOpen("noon", 12)).toBe(true);
    expect(isOpen("noon", 18)).toBe(false);
    const s = emptyState(T0, 5);
    wet(s);
    const lamp = plant(s, wild("lantern", () => 0.5), -5, -21, SPECIES.lantern.bloom + 1);
    const noon = Date.UTC(2026, 11, 13, 12, 0, 0);
    s.last = noon - MIN;
    const day = advance(s, noon, here);
    expect(day.some((e) => e.kind === "bloom" && e.id === lamp.id)).toBe(false);
    const night = Date.UTC(2026, 11, 13, 22, 0, 0);
    const late = advance(s, night, here);
    expect(late.some((e) => e.kind === "bloom" && e.id === lamp.id)).toBe(true);
  });

  it("crossbreeds two neighbours in bloom into named hybrids", () => {
    const s = emptyState(Date.UTC(2026, 11, 13, 19, 0, 0), 11);
    wet(s);
    plant(s, wild("bell", () => 0.4), -5, -12, SPECIES.bell.bloom + 0.5);
    const lamp = wild("lantern", () => 0.4);
    lamp.night = 0;
    plant(s, lamp, -4.2, -12.4, SPECIES.lantern.bloom + 0.5);
    for (let d = 1; d <= 3; d++) advance(s, s.born + d * DAY, here);
    const names = new Set(s.loose.map((l) => nameOf(l.g)).concat(s.plants.map((p) => nameOf(p.g))));
    expect([...names].some((n) => n === "Lampbell" || n === "Pipvine")).toBe(true);
    const r = () => rng({ rng: 9 });
    const h = cross(wild("bell", r), wild("plate", r), r);
    expect(h.sp).toBe("bell");
    expect(h.mix).toBe("plate");
    expect(nameOf(h)).toBe("Noonbell");
  });

  it("roots cuttings and germinates dropped seeds only on wet soil", () => {
    const s = emptyState(T0, 8);
    s.water = s.water.map(() => 0.05);
    const g = wild("cane", () => 0.5);
    drop(s, "cutting", g, 4, 0.42, -12);
    drop(s, "seed", wild("bell", () => 0.5), 0, 0.02, -9);
    advance(s, T0 + 3 * HOUR, here);
    expect(s.plants.length).toBe(0);
    wet(s);
    advance(s, T0 + 6 * HOUR, here);
    expect(s.plants.map((p) => p.g.sp)).toEqual(["cane"]);
    expect(s.plants[0].growth).toBeGreaterThan(0.5);
    expect(s.loose.map((l) => l.g.sp)).toEqual(["bell"]);
  });

  it("keeps the old wood from flowering until it has been cared for on seven days", () => {
    const s = emptyState(T0, 13);
    const elder = plant(s, wild("elder", () => 0.5), 0, -17.4, SPECIES.elder.bloom + 5);
    let careAtBloom = 0;
    for (let h = 6; h <= 10 * 24; h += 6) {
      wet(s);
      const bloomed = advance(s, T0 + h * HOUR, here).some((e) => e.kind === "bloom" && e.id === elder.id);
      if (bloomed && !careAtBloom) careAtBloom = s.care.length;
    }
    expect(careAtBloom).toBe(7);
  });

  it("is still changing after weeks and catches up on a long absence quickly", () => {
    const s = sow(T0, 21);
    const stages = () => s.plants.map((p) => `${p.id}:${stageOf(p)}`).join();
    const week = stages();
    const t = performance.now();
    advance(s, T0 + 21 * DAY, away);
    expect(performance.now() - t).toBeLessThan(3000);
    expect(stages()).not.toBe(week);
    const later = encode(s);
    advance(s, T0 + 200 * DAY, away);
    expect(encode(s)).not.toBe(later);
    expect(s.last).toBe(T0 + 200 * DAY);
  });

  it("round-trips through storage and refuses garbage", () => {
    const s = sow(T0, 5);
    advance(s, T0 + 3 * HOUR, here);
    const back = decode(encode(s))!;
    expect(encode(back)).toBe(encode(s));
    expect(decode("{")).toBeNull();
    expect(decode(JSON.stringify({ ...JSON.parse(encode(s)), water: [1] }))).toBeNull();
    expect(SOIL_CELLS.every((c) => c >= 0)).toBe(true);
    expect(cellAt(0, -9)).toBe(-1);
  });

  it("leaves a moss seed only on the roof catwalk, and never lets falling seeds push it out", () => {
    const s = sow(T0, 5);
    const moss = s.loose.find((l) => l.g.sp === "moss")!;
    expect(moss.y).toBe(CATWALK.deck);
    expect(s.plants.some((p) => p.g.sp === "moss")).toBe(false);
    for (let i = 0; i < 40; i++) drop(s, "seed", wild("bell", () => 0.5), -5, 0.42, -12);
    expect(s.loose.filter((l) => l.y > ROOM.wall).map((l) => l.id)).toEqual([moss.id]);
    advance(s, T0 + 12 * DAY, away);
    expect(s.loose.some((l) => l.id === moss.id)).toBe(true);
  });
});
