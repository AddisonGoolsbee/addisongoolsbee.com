// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { apply, emptyLooks, PROP_ORDER, PROP_SLOT, resolve, type Move } from "../../src/secrets/look";

const on = (moves: Move[], looks = emptyLooks()) => apply(looks, moves, true);
const props = (looks: ReturnType<typeof emptyLooks>) => resolve(looks, { party: false, recursion: 0, guests: [] }).props;

describe("portrait extras", () => {
  it("wear one hat at a time: a new hat replaces the old one", () => {
    const hat = on([{ channel: "props", id: "hat" }]);
    expect(props(hat)).toEqual(["hat"]);
    expect(props(on([{ channel: "props", id: "cap" }], hat))).toEqual(["cap"]);
    expect(props(on([{ channel: "props", id: "hat" }], on([{ channel: "props", id: "cap" }], hat)))).toEqual(["hat"]);
  });

  it("put at most one thing on the face, and a hat does not take it off", () => {
    const face = on([{ channel: "props", id: "brows" }, { channel: "props", id: "shades" }]);
    expect(props(face)).toEqual(["shades"]);
    expect(props(on([{ channel: "props", id: "hat" }], face))).toEqual(["hat", "shades"]);
  });

  it("never holds two extras from one slot however they are said", () => {
    let looks = emptyLooks();
    for (let i = 0; i < 200; i++) {
      const id = PROP_ORDER[(i * 7 + (i >> 2)) % PROP_ORDER.length];
      looks = apply(looks, [{ channel: "props", id }], i % 3 !== 0);
      const slots = props(looks).map((p) => PROP_SLOT[p]);
      expect(new Set(slots).size).toBe(slots.length);
    }
  });
});
