import { Group, Mesh } from "three";
import { rgb, type PaletteName } from "../../../palette";
import { buildRock, hash, moonMesh, spot, type Mesh as RockMesh, type V } from "../../moon/mesh";
import { berryBeltMesh, berryPlanetMesh, merge, ringBandsMesh, ringMesh, ringPlanetMesh } from "../../space/meshes";
import { unlocked, type DestinationId } from "../../space/destinations";
import { rockGeometry } from "../look";
import type { Skin } from "./types";

const OWNED: Record<DestinationId, { mesh: () => RockMesh; scale: number; tilt: number }> = {
  moon: { mesh: moonMesh, scale: 1, tilt: 0 },
  ring: { mesh: () => merge(ringPlanetMesh(), ringBandsMesh()), scale: 0.6, tilt: 0.42 },
  berry: { mesh: () => merge(berryPlanetMesh(), berryBeltMesh()), scale: 0.72, tilt: 0.3 },
};

export const owned = (): DestinationId[] => ["moon", ...(["ring", "berry"] as const).filter((id) => unlocked(id))];

type Tones = readonly [PaletteName, PaletteName, PaletteName];

interface Design {
  tones: Tones;
  bands?: boolean;
  ring?: PaletteName;
  craters?: boolean;
  bumps: number;
}

export const WILD: readonly Design[] = [
  { tones: ["gold-hi", "gold", "gold-deep"], craters: true, bumps: 0.06 },
  { tones: ["starlight", "crystal", "dusk"], bands: true, ring: "starlight", bumps: 0.03 },
  { tones: ["go", "lagoon-deep", "turquoise"], craters: true, bumps: 0.14 },
  { tones: ["berry", "cream", "plum-deep"], bands: true, bumps: 0.04 },
  { tones: ["paper", "paper-dim", "gold-lo"], ring: "gold", craters: true, bumps: 0.05 },
  { tones: ["portal", "plum", "night"], bands: true, ring: "crystal", bumps: 0.03 },
  { tones: ["seafoam", "lagoon", "lagoon-deep"], craters: true, bumps: 0.2 },
];

function wild(k: number, seed: number): { mesh: RockMesh; scale: number; tilt: number } {
  const d = WILD[k % WILD.length];
  const s = hash(k + 0.31, seed * 0.017, 4.2);
  const [light, base, deep] = d.tones.map((t) => rgb(t) as V);
  const craters = d.craters ? Array.from({ length: 5 }, (_, i) => spot((hash(i, k, seed) - 0.5) * 2.6, hash(k, i, seed) * 6.28, 0.25 + 0.2 * hash(seed, i, k))) : [];
  const rock = buildRock({
    detail: 2,
    bumps: d.bumps,
    craters,
    base,
    floor: deep,
    paint: (dir, crater) => {
      if (crater) return deep;
      if (d.bands) {
        const band = Math.floor((dir[1] + 1) * (3 + s * 3) + 0.7 * Math.sin(dir[0] * 3 + dir[2] * 2 + s * 6));
        return band % 3 === 0 ? deep : band % 3 === 1 ? base : light;
      }
      return hash(dir[0] * 4, dir[1] * 4, dir[2] * 4 + s) > 0.7 ? light : base;
    },
  });
  if (!d.ring) return { mesh: rock, scale: 0.92, tilt: 0 };
  const ring = ringMesh({ segments: 28, thickness: 0.06, bands: [[1.35, d.ring, 1], [1.6, d.tones[1], 1], [1.72, d.ring, 0.9]] });
  return { mesh: merge(rock, ring), scale: 0.62, tilt: 0.3 + s * 0.4 };
}

const skin: Skin = {
  id: "planets",
  name: "Planets",
  ball(index, seed) {
    const mine = owned();
    const pick = index < mine.length ? { ...OWNED[mine[index]], mesh: OWNED[mine[index]].mesh() } : wild(index - mine.length, seed);
    const body = new Mesh(rockGeometry(pick.mesh));
    body.scale.setScalar(pick.scale);
    body.rotation.x = pick.tilt;
    return new Group().add(body);
  },
};

export default skin;
