// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ADDONS, addonsFor } from "../../src/features/party/addons";
import { readLook } from "../../src/features/party/fromLook";
import { createRally } from "../../src/features/party/hideouts";
import { compose, STAGES, type PartyTime } from "../../src/features/party/slots";
import { beatPulse, timeAt } from "../../src/features/party/timeline";
import { DEFAULT_PERSONA, type Look } from "../../src/secrets/look";

const root = resolve(__dirname, "../..");
const NEVER = ["src/utils/secrets.ts", "src/utils/cryptography.ts", "src/features/party/addons.ts"];
const sources = (dir: string): string[] =>
  readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    if (statSync(join(root, path)).isDirectory()) return name === "previousVersions" ? [] : sources(path);
    return /\.tsx?$/.test(name) && !NEVER.includes(path) ? [readFileSync(join(root, path), "utf8")] : [];
  });

const plain: Look = {
  persona: { ...DEFAULT_PERSONA },
  filters: [],
  nameStyles: [],
  particles: { kind: "circle" },
  backdrop: "space",
  marks: [],
  props: [],
  scene: { party: true, slow: false, gravity: false, app: false, recursion: 0 },
  guests: [],
};

describe("party pulse", () => {
  it("never pulses while the spheres hold together at the start", () => {
    for (let t = 0; t < 22; t += 0.05) {
      const time = timeAt(t, false);
      if (time.stage === "globe" || time.stage === "drop") expect(beatPulse(time), `${time.stage} ${t}`).toBe(0);
    }
    const reform = timeAt(timeAt(0, false).t, false);
    expect(beatPulse({ ...reform, stage: "globe", level: 2, beat: 40 })).toBe(0);
    expect(beatPulse({ ...reform, stage: "disco", beat: 40, reduced: true })).toBe(0);
  });

  it("pulses on the beat once the dancing starts", () => {
    const at = (stage: PartyTime["stage"], beat: number): PartyTime => ({ t: 30, beat, bar: 0, stage, progress: 0.5, level: 0, reduced: false });
    for (const stage of STAGES.slice(2)) {
      expect(beatPulse(at(stage, 12))).toBe(1);
      expect(beatPulse(at(stage, 12.5))).toBeLessThan(0.1);
    }
  });
});

describe("party header rally", () => {
  it("counts three bounces on the head after a kick", () => {
    const r = createRally();
    expect([r.touch(true), r.touch(true), r.touch(true)]).toEqual([false, false, false]);
    r.kick();
    expect([r.touch(true), r.touch(true), r.touch(true)]).toEqual([false, false, true]);
    expect(r.touch(true)).toBe(false);
  });

  it("starts over when the ball touches anything but the head", () => {
    const r = createRally();
    r.kick();
    r.touch(true);
    r.touch(true);
    expect(r.touch(false)).toBe(false);
    expect(r.touch(true)).toBe(false);
    r.kick();
    r.touch(true);
    r.kick();
    r.touch(true);
    expect(r.touch(true)).toBe(true);
  });
});

describe("party add-ons", () => {
  it("keys every add-on to a find that exists elsewhere on the site", () => {
    const text = sources("src").join("\n");
    expect(Object.keys(ADDONS).length).toBeGreaterThanOrEqual(3);
    for (const find of Object.keys(ADDONS)) expect(text.includes(`id: "${find}"`), find).toBe(true);
    expect(new Set(Object.values(ADDONS).map((f) => f.id)).size).toBe(Object.keys(ADDONS).length);
  });

  it("adds each part only once its find is in the pocket", () => {
    expect(addonsFor(new Set())).toEqual([]);
    expect(readLook(plain, new Set(["unrelated"])).features).toEqual([]);
    const all = readLook(plain, new Set(Object.keys(ADDONS))).features.map((f) => f.id);
    expect(all.sort()).toEqual(Object.values(ADDONS).map((f) => f.id).sort());
    const c = compose(readLook(plain, new Set(["easter-egg", "token", "watch", "feather"])).features);
    expect(c.shapes.map((s) => s.kind)).toEqual(["icosahedron", "egg", "token"]);
    expect(c.layers.map((l) => l.id)).toContain("party:addon:tick/tick");
    expect(c.gravity).toBeCloseTo(0.7);
    expect(c.material.tints.length).toBeGreaterThan(4);
  });
});

describe("party news", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("says something new was added when an add-on find lands, and not for other finds", async () => {
    vi.useFakeTimers();
    const { message } = await import("../../src/utils/message");
    const { pocket } = await import("../../src/pocket");
    const { NEWS, NEWS_DELAY } = await import("../../src/features/party/news");
    pocket.register({ items: [{ id: "party-news-dud", name: "Dud", blurb: "", model: "lint" }] });
    pocket.give("party-news-dud");
    vi.advanceTimersByTime(NEWS_DELAY + 10);
    expect(message()).not.toBe(NEWS);
    pocket.emit("discover", { id: "watch", kind: "item", count: 1 });
    vi.advanceTimersByTime(NEWS_DELAY - 100);
    expect(message()).not.toBe(NEWS);
    vi.advanceTimersByTime(200);
    expect(message()).toBe(NEWS);
  });
});
