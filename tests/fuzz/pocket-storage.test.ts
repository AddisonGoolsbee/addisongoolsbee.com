// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createPocket, type PocketStorage } from "../../src/pocket/core";
import { pair } from "../../src/pocket/rules";
import { STORE_KEY } from "../../src/pocket/store";
import { rng, SEEDS, seedList } from "./kit/driver";

class Memory implements PocketStorage {
  data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
}

const ITEMS = ["moon-dust", "rock", "feather", "watch", "chart-left", "chart-right", "key", "shell"];
const USES = pair("chart-left", "chart-right", { makes: "chart", delay: 0 });
const PLACES = ["home", "moon", "vault", "galaxy", "station", "lab", "arcade"];

type Op = { kind: "give" | "take" | "hold" | "pair" | "enter" | "at" | "use" | "reload" | "tab" | "event"; a?: string; b?: string };

const opsFor = (seed: number, n: number): Op[] => {
  const r = rng(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  return Array.from({ length: n }, () => {
    const kind = pick<Op["kind"]>(["give", "give", "take", "hold", "pair", "enter", "at", "use", "reload", "reload", "event"]);
    return { kind, a: pick(kind === "enter" || kind === "at" ? PLACES : ITEMS), b: pick(ITEMS) };
  });
};

const open = (storage: Memory) => {
  const p = createPocket(storage);
  p.register({ items: [...ITEMS, "chart"].map((id) => ({ id, name: id }) as never), uses: USES });
  return p;
};

const usePair = (p: ReturnType<typeof open>, id: string) => {
  p.hold(id);
  p.use();
  vi.runAllTimers();
};

function play(seed: number, ops: Op[], tabs = false) {
  const storage = new Memory();
  let p = open(storage);
  let other = tabs ? open(storage) : null;
  let seen = new Set<string>();
  for (const [i, op] of ops.entries()) {
    if (op.kind === "give") p.give(op.a!);
    if (op.kind === "take") p.take(op.a!);
    if (op.kind === "hold") p.hold(op.a!);
    if (op.kind === "pair") usePair(p, op.a!);
    if (op.kind === "enter") p.enter(op.a!);
    if (op.kind === "at") p.at(op.a!, true);
    if (op.kind === "use") p.use();
    if (op.kind === "reload") p = open(storage);
    if (op.kind === "event") p.reload(storage.getItem(STORE_KEY));
    if (op.kind === "tab" && other) {
      other.give(op.a!);
      p.reload(storage.getItem(STORE_KEY));
    }
    const now = new Set(p.discovered());
    const fromDisk = new Set(open(storage).discovered());
    const lost = [...seen].filter((x) => !now.has(x) || !fromDisk.has(x));
    if (lost.length) return { seed, step: i, op, lost };
    seen = now;
    if (tabs && i % 3 === 0) other = other ?? open(storage);
  }
  return null;
}

function twoTabs(seed: number, ops: Op[]) {
  const storage = new Memory();
  const tabs = [open(storage), open(storage)];
  const r = rng(seed ^ 0x5eed);
  const ever = new Set<string>();
  for (const [i, op] of ops.entries()) {
    const t = tabs[r() < 0.5 ? 0 : 1];
    const took = op.kind === "take" && t.take(op.a!);
    if (op.kind === "give") t.give(op.a!);
    if (op.kind === "hold") t.hold(op.a!);
    if (op.kind === "pair") usePair(t, op.a!);
    if (op.kind === "event") for (const x of tabs) x.reload(storage.getItem(STORE_KEY));
    for (const x of tabs) x.discovered().forEach((id) => ever.add(id));
    const disk = open(storage);
    const lost = [...ever].filter((id) => !disk.found(id));
    if (lost.length) return { seed, step: i, op, lost };
    if (took && disk.has(op.a!)) return { seed, step: i, op, resurrected: op.a };
  }
  return null;
}

describe("pocket storage", () => {
  beforeAll(() => void vi.useFakeTimers());
  afterAll(() => void vi.useRealTimers());

  it("two tabs that never hear each other keep every find either made, and a take in one is not undone by the other", () => {
    const bad = seedList(907, SEEDS || 40).map((s) => twoTabs(s, opsFor(s, 200))).filter(Boolean);
    expect(bad).toEqual([]);
  });

  it("never loses a find across gives, takes, paired uses, holds, uses, place changes, storage events and reloads", () => {
    const bad = seedList(901, SEEDS || 40).map((s) => play(s, opsFor(s, 200))).filter(Boolean);
    expect(bad).toEqual([]);
  });

  it("keeps every find when the saved pocket is read back after a reload", () => {
    const storage = new Memory();
    const p = open(storage);
    for (const id of ITEMS) p.give(id);
    usePair(p, "chart-left");
    p.take("rock");
    const again = open(storage);
    expect(new Set(again.discovered())).toEqual(new Set(p.discovered()));
    expect(again.items().sort()).toEqual(p.items().sort());
  });

  it("loses everything only through the one full wipe", () => {
    const storage = new Memory();
    const p = open(storage);
    for (const id of ITEMS) p.give(id);
    expect(open(storage).count()).toBe(ITEMS.length);
    p.reset();
    expect(p.count()).toBe(0);
    expect(open(storage).count()).toBe(0);
  });

  it("F3: a find made in one tab survives a find made in a second tab opened earlier", () => {
    const storage = new Memory();
    const first = open(storage);
    first.give("moon-dust");
    const second = open(storage);
    first.give("feather");
    second.give("watch");
    first.reload(storage.getItem(STORE_KEY));
    expect(first.discovered().sort()).toEqual(["feather", "moon-dust", "watch"]);
  });
});
