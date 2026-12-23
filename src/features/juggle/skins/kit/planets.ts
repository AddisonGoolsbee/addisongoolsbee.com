import { BufferGeometry, Euler, IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from "three";
import { lathe, rod } from "../../../../engine/style/shapes";
import { ramps, rgb } from "../../../../palette";
import { buildRock, hash as rockHash, moonMesh, norm, spot, type Crater, type V } from "../../../moon/mesh";
import { berryBeltMesh, berryLitMesh, berryPlanetMesh, ringBandsMesh, ringMesh, ringPlanetMesh, shardsMesh } from "../../../space/meshes";
import type { DestinationId } from "../../../space/destinationState";
import { Build, ballOf, cached, fit, hex, mix, type P3 } from "./look";

const pose = (euler: P3, scale: number | P3 = 1, at: P3 = [0, 0, 0]) =>
  new Matrix4().compose(
    new Vector3(...at),
    new Quaternion().setFromEuler(new Euler(...euler)),
    typeof scale === "number" ? new Vector3(scale, scale, scale) : new Vector3(...scale),
  );

const along = (dir: V, radius: number, spin = 0, scale: number | P3 = 1) => {
  const d = new Vector3(...dir).normalize();
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), spin));
  return { at: d.multiplyScalar(radius), rot: new Euler().setFromQuaternion(q), scale };
};

const fib = (n: number, i: number, twist = 0): V => {
  const y = 1 - (2 * (i + 0.5)) / n;
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.39996 + twist;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
};

const inCrater = (dir: V, craters: Crater[], k = 0.85) =>
  craters.some((c) => Math.acos(Math.min(1, dir[0] * c.dir[0] + dir[1] * c.dir[1] + dir[2] * c.dir[2])) < c.size * k);

const HOME: Record<DestinationId, () => BufferGeometry> = {
  moon: () => fit(new Build().home(moonMesh()).geometry(), 0.97),
  ring: () => fit(new Build().home(ringPlanetMesh()).home(ringBandsMesh()).geometry(), 0.98),
  berry: () => fit(new Build().home(berryPlanetMesh()).home(berryBeltMesh()).home(berryLitMesh(0)).geometry(), 0.97),
};

export const homePlanet = (id: DestinationId, seed = 0) => ballOf(seed, cached(`home-${id}`, HOME[id]));

function saffron() {
  const body = buildRock({
    detail: 2,
    bumps: 0.03,
    craters: [],
    base: rgb("gold"),
    floor: rgb("gold"),
    paint: (d) => {
      const band = Math.floor((d[1] + 1) * 5 + 0.5 * Math.sin(d[0] * 4 + d[2] * 3));
      return rgb((["gold-hi", "gold", "gold-lo", "gold", "cream"] as const)[((band % 5) + 5) % 5]);
    },
  });
  const rings = ringMesh({
    segments: 28,
    thickness: 0.05,
    bands: [
      [1.28, "cream", 1],
      [1.42, "gold-lo", 1],
      [1.5, "gold-deep", 0.95],
      [1.56, "gold-hi", 1],
      [1.72, "gold-hi", 1],
    ],
  });
  const tilt = pose([0.38, 0, -0.32]);
  return fit(new Build().home(body, tilt).home(rings, tilt).geometry(), 0.98);
}

function tempest() {
  const storm = spot(-0.35, 0.5, 0.36);
  const eye = spot(-0.35, 0.5, 0.16);
  const body = buildRock({
    detail: 2,
    bumps: 0.02,
    craters: [{ dir: storm.dir, size: 0.3 }],
    base: rgb("plum"),
    floor: rgb("berry"),
    paint: (d) => {
      if (inCrater(d, [eye], 1)) return rgb("cream");
      if (inCrater(d, [storm], 1)) return rgb("berry");
      const band = Math.floor((d[1] + 1) * 6.5 + 0.35 * Math.sin(d[0] * 5 - d[2] * 4));
      return rgb((["plum", "portal", "plum-deep", "plum", "portal", "crystal"] as const)[((band % 6) + 6) % 6]);
    },
  });
  return fit(new Build().home(body, pose([0.15, 0, 0.12], [1, 0.9, 1])).geometry(), 0.97);
}

function frost() {
  const body = buildRock({
    detail: 1,
    bumps: 0.14,
    craters: [],
    base: rgb("crystal"),
    floor: rgb("crystal"),
    paint: (d) => (Math.abs(d[1]) > 0.62 ? rgb("starlight") : rockHash(d[0] * 5, d[1] * 5, d[2] * 5) < 0.35 ? rgb("seafoam") : rgb("crystal")),
  });
  const shards = [
    { lat: 0.5, lon: 0.4, len: 0.42, width: 0.12, twist: 0.2 },
    { lat: 0.62, lon: 0.75, len: 0.24, width: 0.09, twist: 0.9 },
    { lat: 0.36, lon: 0.15, len: 0.2, width: 0.08, twist: 0.5 },
    { lat: -0.3, lon: 2.3, len: 0.36, width: 0.11, twist: 1.2 },
    { lat: -0.12, lon: 2.6, len: 0.2, width: 0.08, twist: 0.1 },
    { lat: -0.55, lon: -1.1, len: 0.32, width: 0.1, twist: 0.7 },
    { lat: 0.1, lon: -2.4, len: 0.28, width: 0.1, twist: 0.3 },
  ];
  return fit(new Build().home(body).home(shardsMesh(shards, "starlight")).geometry(), 0.97);
}

function ember() {
  const craters = [spot(0.4, 0.2, 0.32), spot(-0.3, -0.7, 0.26), spot(-0.2, 1.4, 0.3), spot(0.9, -1.6, 0.24), spot(-0.8, 2.6, 0.3), spot(0.15, 3.0, 0.22), spot(0.2, -2.3, 0.28)];
  const crust = mix("ink", "dusk", 0.35);
  const body = buildRock({
    detail: 2,
    bumps: 0.09,
    craters,
    base: crust,
    floor: rgb("berry"),
    paint: (d, crater) => {
      if (crater) return inCrater(d, craters, 0.45) ? rgb("gold") : rgb("berry");
      const vein = Math.abs(Math.sin(d[0] * 4.2 + d[1] * 6.1 - d[2] * 2.3) + Math.sin(d[2] * 5.3 - d[1] * 3.1));
      return vein < 0.16 ? rgb("gold-lo") : rockHash(d[0] * 9, d[1] * 9, d[2] * 9) < 0.3 ? mix("ink", "dusk", 0.15) : crust;
    },
  });
  return fit(new Build().home(body).geometry(), 0.97);
}

function pip() {
  const craters = [spot(0.3, 0.1, 0.62), spot(-0.6, -1.2, 0.48), spot(0.2, 2.1, 0.55), spot(-0.2, -2.8, 0.4), spot(0.95, 1.4, 0.36)];
  const body = buildRock({
    detail: 2,
    bumps: 0.2,
    craters,
    base: mix("moonlit-lo", "dusk", 0.25),
    floor: mix("muted", "dusk", 0.4),
  });
  return fit(new Build().home(body, pose([0, 0, 0], [1.08, 0.86, 0.95])).geometry(), 0.86);
}

function tide() {
  const land = (d: V) => Math.sin(d[0] * 3.1 + 0.4) + Math.sin(d[1] * 2.7 - d[2] * 2.2) + Math.sin(d[2] * 3.4 + d[0] * 1.3);
  const body = buildRock({
    detail: 2,
    bumps: 0.03,
    craters: [],
    base: rgb("lagoon"),
    floor: rgb("lagoon"),
    paint: (d) => {
      if (Math.abs(d[1]) > 0.82) return rgb("moonlit");
      const h = land(d);
      return h > 1.1 ? rgb("go") : h > 0.85 ? rgb("seafoam") : h < -0.9 ? rgb("lagoon-deep") : rgb("lagoon");
    },
  });
  const b = new Build().home(body);
  const clouds: [V, number][] = [
    [[0.6, 0.45, 0.66], 0.3],
    [[-0.7, 0.2, 0.68], 0.4],
    [[0.1, -0.4, 0.9], 1.2],
    [[-0.3, 0.7, -0.6], 2],
    [[0.8, -0.3, -0.5], 0.7],
    [[-0.6, -0.6, -0.45], 2.4],
  ];
  clouds.forEach(([d, spin], i) => {
    b.add(new IcosahedronGeometry(1, 0), "moonlit", { ...along(norm(d), 1.04, spin, [0.26, 0.09, 0.15]), seed: i, jitter: 0.04 });
    b.add(new IcosahedronGeometry(1, 0), "moonlit-hi", { ...along(norm(d), 1.08, spin, [0.14, 0.08, 0.1]), seed: i + 9, jitter: 0.04 });
  });
  return fit(b.geometry(), 0.97);
}

function sol() {
  const spots = [spot(0.3, 0.6, 0.16), spot(-0.2, -0.4, 0.12), spot(-0.5, 1.9, 0.14)];
  const body = buildRock({
    detail: 2,
    bumps: 0.04,
    craters: spots,
    base: rgb("gold"),
    floor: rgb("gold-lo"),
    paint: (d, crater) => (crater ? rgb("gold-deep") : rockHash(d[0] * 6, d[1] * 6, d[2] * 6) < 0.3 ? rgb("gold-hi") : rockHash(d[0] * 3, d[2] * 3, d[1] * 3) < 0.15 ? rgb("cream") : rgb("gold")),
  });
  const flares = Array.from({ length: 16 }, (_, i) => {
    const d = fib(16, i, 0.4);
    const lat = Math.asin(d[1]);
    const lon = Math.atan2(d[0], d[2]);
    return { lat, lon, len: 0.22 + 0.14 * rockHash(i, 2, 3), width: 0.17, twist: i * 0.7 };
  });
  return fit(new Build().home(body).home(shardsMesh(flares, "gold-lo")).geometry(), 0.98);
}

function grove() {
  const lake = spot(-0.5, 1.2, 0.3);
  const body = buildRock({
    detail: 2,
    bumps: 0.06,
    craters: [lake],
    base: rgb("go"),
    floor: rgb("lagoon"),
    paint: (d, crater) => (crater ? rgb("lagoon") : rockHash(d[0] * 4, d[1] * 4, d[2] * 4) < 0.22 ? hex(ramps.leather[1]) : rockHash(d[0] * 7, d[1] * 7, d[2] * 7) < 0.4 ? mix("go", "lagoon-deep", 0.35) : rgb("go")),
  });
  const b = new Build().home(body);
  const trunk = hex(ramps.leather[3]);
  const leaves = [rgb("turquoise"), mix("go", "turquoise", 0.5), rgb("lagoon-deep")];
  for (let i = 0; i < 11; i++) {
    const d = fib(11, i, 1.1);
    if (inCrater(d, [lake], 1.4)) continue;
    const h = 0.75 + 0.5 * rockHash(i, 4, 1);
    b.add(rod(0.045, 0.24 * h, 5), trunk, { ...along(d, 0.98 + 0.1 * h, i), seed: i });
    b.add(
      lathe(
        [
          [0, 0],
          [0.22 * h, 0.04],
          [0.12 * h, 0.2 * h],
          [0.18 * h, 0.21 * h],
          [0, 0.42 * h],
        ],
        6,
      ),
      leaves[i % 3],
      { ...along(d, 1.06 + 0.12 * h, i * 0.8), seed: i + 20 },
    );
  }
  return fit(b.geometry(), 0.97);
}

export const JUGGLE_PLANETS = [
  { id: "saffron", name: "Saffron", build: saffron },
  { id: "tempest", name: "Tempest", build: tempest },
  { id: "frost", name: "Frost", build: frost },
  { id: "ember", name: "Ember", build: ember },
  { id: "pip", name: "Pip", build: pip },
  { id: "tide", name: "Tide", build: tide },
  { id: "sol", name: "Sol", build: sol },
  { id: "grove", name: "Grove", build: grove },
] as const;

export const juggleOnlyPlanet = (k: number, seed = 0) => {
  const p = JUGGLE_PLANETS[((k % JUGGLE_PLANETS.length) + JUGGLE_PLANETS.length) % JUGGLE_PLANETS.length];
  return ballOf(seed + k * 17, cached(`planet-${p.id}`, p.build));
};
