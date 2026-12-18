import { describe, expect, it } from "vitest";
import { eventTris, POT, sectionTris, SECTION, tipStart, tipTris, toMesh } from "../../src/features/plant/mesh";
import { FLOWER_AT, FULL_GROWN, heightAt, leafY, leavesAt, setBand, stemAt } from "../../src/features/plant/model";
import { BEHIND, EDGE_GAP, plantBoxes, plantFit, plantSpot, potRight, reach } from "../../src/features/plant/spot";
import { cardBox, portraitBox } from "../../src/features/space/layout";

const BOTTOM = 32;
const CORNER = 64;
const SIZES = [
  [360, 800], [375, 667], [390, 844], [414, 896], [430, 932], [768, 1024], [820, 1180], [1024, 768], [1024, 1366],
  [1180, 820], [1280, 720], [1280, 800], [1366, 768], [1440, 900], [1536, 864], [1680, 1050], [1920, 1080], [2560, 1440],
] as const;
const COUNTS = [25, 100, 2000, 100_000, FLOWER_AT, FULL_GROWN];

function parts(n: number) {
  const h = heightAt(n);
  const cut = tipStart(h);
  const out = [tipTris(cut, leavesAt(n), h, new Map(), 0, n >= FLOWER_AT ? { grow: 1, open: 1 } : null)];
  for (let j = 0; j * SECTION < cut; j++) out.push(sectionTris(j, cut, leavesAt(n), h));
  return out;
}

const drawn = new Map<number, { left: number; right: number; bands: Map<number, { left: number; right: number }> }>();
function drawnX(n: number) {
  const known = drawn.get(n);
  if (known) return known;
  let left = Infinity;
  let right = -Infinity;
  const bands = new Map<number, { left: number; right: number }>();
  for (const t of parts(n)) {
    const p = toMesh(t).positions;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i];
      left = Math.min(left, x);
      right = Math.max(right, x);
      const band = Math.floor(Math.max(0, p[i + 1]) / 40);
      const b = bands.get(band) ?? { left: Infinity, right: -Infinity };
      b.left = Math.min(b.left, x);
      b.right = Math.max(b.right, x);
      bands.set(band, b);
    }
  }
  const out = { left, right, bands };
  drawn.set(n, out);
  return out;
}

describe("plant spot", () => {
  it("grows the stem straight up out of the middle of the pot", () => {
    for (let y = 0; y <= heightAt(FULL_GROWN); y += 37) expect(stemAt(y)).toEqual([0, y, 0]);
    for (const n of COUNTS)
      for (const t of parts(n))
        for (const hit of t.hits.filter((h) => h.part === "stem")) for (const p of hit.pts) expect([p[0], p[2]], `${n}`).toEqual([0, 0]);
  });

  const INK = 4;
  const card = (vw: number, vh: number) => cardBox(vw, vh, portraitBox(vw, vh));
  const spotAt = (vw: number, vh: number, corner = 0) => plantSpot(vw, vh, BOTTOM + corner, card(vw, vh));

  it("scales the whole plant by one number that only the screen size sets", () => {
    for (const [vw, vh] of SIZES) {
      const fit = plantFit(vw, vh);
      for (const corner of [0, CORNER]) expect(spotAt(vw, vh, corner).fit).toBe(fit);
    }
    const sorted = [...SIZES].sort((a, b) => a[0] * a[1] - b[0] * b[1]);
    for (let i = 1; i < sorted.length; i++) expect(plantFit(sorted[i][0], sorted[i][1])).toBeGreaterThanOrEqual(plantFit(sorted[i - 1][0], sorted[i - 1][1]));
    expect(plantFit(1440, 900)).toBeCloseTo(1, 1);
    expect(plantFit(390, 844)).toBeGreaterThan(0.45);
  });

  it("keeps the pot flush in the bottom right corner a small gap in from the edge, standing on the corner entrance when there is one", () => {
    for (const [vw, vh] of SIZES)
      for (const corner of [0, CORNER]) {
        const spot = spotAt(vw, vh, corner);
        expect(spot.right).toBe(potRight(spot.fit));
        expect(spot.right - POT.rim * spot.fit).toBeLessThanOrEqual(EDGE_GAP + 4 + 3 * spot.fit + 1e-9);
        expect(spot.bottom - POT.depth * spot.fit).toBeCloseTo(BOTTOM + corner - POT.depth);
      }
  });

  it("keeps every leaf, branch and flower on screen at every size and every height", () => {
    setBand(null);
    for (const n of COUNTS) {
      const { left, right } = drawnX(n);
      for (const [vw, vh] of SIZES) {
        const spot = spotAt(vw, vh);
        const at = `${vw}x${vh} ${n} claps`;
        const x = vw - spot.right;
        expect(x + right * spot.fit, `${at} right`).toBeLessThanOrEqual(vw - EDGE_GAP);
        expect(x + left * spot.fit, `${at} left`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it(`tips the leaves level with the card up so they reach at most ${BEHIND} px behind it on desktops and ${2 * BEHIND} px on tablets`, () => {
    const rows: string[] = [];
    const worst = { desk: -Infinity, tablet: -Infinity };
    for (const n of COUNTS) {
      const h = heightAt(n);
      for (const [vw, vh] of SIZES) {
        if (vw < 640) continue;
        const spot = spotAt(vw, vh);
        const band = spot.band!;
        setBand(band);
        const x = vw - spot.right;
        let most = -Infinity;
        for (let k = 1; k <= leavesAt(n) && leafY(k) <= band.hi; k++) {
          if (leafY(k) < band.lo - 300) continue;
          const p = toMesh(eventTris(k, h, { grow: 1, open: 1 })).positions;
          for (let i = 0; i < p.length; i += 3) if (p[i + 1] >= band.lo && p[i + 1] <= band.hi) most = Math.max(most, card(vw, vh).right - (x + p[i] * spot.fit));
        }
        rows.push(`${vw}x${vh} ${n}: ${most.toFixed(1)} px behind the card`);
        const kind = vw >= 1024 && vw > vh ? "desk" : "tablet";
        worst[kind] = Math.max(worst[kind], most);
      }
    }
    setBand(null);
    if (process.env.PLANT_TABLE) console.log(rows.join("\n"));
    expect(worst.desk).toBeLessThanOrEqual(BEHIND - INK);
    expect(worst.tablet).toBeLessThanOrEqual(2 * BEHIND - INK);
  });

  it("publishes boxes that hold the drawn plant, so planets rest clear of it", () => {
    setBand(null);
    for (const n of COUNTS) {
      const { bands } = drawnX(n);
      const h = heightAt(n);
      for (const [band, b] of bands) {
        const lo = band * 40;
        if (lo > h) continue;
        const r = reach(lo, lo + 40, leavesAt(n), h);
        expect(r.right, `${n} at ${lo}`).toBeGreaterThanOrEqual(b.right - 2);
        expect(r.left, `${n} at ${lo}`).toBeLessThanOrEqual(b.left + 2);
      }
      const spot = spotAt(1440, 900);
      const boxes = plantBoxes(1440, 900, leavesAt(n), h, spot);
      expect(boxes[0].bottom).toBeCloseTo(900 - BOTTOM + POT.depth);
      for (const box of boxes) expect(box.right).toBeLessThanOrEqual(1440);
    }
  });

  it("stops growing at ten million claps", () => {
    expect(heightAt(FULL_GROWN + 1)).toBe(heightAt(FULL_GROWN));
    expect(heightAt(50_000_000)).toBe(heightAt(FULL_GROWN));
    expect(leavesAt(50_000_000)).toBe(leavesAt(FULL_GROWN));
    expect(heightAt(FULL_GROWN)).toBeGreaterThan(heightAt(FULL_GROWN - 100_000));
  });
});
