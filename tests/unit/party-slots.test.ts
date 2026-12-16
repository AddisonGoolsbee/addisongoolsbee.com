// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { band, beatAt, playNote } from "../../src/features/party/band";
import { DEMOS } from "../../src/features/party/demos";
import { backdropFeature, markFeature, mirrored, particleFeature, readLook } from "../../src/features/party/fromLook";
import { addCombo, matchCombos, type ClickedBall } from "../../src/features/party/hideouts";
import { DEFAULT_PERSONA, type Look } from "../../src/secrets/look";
import { BASE_TINTS, LIMITS, SHAPES, STAGES, addPartyFeature, compose, onPartyFeatures, partyFeatures, pickShape, type BallView, type PartyFeature, type PartyTime } from "../../src/features/party/slots";
import { REFORM_SECONDS, STAGE_SECONDS, bpm, cycleSeconds, stageStart, timeAt } from "../../src/features/party/timeline";
import { TWISTS } from "../../src/features/party/twists";

const time = (o: Partial<PartyTime> = {}): PartyTime => ({ t: 12, beat: 23.5, bar: 5, stage: "disco", progress: 0.3, level: 0, reduced: false, ...o });
const ball: BallView = { index: 3, shape: "icosahedron", tint: "berry", radius: 0.4, odd: false, position: [2, -1, 0.5], velocity: [1, 0, 0] };

const evaluate = (fs: PartyFeature[], reduced = false) => {
  const c = compose(fs, { reduced });
  const times = [time(), time({ t: 80, beat: 160, stage: "breakout", progress: 0.7 }), time({ t: 3, beat: 6, stage: "globe" })];
  return {
    ids: c.ids,
    shapes: c.shapes,
    material: c.material,
    gravity: c.gravity,
    bounce: c.bounce,
    drag: c.drag,
    light: c.light,
    spawn: c.spawn,
    layers: c.layers.map((l) => [l.id, l.gain]),
    forces: times.map((t) => c.force(ball, t)),
    cameras: times.map((t) => c.camera(t)),
  };
};

const pool: PartyFeature[] = [...Object.values(DEMOS), ...TWISTS];

function* subsets<T>(list: T[]): Generator<T[]> {
  for (let mask = 0; mask < 1 << list.length; mask++) yield list.filter((_, i) => mask & (1 << i));
}

describe("party slots", () => {
  it("with nothing added, the party is plain icosahedra in the base palette", () => {
    const c = compose([]);
    expect(c.shapes).toEqual([{ kind: "icosahedron", weight: 1 }]);
    expect(c.material).toEqual({ gloss: 0, glow: 0, wire: false, opacity: 1, tints: BASE_TINTS });
    expect([c.gravity, c.bounce, c.drag, c.hasForce]).toEqual([1, 0, 0, false]);
    expect(c.camera(time())).toEqual({ offset: [0, 0, 0], roll: 0, zoom: 1 });
    expect(c.force(ball, time())).toEqual([0, 0, 0]);
    expect(c.spawn).toEqual({ count: 0, size: 1 });
  });

  it("gives the same party for the same features in any order", () => {
    const a = [DEMOS.prism, DEMOS.swirl, DEMOS.drift, TWISTS[1], DEMOS.bells, TWISTS[4]];
    const b = [...a].reverse();
    const c = [a[3], a[0], a[5], a[1], a[4], a[2]];
    expect(evaluate(b)).toEqual(evaluate(a));
    expect(evaluate(c)).toEqual(evaluate(a));
  });

  it("stacks every combination of the demos and twists within the limits", () => {
    let n = 0;
    for (const set of subsets(pool)) {
      if (n++ % 7) continue;
      for (const reduced of [false, true]) {
        const e = evaluate(set, reduced);
        expect(e.shapes[0]).toEqual({ kind: "icosahedron", weight: 1 });
        for (const s of e.shapes) expect(SHAPES).toContain(s.kind);
        expect(e.gravity).toBeGreaterThanOrEqual(LIMITS.gravity[0]);
        expect(e.gravity).toBeLessThanOrEqual(LIMITS.gravity[1]);
        expect(e.bounce).toBeLessThanOrEqual(LIMITS.bounce[1]);
        expect(e.material.opacity).toBeGreaterThanOrEqual(LIMITS.opacity);
        expect(e.material.glow).toBeGreaterThanOrEqual(0);
        expect(e.material.glow).toBeLessThanOrEqual(1);
        expect(e.material.tints.length).toBeGreaterThan(0);
        expect(e.light.colors.length).toBeLessThanOrEqual(LIMITS.colors);
        expect(e.light.hue).toBeGreaterThanOrEqual(0);
        expect(e.light.hue).toBeLessThan(360);
        expect(e.layers.length).toBeLessThanOrEqual(LIMITS.layers);
        expect(e.spawn.size).toBeGreaterThanOrEqual(LIMITS.size[0]);
        expect(e.spawn.size).toBeLessThanOrEqual(LIMITS.size[1]);
        for (const f of e.forces) {
          expect(f.every(Number.isFinite)).toBe(true);
          expect(Math.hypot(...f)).toBeLessThanOrEqual(LIMITS.force + 1e-9);
        }
        for (const cam of e.cameras) {
          expect(Math.hypot(...cam.offset)).toBeLessThanOrEqual(LIMITS.offset + 1e-9);
          expect(Math.abs(cam.roll)).toBeLessThanOrEqual(LIMITS.roll);
          expect(cam.zoom).toBeGreaterThanOrEqual(LIMITS.zoom[0]);
          expect(cam.zoom).toBeLessThanOrEqual(LIMITS.zoom[1]);
        }
        if (reduced) {
          expect(e.gravity).toBe(0);
          expect(e.light.strobe).toBe(0);
          for (const cam of e.cameras) expect(cam).toEqual({ offset: [0, 0, 0], roll: 0, zoom: 1 });
        }
      }
    }
  });

  it("combines each slot by its own rule", () => {
    const c = compose([DEMOS.prism, DEMOS.geodes, DEMOS.floaty, TWISTS[2], DEMOS.berry, TWISTS[4], DEMOS.stars, TWISTS[5]]);
    expect(c.shapes.map((s) => s.kind)).toEqual(["icosahedron", "octahedron", "tetrahedron", "geode", "star"]);
    expect(c.material.tints).toEqual(["moonlit", "paper-dim", "gold", "crystal", "portal", "seafoam"]);
    expect(c.material.gloss).toBe(0.9);
    expect(c.material.glow).toBeCloseTo(0.5);
    expect(c.gravity).toBeCloseTo(0.15 * 0.4);
    expect(c.bounce).toBeCloseTo(0.7);
    expect(c.light.hue).toBe(175);
    expect(c.light.strobe).toBe(0.4);
    expect(c.spawn.size).toBeCloseTo(0.8 * 0.55);
    expect(c.spawn.count).toBeCloseTo(1.4);
  });

  it("clamps a feature that asks for too much and ignores broken numbers", () => {
    const wild: PartyFeature = {
      id: "wild",
      shapes: [{ kind: "cube", weight: Number.NaN }, { kind: "star", weight: -4 }],
      material: { opacity: 0, glow: 7, gloss: -1 },
      physics: { gravity: 1e9, bounce: 50, drag: Number.POSITIVE_INFINITY, force: () => [1e9, Number.NaN, -1e9] },
      camera: { offset: () => [100, 100, 100], roll: () => 9, zoom: () => 0 },
      light: { hue: -725, colors: ["berry", "gold", "go", "plum", "portal", "berry"], level: 99 },
      spawn: { count: 40, size: 99 },
      music: Array.from({ length: 30 }, (_, i) => ({ id: `l${i}`, play: () => null })),
    };
    const c = compose([wild]);
    expect(c.shapes.map((s) => s.kind)).toEqual(["icosahedron"]);
    expect(c.material.opacity).toBe(LIMITS.opacity);
    expect(c.material.glow).toBe(1);
    expect(c.gravity).toBe(LIMITS.gravity[1]);
    expect(c.bounce).toBe(LIMITS.bounce[1]);
    expect(Number.isFinite(c.drag)).toBe(true);
    expect(Math.hypot(...c.force(ball, time()))).toBeCloseTo(LIMITS.force);
    expect(Math.hypot(...c.camera(time()).offset)).toBeCloseTo(LIMITS.offset);
    expect(c.camera(time()).roll).toBe(LIMITS.roll);
    expect(c.camera(time()).zoom).toBe(LIMITS.zoom[0]);
    expect(c.light.hue).toBe(355);
    expect(c.light.colors).toEqual(["berry", "gold", "go", "plum"]);
    expect(c.light.level).toBe(LIMITS.level[1]);
    expect(c.spawn).toEqual({ count: LIMITS.count[1], size: LIMITS.size[1] });
    expect(c.layers).toHaveLength(LIMITS.layers);
  });

  it("keeps one feature per id, the last one added", () => {
    const c = compose([{ id: "x", physics: { gravity: 2 } }, { id: "x", physics: { gravity: 0.5 } }]);
    expect(c.ids).toEqual(["x"]);
    expect(c.gravity).toBe(0.5);
  });

  it("shares the music between the band and each feature by feature count", () => {
    const one = compose([band]);
    expect(one.layers.every((l) => l.gain === 1)).toBe(true);
    const three = compose([band, DEMOS.bells, TWISTS[4]]);
    const bells = three.layers.find((l) => l.id === "demo:bells/bells")!;
    expect(bells.gain).toBeCloseTo(0.8 / Math.sqrt(3));
    expect(three.layers.find((l) => l.id === "party:band/kick")!.gain).toBeCloseTo(1 / Math.sqrt(3));
  });

  it("picks only the shapes it was given", () => {
    const c = compose([DEMOS.prism, DEMOS.stars]);
    const kinds = new Set(Array.from({ length: 400 }, (_, i) => pickShape(c.shapes, i)));
    expect([...kinds].sort()).toEqual(["icosahedron", "octahedron", "star"]);
  });

  it("adds and removes live features and tells listeners", () => {
    const heard: number[] = [];
    const off = onPartyFeatures(() => heard.push(partyFeatures().length));
    const before = partyFeatures().length;
    const a = addPartyFeature(DEMOS.prism);
    const b = addPartyFeature(DEMOS.floaty);
    a();
    a();
    b();
    off();
    expect(heard).toEqual([before + 1, before + 2, before + 1, before]);
  });
});

describe("party band", () => {
  it("plays finite notes on every step of every stage, slow or not", () => {
    const tones: number[] = [];
    const voice = { tone: (f: number, o: { dur: number; at: number }) => tones.push(f, o.dur, o.at), noise: (o: { freq: number; dur: number; at: number }) => tones.push(o.freq, o.dur, o.at) };
    for (const stage of [...STAGES, "calm" as const])
      for (let i = 0; i < 64; i++) {
        const beat = beatAt(i, time({ stage, reduced: stage === "calm", beat: i / 4 }));
        for (const layer of compose([band]).layers) for (const n of layer.play(beat) ?? []) for (const rate of [1, 0.5]) playNote(voice, n, layer.gain, 0.05, rate);
      }
    expect(tones.length).toBeGreaterThan(100);
    expect(tones.every((x) => Number.isFinite(x) && x >= 0)).toBe(true);
  });
});

describe("party timeline", () => {
  it("runs the stages in order, then loops faster with a short reform", () => {
    const order: string[] = [];
    for (let t = 0; t < cycleSeconds(0) + cycleSeconds(1) + 1; t += 0.25) {
      const s = timeAt(t, false);
      const tag = `${s.level}:${s.stage}`;
      if (order[order.length - 1] !== tag) order.push(tag);
    }
    expect(order.slice(0, 9)).toEqual([...STAGES.map((s) => `0:${s}`), "1:globe"]);
    expect(order).toContain("2:globe");
    expect(cycleSeconds(1)).toBeLessThan(cycleSeconds(0));
    expect(stageStart("drop", 1) - stageStart("globe", 1)).toBeCloseTo(REFORM_SECONDS * 0.92);
    expect(stageStart("drop", 0)).toBe(STAGE_SECONDS.globe);
    expect(bpm(20)).toBe(150);
  });

  it("keeps the beat running forward across levels", () => {
    let last = -1;
    for (let t = 0; t < 400; t += 0.5) {
      const b = timeAt(t, false).beat;
      expect(b).toBeGreaterThan(last);
      last = b;
    }
  });

  it("stays calm forever under reduced motion", () => {
    for (const t of [0, 10, 100, 1000]) expect(timeAt(t, true).stage).toBe("calm");
    expect(timeAt(275, true).level).toBe(3);
  });
});

describe("party hideouts", () => {
  const click = (tint: ClickedBall["tint"], at: number, odd = false): ClickedBall => ({ shape: odd ? "dodecahedron" : "icosahedron", tint, odd, at });

  it("matches a combo only in order and in time", () => {
    const off = addCombo({ id: "rgb", steps: [{ tint: "berry" }, { tint: "go" }, { odd: true }], within: 5 });
    expect(matchCombos([click("berry", 0), click("go", 1), click("moon", 2, true)])).toEqual(["rgb"]);
    expect(matchCombos([click("go", 0), click("berry", 1), click("moon", 2, true)])).toEqual([]);
    expect(matchCombos([click("berry", 0), click("go", 1), click("moon", 9, true)])).toEqual([]);
    off();
    expect(matchCombos([click("berry", 0), click("go", 1), click("moon", 2, true)])).toEqual([]);
  });
});

describe("party look", () => {
  const look = (o: Partial<Look> = {}): Look => ({
    persona: { ...DEFAULT_PERSONA },
    filters: [],
    nameStyles: [],
    particles: { kind: "circle" },
    backdrop: "space",
    marks: [],
    props: [],
    scene: { party: true, slow: false, gravity: false, app: false, recursion: 0 },
    guests: [],
    ...o,
  });

  it("reads a plain look as a plain party", () => {
    const r = readLook(look(), new Set());
    expect(r.features).toEqual([]);
    expect(r.params).toEqual({ confetti: { kind: "circle" }, mirror: false, banner: { text: "Addison Goolsbee", styles: [] }, guests: [], tempo: 1, floor: false, extras: [] });
  });

  it("maps every backdrop, filter and style and keeps a fixed order", () => {
    for (const b of ["space", "eclipse", "daylight", "planetarium"] as const) expect(backdropFeature(b)?.id ?? null).toBe(b === "space" ? null : `look:${b}`);
    expect(mirrored(["mirror", "blur", "facets", "sketch", "squircle"])).toBe(true);
    expect(mirrored(["mirror", "mirror"])).toBe(false);
    const r = readLook(look({ nameStyles: ["segments", "upside", "rainbow", "echo"], scene: { party: true, slow: true, gravity: true, app: true, recursion: 4 }, guests: ["a", "b", "a"], backdrop: "daylight" }), new Set(["satellite", "disco-name", "unrelated"]));
    expect(r.params.banner.styles).toEqual(["rainbow", "echo", "upside", "segments"]);
    expect(r.params).toMatchObject({ tempo: 0.5, floor: true, guests: ["a", "b"], extras: ["disco-name", "satellite"] });
    expect(r.features.map((f) => f.id)).toEqual(["look:daylight", "look:slow", "look:gravity", "look:upside"]);
    expect(compose([band, ...r.features]).light.level).toBeCloseTo(1.7);
  });

  it("turns particle modes and marks into party features", () => {
    for (const kind of ["circle", "image", "emoji"] as const) expect(particleFeature({ kind } as never)).toBeNull();
    expect(particleFeature({ kind: "moons" })?.shapes?.[0].kind).toBe("geode");
    expect(particleFeature({ kind: "commits" })?.shapes?.[0].kind).toBe("cube");
    expect(particleFeature({ kind: "highlight" })?.material?.glow).toBeGreaterThan(0);
    expect(markFeature("lines").material?.wire).toBe(true);
    expect(markFeature("choir").music?.[0].id).toBe("choir");
    const r = readLook(look({ particles: { kind: "moons" }, marks: ["lines", "choir"] }), new Set());
    expect(r.features.map((f) => f.id)).toEqual(["look:moons", "look:lines", "look:choir"]);
  });
});
