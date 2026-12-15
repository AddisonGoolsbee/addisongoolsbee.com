import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPocket, type PocketStorage } from "../../src/pocket/core";
import { parse, STORE_KEY } from "../../src/pocket/store";

const memory = (initial?: string): PocketStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(STORE_KEY, initial);
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

describe("pocket store", () => {
  it("starts empty from nothing, garbage, a wrong version or a wrong shape", () => {
    for (const raw of [null, "", "{", "null", "[]", '"x"', '{"v":2,"items":[],"found":[]}', '{"v":1,"items":"a","found":[]}']) {
      expect(parse(raw)).toEqual({ v: 1, items: [], found: [], held: null });
    }
  });

  it("dedupes, counts owned items as found and drops a held item that is not owned", () => {
    expect(parse('{"v":1,"items":["a","a","b"],"found":["c"],"held":"z"}')).toEqual({
      v: 1,
      items: ["a", "b"],
      found: ["c", "a", "b"],
      held: null,
    });
    expect(parse('{"v":1,"items":["a"],"found":[],"held":"a"}').held).toBe("a");
  });

  it("remembers a thing knocked out of hiding until it is picked up, and writes nothing extra otherwise", () => {
    const storage = memory();
    const one = createPocket(storage);
    one.give("lint");
    expect(storage.data.get(STORE_KEY)).not.toContain("dropped");
    one.drop("service-bell");
    one.drop("service-bell");
    expect(one.count()).toBe(1);
    const two = createPocket(storage);
    expect(two.dropped("service-bell")).toBe(true);
    two.give("token");
    expect(createPocket(storage).dropped("service-bell")).toBe(true);
    two.give("service-bell");
    expect(createPocket(storage).dropped("service-bell")).toBe(false);
    expect(storage.data.get(STORE_KEY)).not.toContain("dropped");
    expect(parse('{"v":1,"items":[],"found":["a"],"dropped":["a","b","b",3]}').dropped).toBeUndefined();
    expect(parse('{"v":1,"items":[],"found":["a"],"dropped":["a","b","b"]}').dropped).toEqual(["b"]);
  });

  it("persists gives, takes and holds, and a second pocket reads them back", () => {
    const storage = memory();
    const one = createPocket(storage);
    expect(one.give("lint")).toBe(true);
    expect(one.give("lint")).toBe(false);
    one.give("token");
    one.hold("token");
    one.take("lint");
    const two = createPocket(storage);
    expect(two.items()).toEqual(["token"]);
    expect(two.held()).toBe("token");
    expect(two.discovered()).toEqual(["lint", "token"]);
    expect(two.count()).toBe(2);
  });

  it("survives a cleared store by reloading empty", () => {
    const storage = memory();
    const p = createPocket(storage);
    p.give("lint");
    const changes = vi.fn();
    p.on("change", changes);
    p.reload(null);
    expect(p.items()).toEqual([]);
    expect(p.count()).toBe(0);
    expect(changes).toHaveBeenCalled();
    p.give("lint");
    expect(JSON.parse(storage.data.get(STORE_KEY)!)).toMatchObject({ v: 1, items: ["lint"] });
  });

  it("emits discover only the first time and counts re-finds as gives", () => {
    const p = createPocket(memory());
    const discovers: string[] = [];
    const gives: boolean[] = [];
    p.on("discover", (d) => discovers.push(d.id));
    p.on("give", (d) => gives.push(d.fresh));
    p.give("feather");
    p.take("feather");
    p.give("feather");
    expect(discovers).toEqual(["feather"]);
    expect(gives).toEqual([true, false]);
  });

  it("will not hold what it does not have, and taking the held item empties the hand", () => {
    const p = createPocket(memory());
    p.hold("ghost");
    expect(p.held()).toBeNull();
    p.give("watch");
    p.hold("watch");
    expect(p.held()).toBe("watch");
    p.take("watch");
    expect(p.held()).toBeNull();
  });

  it("unsubscribes listeners", () => {
    const p = createPocket(memory());
    const fn = vi.fn();
    const off = p.on("give", fn);
    off();
    p.give("a");
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("pocket uses", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("does nothing until the held item is used, then fires once after its delay", () => {
    const p = createPocket(memory());
    p.register({ uses: [{ item: "token", place: "station:vending", makes: "ice", delay: 300 }] });
    const handler = vi.fn();
    p.onUse("token", handler);
    p.give("token");
    p.hold("token");
    p.enter("station");
    p.at("station:vending", true);
    vi.runAllTimers();
    expect(handler).not.toHaveBeenCalled();
    expect(p.use(true)).toBe(true);
    expect(p.use(true)).toBe(false);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(p.has("ice")).toBe(false);
    vi.advanceTimersByTime(300);
    expect(p.has("ice")).toBe(true);
    expect(p.has("token")).toBe(false);
    expect(p.held()).toBeNull();
    expect(p.use(true)).toBe(false);
  });

  it("uses world rules only on a bare use, and forgets places on leaving a world", () => {
    const p = createPocket(memory());
    p.register({ uses: [{ item: "comet", world: "projects", makes: "comet-tail", delay: 0 }] });
    p.give("comet");
    p.hold("comet");
    p.at("moon:crater", true);
    p.enter("projects");
    expect(p.use(true)).toBe(false);
    expect(p.use()).toBe(true);
    vi.runAllTimers();
    expect(p.items()).toEqual(["comet-tail"]);
  });

  it("prefers the most specific rule and needs the with item", () => {
    const p = createPocket(memory());
    p.register({
      uses: [
        { item: "s", world: "projects", hint: "not here" },
        { item: "s", world: "projects", place: "gap", with: "chart", unlock: "big", delay: 0 },
      ],
    });
    const hints: string[] = [];
    p.on("hint", (h) => hints.push(h.text));
    p.give("s");
    p.hold("s");
    p.enter("projects");
    p.use();
    vi.runAllTimers();
    p.at("gap", true);
    expect(p.use(true)).toBe(false);
    p.give("chart");
    p.use(true);
    vi.runAllTimers();
    expect(p.found("big")).toBe(true);
    expect(p.has("s")).toBe(false);
    expect(hints).toEqual(["not here"]);
  });

  it("gives a hint once per use and keeps the item", () => {
    const p = createPocket(memory());
    p.register({ uses: [{ item: "ice", world: "moon", hint: "nervous", delay: 0 }] });
    const hints = vi.fn();
    p.on("hint", hints);
    p.give("ice");
    p.hold("ice");
    p.enter("moon");
    p.give("other");
    vi.runAllTimers();
    expect(hints).not.toHaveBeenCalled();
    p.use();
    vi.runAllTimers();
    expect(hints).toHaveBeenCalledTimes(1);
    expect(p.has("ice")).toBe(true);
  });

  it("does nothing if the held item is put away before the delay ends", () => {
    const p = createPocket(memory());
    p.register({ uses: [{ item: "watch", place: "door", makes: "running", delay: 500 }] });
    p.give("watch");
    p.hold("watch");
    p.at("door", true);
    p.use(true);
    p.hold(null);
    vi.advanceTimersByTime(500);
    expect(p.has("running")).toBe(false);
    expect(p.has("watch")).toBe(true);
  });
});

describe("pocket places", () => {
  it("ignores a registered place reported from another world", () => {
    const p = createPocket(memory());
    p.register({ places: [{ id: "station:vending", world: "station" }] });
    const seen = vi.fn();
    p.on("place", seen);
    p.enter("moon");
    p.at("station:vending", true);
    expect(seen).not.toHaveBeenCalled();
    p.enter("station");
    p.at("station:vending", true);
    expect(seen).toHaveBeenCalledWith({ id: "station:vending", here: true });
  });
});
