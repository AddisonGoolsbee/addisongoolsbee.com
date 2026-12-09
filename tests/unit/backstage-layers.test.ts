import { describe, expect, it } from "vitest";
import { assignDepths, classifyLayer, layerLabel, showsBackface, union, type LayerFacts } from "../../src/features/backstage/layers";

const W = 1440;
const H = 900;

const facts = (over: Partial<LayerFacts>): LayerFacts => ({
  canvas: false,
  painted: { x: 0, y: 0, w: W, h: H },
  pieces: 1,
  images: 0,
  buttons: 0,
  card: false,
  ...over,
});

describe("assignDepths", () => {
  it("spreads visible layers evenly by paint order, frontmost deepest", () => {
    const depths = assignDepths(
      [
        { paintZ: 0, visible: true },
        { paintZ: 2000, visible: true },
        { paintZ: 500, visible: true },
        { paintZ: 0, visible: true },
      ],
      700,
    );
    expect(depths).toEqual([175, 700, 525, 350]);
  });

  it("parks invisible layers with the visible layer just below them", () => {
    const depths = assignDepths(
      [
        { paintZ: 0, visible: true },
        { paintZ: 1000, visible: false },
        { paintZ: 600, visible: true },
        { paintZ: -5, visible: false },
      ],
      600,
    );
    expect(depths).toEqual([300, 600, 600, 0]);
  });

  it("keeps DOM order for equal paint order", () => {
    const depths = assignDepths(
      [
        { paintZ: 0, visible: true },
        { paintZ: 0, visible: true },
        { paintZ: 0, visible: true },
      ],
      300,
    );
    expect(depths).toEqual([100, 200, 300]);
  });

  it("returns zero depth when nothing is visible", () => {
    expect(assignDepths([{ paintZ: 3, visible: false }], 500)).toEqual([0]);
  });
});

describe("classifyLayer", () => {
  it("finds the star curtain, gauzes and drops among full screen layers", () => {
    expect(classifyLayer(facts({ pieces: 540 }), W, H)).toBe("stars");
    expect(classifyLayer(facts({ canvas: true }), W, H)).toBe("gauze");
    expect(classifyLayer(facts({ pieces: 4 }), W, H)).toBe("drop");
  });

  it("hangs short layers at the top as headers even when they hold a logo", () => {
    expect(classifyLayer(facts({ painted: { x: 20, y: 15, w: 1400, h: 50 }, images: 1, buttons: 3 }), W, H)).toBe("header");
  });

  it("cuts out layers with pictures and builds canvas flats for the rest", () => {
    expect(classifyLayer(facts({ painted: { x: 0, y: 100, w: 780, h: 800 }, images: 1 }), W, H)).toBe("cutout");
    expect(classifyLayer(facts({ painted: { x: 648, y: 154, w: 720, h: 592 }, card: true }), W, H)).toBe("flat");
  });

  it("ignores invisible, slivers and specks", () => {
    expect(classifyLayer(facts({ painted: null }), W, H)).toBe("none");
    expect(classifyLayer(facts({ painted: { x: 0, y: 300, w: 4, h: 280 } }), W, H)).toBe("none");
    expect(classifyLayer(facts({ painted: { x: 10, y: 10, w: 30, h: 30 } }), W, H)).toBe("none");
  });

  it("measures only the part on screen", () => {
    expect(classifyLayer(facts({ painted: { x: -2000, y: 0, w: 2010, h: 900 } }), W, H)).toBe("none");
  });

  it("lets only see-through layers show their backs", () => {
    expect(["gauze", "drop", "flat"].every((k) => showsBackface(k as never))).toBe(true);
    expect(["stars", "cutout", "header", "none"].some((k) => showsBackface(k as never))).toBe(false);
  });
});

describe("labels", () => {
  it("stencils each flat from what it holds", () => {
    expect(layerLabel("stars", facts({ pieces: 540 }))).toBe("STARS, 540 OF");
    expect(layerLabel("gauze", facts({ testid: "particles" }))).toBe("DUST, DRIFTING");
    expect(layerLabel("gauze", facts({ testid: "anything-else" }))).toBe("GAUZE");
    expect(layerLabel("cutout", facts({ alt: "Addison" }))).toBe("ADDISON, HANDLE WITH CARE");
    expect(layerLabel("header", facts({ buttons: 3 }))).toBe("NAV");
    expect(layerLabel("flat", facts({ card: true }))).toBe("CARD, MOONLIT");
    expect(layerLabel("flat", facts({}))).toBe("FLAT");
  });

  it("unions painted rects", () => {
    expect(union([])).toBeNull();
    expect(
      union([
        { x: 10, y: 20, w: 10, h: 10 },
        { x: 0, y: 25, w: 5, h: 30 },
      ]),
    ).toEqual({ x: 0, y: 20, w: 20, h: 35 });
  });
});
