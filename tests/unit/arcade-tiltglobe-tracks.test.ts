import { describe, expect, it } from "vitest";
import { tracks } from "../../src/worlds/arcade/games/tiltglobe/tracks";
import { BALL, type Track } from "../../src/worlds/arcade/games/tiltglobe/track";
import { dot, len, madd, sub } from "../../src/worlds/arcade/games/tiltglobe/vec";

function clashes(track: Track) {
  const nodes = track.nodes.filter((n) => n.prof.kind !== "air");
  const out: string[] = [];
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      if (Math.abs(a.s - b.s) < 4) continue;
      const d = sub(b.p, a.p);
      const dv = Math.abs(dot(d, a.n));
      const dh = len(madd(d, a.n, -dot(d, a.n)));
      const need = (Math.max(a.prof.width, 0.84) + Math.max(b.prof.width, 0.84)) / 2 + 0.2;
      if (dv < 0.95 && dh < need) out.push(`${a.s.toFixed(1)}m ${a.prof.kind} vs ${b.s.toFixed(1)}m ${b.prof.kind}: up ${dv.toFixed(2)} across ${dh.toFixed(2)}`);
    }
  return out;
}

describe("tiltglobe tracks", () => {
  for (const track of tracks()) {
    it(`${track.name} fits inside its globe without crossing itself`, () => {
      const far = Math.max(...track.nodes.map((n) => len(n.p)));
      const geometry = [...track.surfaces.flatMap((s) => [...s.a, ...s.b]), ...track.rodLines.flatMap((l) => l.pts), ...track.bowl.pts.flat()];
      const reach = Math.max(...geometry.map(len));
      const total = track.nodes.at(-1)!.s;
      console.log(`${track.name}: ${total.toFixed(0)} m, ${track.gates.length - 1} gates, ${track.saws.length} see-saws, ${track.nodes.length} nodes, ${track.tris.length / 9} triangles, ${track.caps.length / 7} rod pieces, globe ${track.radius}, farthest node ${far.toFixed(2)}, farthest part ${reach.toFixed(2)}`);
      for (const g of track.gates) console.log(`  gate ${g.k} at ${track.nodes[g.node].s.toFixed(1)} m (${g.floor.map((x) => x.toFixed(1)).join(", ")})`);
      const bad = clashes(track);
      expect(bad.slice(0, 12), `${bad.length} clashes`).toEqual([]);
      expect(reach).toBeLessThan(track.radius - BALL);
      expect(far).toBeLessThan(track.radius - 0.8);
    });
  }

  it("rises in length from the short track to the long one, with gates close together", () => {
    const [a, b, c] = tracks().map((t) => t.nodes.at(-1)!.s);
    expect(a).toBeLessThan(b);
    expect(b).toBeLessThan(c);
    for (const t of tracks()) {
      const at = [...t.gates.map((g) => t.nodes[g.node].s), t.nodes[t.finish.node].s];
      for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1], `${t.name} gate ${i}`).toBeLessThan(16);
    }
  });
});
