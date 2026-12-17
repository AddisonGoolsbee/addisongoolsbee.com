import { describe, expect, it } from "vitest";
import { POT, sectionTris, SECTION, tipStart, tipTris, toMesh } from "../../src/features/plant/mesh";
import { FLOWER_AT, FULL_GROWN, heightAt, leavesAt, ROOM, setRooms, stemAt } from "../../src/features/plant/model";
import { CARD_GAP, EDGE_GAP, plantBoxes, plantFit, plantSpot, potRight, reach } from "../../src/features/plant/spot";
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

const drawn = new Map<string, { left: number; right: number; bands: Map<number, { left: number; right: number }> }>();
function drawnX(n: number, rooms: [number, number] = [Infinity, ROOM]) {
  setRooms(...rooms);
  const known = drawn.get(`${n}|${rooms}`);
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
  drawn.set(`${n}|${rooms}`, out);
  return out;
}

describe("plant spot", () => {
  it("grows the stem straight up out of the middle of the pot", () => {
    for (let y = 0; y <= heightAt(FULL_GROWN); y += 37) expect(stemAt(y)).toEqual([0, y, 0]);
    for (const n of COUNTS)
      for (const t of parts(n))
        for (const hit of t.hits.filter((h) => h.part === "stem")) for (const p of hit.pts) expect([p[0], p[2]], `${n}`).toEqual([0, 0]);
  });

  const cardRight = (vw: number, vh: number) => cardBox(vw, vh, portraitBox(vw, vh)).right;
  const spotAt = (vw: number, vh: number, n: number, corner = 0) => plantSpot(vw, vh, BOTTOM + corner, cardRight(vw, vh), leavesAt(n), n >= FLOWER_AT);

  it("scales the whole plant by one number: the screen's, or less when the card leaves less room beside it", () => {
    for (const [vw, vh] of SIZES)
      for (const n of COUNTS)
        for (const corner of [0, CORNER]) {
          expect(plantSpot(vw, vh, BOTTOM + corner, null, leavesAt(n), n >= FLOWER_AT).fit).toBe(plantFit(vw, vh));
          expect(spotAt(vw, vh, n, corner).fit).toBeLessThanOrEqual(plantFit(vw, vh));
        }
    const sorted = [...SIZES].sort((a, b) => a[0] * a[1] - b[0] * b[1]);
    for (let i = 1; i < sorted.length; i++) expect(plantFit(sorted[i][0], sorted[i][1])).toBeGreaterThanOrEqual(plantFit(sorted[i - 1][0], sorted[i - 1][1]));
    expect(plantFit(1440, 900)).toBeCloseTo(1, 1);
    expect(spotAt(2560, 1440, FULL_GROWN).fit).toBe(plantFit(2560, 1440));
  });

  it("keeps the pot in the bottom right corner a small gap in from the edge, standing on the corner entrance when there is one", () => {
    for (const [vw, vh] of SIZES)
      for (const corner of [0, CORNER]) {
        const spot = spotAt(vw, vh, 2000, corner);
        expect(spot.right).toBe(potRight(spot.fit, spot.rooms[1]));
        expect(spot.bottom - POT.depth * spot.fit).toBeCloseTo(BOTTOM + corner - POT.depth);
      }
  });

  it("turns its leaves in to fit whatever room the card leaves beside the stem", () => {
    for (const n of COUNTS)
      for (const [vw, vh] of [[390, 844], [768, 1024], [1280, 800], [1440, 900], [1920, 1080]] as const) {
        const spot = spotAt(vw, vh, n);
        const { left, right } = drawnX(n, spot.rooms);
        expect(left, `${vw}x${vh} ${n} claps`).toBeGreaterThanOrEqual(-spot.rooms[0]);
        expect(right, `${vw}x${vh} ${n} claps`).toBeLessThanOrEqual(spot.rooms[1]);
      }
  });

  it("keeps the whole plant right of the card and a small gap in from the screen edge at every size and height", () => {
    const rows: string[] = [];
    for (const n of COUNTS)
      for (const [vw, vh] of SIZES)
        for (const corner of [0, CORNER]) {
          const spot = spotAt(vw, vh, n, corner);
          const at = `${vw}x${vh} ${n} claps corner ${corner}`;
          if (spot.fit === 0) {
            rows.push(`${at}: no room, not drawn`);
            continue;
          }
          const x = vw - spot.right;
          const card = cardRight(vw, vh) + CARD_GAP;
          expect(x - spot.rooms[0] * spot.fit - 4, `${at} card`).toBeGreaterThanOrEqual(card - 1e-9);
          expect(x + spot.rooms[1] * spot.fit + 4, `${at} edge`).toBeLessThanOrEqual(vw - EDGE_GAP + 1e-9);
          expect(vh - spot.bottom + POT.depth * spot.fit, `${at} pot bottom`).toBeLessThanOrEqual(vh - corner);
          rows.push(`${at}: fit ${spot.fit.toFixed(3)}, rooms ${spot.rooms.map((r) => r.toFixed(0))}`);
        }
    if (process.env.PLANT_TABLE) console.log(rows.join("\n"));
  });

  it("publishes boxes that hold the drawn plant, so planets rest clear of it", () => {
    for (const n of COUNTS) {
      const h = heightAt(n);
      for (const rooms of [[Infinity, ROOM], spotAt(1440, 900, n).rooms] as [number, number][]) {
        const { bands } = drawnX(n, rooms);
        for (const [band, b] of bands) {
          const lo = band * 40;
          if (lo > h) continue;
          const r = reach(lo, lo + 40, leavesAt(n), h);
          expect(r.right, `${n} at ${lo} rooms ${rooms}`).toBeGreaterThanOrEqual(b.right - 2);
          expect(r.left, `${n} at ${lo} rooms ${rooms}`).toBeLessThanOrEqual(b.left + 2);
        }
      }
      const spot = spotAt(1440, 900, n);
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
