import { beforeEach, describe, expect, it } from "vitest";
import { clearDraft, offerMasterpiece, readDraft, readMasterpiece, writeDraft, type Draft, type Masterpiece } from "../../src/worlds/arcade/games/jugs/keep";

const work = (score: number): Masterpiece => ({
  v: 1,
  score,
  piece: 2,
  year: 2026,
  placard: { mood: "tall", title: "Up", medium: "Five gallon jugs, tap water and nerve", critic: "Tall." },
  lines: [{ label: "Height 1.00 m", points: score }],
  heightCm: 100,
  jugs: [{ kind: "full", gilded: false, capped: true, fill: 0.9, x: 0, y: -50, angle: 0 }],
});

describe("keeping work", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("keeps the best piece only when it is the record", () => {
    expect(readMasterpiece(localStorage)).toBeUndefined();
    expect(offerMasterpiece(localStorage, work(0), 0)).toBe(false);
    expect(offerMasterpiece(localStorage, work(900), 1200)).toBe(false);
    expect(offerMasterpiece(localStorage, work(1300), 1200)).toBe(true);
    expect(offerMasterpiece(localStorage, work(1100), 1300)).toBe(false);
    expect(offerMasterpiece(localStorage, work(1300), 1300)).toBe(false);
    expect(readMasterpiece(localStorage)).toEqual(work(1300));
  });

  it("holds a piece in progress until it is cleared", () => {
    const draft: Draft = { v: 1, piece: 3, queue: [{ kind: "empty", gilded: false }], forecast: { dir: -1, strength: 4 }, placed: 1, jugs: work(1).jugs };
    writeDraft(sessionStorage, draft);
    expect(readDraft(sessionStorage)).toEqual(draft);
    clearDraft(sessionStorage);
    expect(readDraft(sessionStorage)).toBeUndefined();
  });
});
