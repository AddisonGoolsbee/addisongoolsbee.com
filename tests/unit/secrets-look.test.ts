// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { apply, clearLooks, DEFAULT_PERSONA, forgetGuests, look, setLooks, emptyLooks, isClean, isOn, parseLooks, resolve, toggle, type Move } from "../../src/secrets/look";
import { nameCss, portraitCss } from "../../src/secrets/render";

const extra = { party: false, recursion: 0, guests: [] };
const blur: Move = { channel: "filter", id: "blur" };
const mirror: Move = { channel: "filter", id: "mirror" };
const mask: Move = { channel: "persona", id: "mask", data: { name: "Masked", blurb: "hidden" } };
const lunch: Move = { channel: "persona", id: "lunch", data: { name: "Lunch", portrait: "/images/sandwich.webp" } };
const emoji: Move = { channel: "particles", id: "emoji", data: { kind: "emoji", emoji: "x" } };
const moons: Move = { channel: "particles", id: "moons", data: { kind: "moons" } };

describe("resolve", () => {
  it("is the plain site with nothing on", () => {
    const l = resolve(emptyLooks(), extra);
    expect(l.persona).toEqual(DEFAULT_PERSONA);
    expect(l.filters).toEqual([]);
    expect(l.particles).toEqual({ kind: "circle" });
    expect(l.backdrop).toBe("space");
    expect(isClean(emptyLooks())).toBe(true);
  });

  it("stacks personas field by field, newest on top", () => {
    const looks = apply(apply(emptyLooks(), [lunch], true), [mask], true);
    const p = resolve(looks, extra).persona;
    expect(p.id).toBe("mask");
    expect(p.name).toBe("Masked");
    expect(p.portrait).toBe("/images/sandwich.webp");
    expect(p.resume).toBe(DEFAULT_PERSONA.resume);
  });

  it("keeps filters in a fixed order whatever order they were said in", () => {
    const looks = apply(apply(emptyLooks(), [blur], true), [mirror], true);
    expect(resolve(looks, extra).filters).toEqual(["mirror", "blur"]);
    expect(portraitCss(resolve(looks, extra).filters)).toMatchObject({ scale: "-1 1", filter: "blur(8px)" });
  });

  it("lets exactly one particle mode win, the newest", () => {
    const looks = apply(apply(emptyLooks(), [emoji], true), [moons], true);
    expect(resolve(looks, extra).particles).toEqual({ kind: "moons" });
    expect(resolve(apply(looks, [moons], false), extra).particles).toEqual({ kind: "emoji", emoji: "x" });
  });

  it("styles the name per channel", () => {
    expect(nameCss(["upside"])).toEqual({ rotate: "180deg" });
    expect(nameCss([])).toEqual({});
  });
});

describe("toggle", () => {
  it("turns a word on, then off", () => {
    const on = toggle(emptyLooks(), [mask, blur]);
    expect(isOn(on, [mask, blur])).toBe(true);
    const off = toggle(on, [mask, blur]);
    expect(isClean(off)).toBe(true);
  });

  it("brings a buried persona back to the top instead of removing it", () => {
    const looks = toggle(toggle(emptyLooks(), [mask]), [lunch]);
    expect(isOn(looks, [mask])).toBe(false);
    const back = toggle(looks, [mask]);
    expect(resolve(back, extra).persona.id).toBe("mask");
    expect(back.persona.map((e) => e.id)).toEqual(["lunch", "mask"]);
  });

  it("composes words that share no channel", () => {
    const looks = toggle(toggle(emptyLooks(), [blur]), [mirror]);
    expect(isOn(looks, [blur])).toBe(true);
    expect(isOn(looks, [mirror])).toBe(true);
  });
});

describe("parseLooks", () => {
  it("drops junk and unknown versions", () => {
    expect(parseLooks("{")).toEqual(emptyLooks());
    expect(parseLooks(JSON.stringify({ v: 2, filter: ["blur"] }))).toEqual(emptyLooks());
    expect(parseLooks(JSON.stringify({ v: 1, filter: ["blur", "mirror", "nope"] })).filter).toEqual(["mirror", "blur"]);
  });
});

describe("guests", () => {
  it("are the portraits of every persona met, minus the one on stage", () => {
    forgetGuests();
    setLooks(apply(emptyLooks(), [{ channel: "persona", id: "a", data: { portrait: "/a.webp" } }, { channel: "persona", id: "n", data: { name: "N" } }], true));
    setLooks(apply(emptyLooks(), [{ channel: "persona", id: "b", data: { portrait: "/b.webp" } }], true));
    expect(look().guests).toEqual(["/a.webp"]);
    clearLooks();
    expect(look().guests).toEqual(["/a.webp", "/b.webp"]);
    forgetGuests();
    expect(look().guests).toEqual([]);
  });
});
