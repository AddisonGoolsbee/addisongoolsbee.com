// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTrophyStore, empty, parse, serialize, TROPHY_STORE } from "../../src/trophies/store";
import { TROPHIES, isTrophy } from "../../src/trophies/registry";
import { reachedTenMillion, TEN_MILLION } from "../../src/trophies/gates";
import { EXITS, routed } from "../../src/worlds/galaxy/exits";
import { frameOf } from "../../src/engine/portals";
import { pedestalSpots, spawnFor, PEDESTAL, PORTRAIT_SPAWN, SPAWN, WELL, DOOR } from "../../src/worlds/trophies/layout";
import { widenFov } from "../../src/engine/view";

class Memory {
  data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
  removeItem = (k: string) => void this.data.delete(k);
}

describe("trophy registry", () => {
  it("has unique ids, names and a model loader for each trophy", () => {
    expect(new Set(TROPHIES.map((t) => t.id)).size).toBe(TROPHIES.length);
    expect(new Set(TROPHIES.map((t) => t.name)).size).toBe(TROPHIES.length);
    for (const t of TROPHIES) {
      expect(t.blurb.length).toBeGreaterThan(8);
      expect(t.blurb.length).toBeLessThan(60);
      expect(typeof t.model).toBe("function");
    }
    expect(TROPHIES.map((t) => t.id)).toEqual(expect.arrayContaining(["faster-than-addison", "ten-million"]));
  });

  it("knows its own ids and nothing else", () => {
    expect(isTrophy("ten-million")).toBe(true);
    expect(isTrophy("golden-hand")).toBe(false);
  });
});

describe("trophy store", () => {
  let mem: Memory;
  beforeEach(() => {
    mem = new Memory();
  });

  it("parses only well formed saves and drops repeats", () => {
    expect(parse(null)).toEqual(empty());
    expect(parse("{")).toEqual(empty());
    expect(parse(JSON.stringify({ v: 2, won: [] }))).toEqual(empty());
    expect(parse(JSON.stringify({ v: 1, won: [{ id: "a", at: 1 }, { id: "a", at: 2 }, { id: 3 }, { id: "b", at: "x" }, { id: "c", at: 5, extra: true }] }))).toEqual({
      v: 1,
      won: [
        { id: "a", at: 1 },
        { id: "c", at: 5 },
      ],
    });
    const saved = { v: 1 as const, won: [{ id: "ten-million", at: 9 }] };
    expect(parse(serialize(saved))).toEqual(saved);
  });

  it("awards once, persists to storage and tells listeners", () => {
    const store = createTrophyStore(mem, isTrophy);
    const heard: (string | null)[] = [];
    store.on((id) => heard.push(id));
    expect(store.award("ten-million", 100)).toBe(true);
    expect(store.award("ten-million", 200)).toBe(false);
    expect(store.has("ten-million")).toBe(true);
    expect(store.count()).toBe(1);
    expect(JSON.parse(mem.getItem(TROPHY_STORE)!)).toEqual({ v: 1, won: [{ id: "ten-million", at: 100 }] });
    expect(heard).toEqual(["ten-million"]);
    expect(createTrophyStore(mem, isTrophy).won()).toEqual([{ id: "ten-million", at: 100 }]);
  });

  it("reads through storage so a wipe or another tab shows at once", () => {
    const store = createTrophyStore(mem, isTrophy);
    store.award("faster-than-addison");
    mem.removeItem(TROPHY_STORE);
    expect(store.count()).toBe(0);
    mem.setItem(TROPHY_STORE, serialize({ v: 1, won: [{ id: "last-secret", at: 1 }, { id: "gone", at: 2 }] }));
    expect(store.won().map((w) => w.id)).toEqual(["last-secret"]);
  });

  it("keeps unknown ids in storage when awarding", () => {
    mem.setItem(TROPHY_STORE, serialize({ v: 1, won: [{ id: "future", at: 1 }] }));
    const store = createTrophyStore(mem, isTrophy);
    store.award("every-beacon", 2);
    expect(parse(mem.getItem(TROPHY_STORE)).won.map((w) => w.id)).toEqual(["future", "every-beacon"]);
  });

  it("refuses ids it does not know", () => {
    expect(() => createTrophyStore(mem, isTrophy).award("nope")).toThrow(/nope/);
  });

  it("reset forgets everything and says so", () => {
    const store = createTrophyStore(mem, isTrophy);
    const fn = vi.fn();
    store.award("ten-million");
    store.on(fn);
    store.reset();
    expect(store.count()).toBe(0);
    expect(fn).toHaveBeenCalledWith(null);
  });
});

describe("trophy gates", () => {
  it("ten million is ten million", () => {
    expect(reachedTenMillion(TEN_MILLION - 1)).toBe(false);
    expect(reachedTenMillion(TEN_MILLION)).toBe(true);
  });
});

describe("the ring planet", () => {
  const ring = EXITS.find((x) => x.id === "ring")!;

  beforeEach(() => localStorage.clear());

  it("flies into the projects sphere until the first trophy", () => {
    expect(routed(ring)).toBe(ring);
  });

  it("flies into the trophy room once there is one, from the same spot", async () => {
    const { trophies } = await import("../../src/trophies");
    trophies.award("ten-million");
    const x = routed(ring);
    expect(x.edge).toBe("hall");
    expect(x.route).toBe("/trophies");
    expect(frameOf("hall", "galaxy")).toEqual(frameOf("ring", "galaxy"));
    expect(frameOf("hall-well", "projects")).toEqual(frameOf("ring", "projects"));
    trophies.reset();
    expect(routed(ring)).toBe(ring);
  });
});

describe("trophy room layout", () => {
  it("puts every pedestal inside the room, clear of the well, the door and each other", () => {
    for (let n = 1; n <= 8; n++) {
      const spots = pedestalSpots(n);
      expect(spots).toHaveLength(n);
      for (const s of spots) {
        expect(s.at.length()).toBeCloseTo(PEDESTAL.ring, 5);
        expect(s.at.distanceTo(WELL.at)).toBeGreaterThan(WELL.rim + 0.9);
        expect(Math.abs(s.at.x) > DOOR.width || s.at.z < 0).toBe(true);
      }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) expect(spots[i].at.distanceTo(spots[j].at)).toBeGreaterThan(1.3);
    }
  });

  it("on a phone starts facing two trophies, both inside the view", () => {
    const aspect = 390 / 844;
    expect(spawnFor(aspect)).toBe(PORTRAIT_SPAWN);
    expect(spawnFor(1440 / 900)).toBe(SPAWN);
    const half = Math.atan(Math.tan((widenFov(70, aspect) * Math.PI) / 360) * aspect);
    const { feet, yaw } = PORTRAIT_SPAWN;
    const seen = pedestalSpots(4).filter(({ at }) => {
      const off = Math.atan2(-(at.x - feet.x), -(at.z - feet.z)) - yaw;
      return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < half - 0.08;
    });
    expect(seen).toHaveLength(2);
  });
});
