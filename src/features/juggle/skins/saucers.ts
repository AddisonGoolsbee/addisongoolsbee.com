import { IcosahedronGeometry, OctahedronGeometry, Vector3 } from "three";
import { lathe, ring, rod, strut } from "../../../engine/style/shapes";
import type { PaletteName } from "../../../palette";
import { Build, ballOf, cached, fit, mix, type RGB, type Skin } from "./kit/look";

const steel: RGB = mix("moonlit-lo", "dusk", 0.18);
const deck: RGB = mix("moonlit-lo", "dusk", 0.42);

type Profile = [number, number][];

const DISC: Profile = [
  [0, -0.2],
  [0.32, -0.22],
  [0.84, -0.09],
  [1, -0.01],
  [0.86, 0.07],
  [0.44, 0.16],
  [0, 0.17],
];

const DOME: Profile = [
  [0, 0.13],
  [0.44, 0.13],
  [0.43, 0.26],
  [0.32, 0.42],
  [0.15, 0.51],
  [0, 0.53],
];

function lights(b: Build, count: number, radius: number, y: number, colours: PaletteName[], size = 0.075, phase = 0) {
  for (let i = 0; i < count; i++) {
    const a = phase + (i / count) * Math.PI * 2;
    b.add(new OctahedronGeometry(size, 0), colours[i % colours.length], { at: [Math.cos(a) * radius, y, Math.sin(a) * radius], rot: [0, -a, 0], jitter: 0 });
  }
}

function emitter(b: Build, accent: PaletteName, y = -0.2) {
  b.add(
    lathe(
      [
        [0, y - 0.11],
        [0.17, y - 0.1],
        [0.24, y - 0.03],
        [0.24, y + 0.02],
        [0, y + 0.02],
      ],
      8,
    ),
    accent,
  );
}

function classic(b: Build, accent: PaletteName) {
  b.add(lathe(DISC, 14), steel);
  b.add(lathe(DOME, 10), "crystal");
  b.add(ring(0.93, 0.035, 4, 18), accent, { rot: [Math.PI / 2, 0, 0], at: [0, 0.02, 0] });
  lights(b, 8, 0.72, -0.12, ["gold", accent]);
  emitter(b, "gold");
}

function bell(b: Build, accent: PaletteName) {
  b.add(
    lathe(
      [
        [0, -0.16],
        [0.6, -0.16],
        [0.95, -0.06],
        [0.92, 0.02],
        [0.6, 0.08],
        [0.5, 0.3],
        [0.42, 0.42],
        [0, 0.44],
      ],
      12,
    ),
    accent,
  );
  b.add(lathe([[0, 0.42], [0.22, 0.42], [0.18, 0.56], [0, 0.6]], 8), "crystal");
  lights(b, 6, 0.54, 0.2, ["cream"], 0.06);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    b.add(new IcosahedronGeometry(0.15, 0), "moonlit", { at: [Math.cos(a) * 0.42, -0.24, Math.sin(a) * 0.42], scale: [1, 0.7, 1] });
  }
}

function ringed(b: Build, accent: PaletteName) {
  b.add(lathe([[0, -0.24], [0.4, -0.2], [0.66, -0.04], [0.66, 0.04], [0.4, 0.2], [0, 0.24]], 12), steel);
  b.add(lathe([[0, 0.18], [0.3, 0.18], [0.24, 0.34], [0, 0.4]], 8), accent);
  b.add(ring(0.9, 0.06, 4, 20), accent, { rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.add(strut(new Vector3(Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6), new Vector3(Math.cos(a) * 0.86, 0, Math.sin(a) * 0.86), 0.035, 4), deck);
  }
  lights(b, 8, 0.9, 0.07, ["gold"], 0.055, Math.PI / 8);
}

function lens(b: Build, accent: PaletteName) {
  b.add(lathe([[0, -0.12], [0.5, -0.12], [1, -0.02], [1, 0.02], [0.5, 0.12], [0, 0.12]], 14), accent);
  b.add(lathe(DOME.map(([r, y]): [number, number] => [r * 0.9, y]), 10), "seafoam");
  b.add(lathe(DOME.map(([r, y]): [number, number] => [r * 0.9, -y]).reverse(), 10), "seafoam");
  lights(b, 10, 0.86, 0.06, ["cream", "gold"], 0.05);
}

function lander(b: Build, accent: PaletteName) {
  b.add(lathe(DISC.map(([r, y]) => [r * 0.82, y + 0.12]), 12), steel);
  b.add(lathe(DOME.map(([r, y]) => [r * 0.85, y + 0.12]), 10), accent);
  b.add(ring(0.8, 0.03, 4, 16), "gold", { rot: [Math.PI / 2, 0, 0], at: [0, 0.13, 0] });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const hip = new Vector3(Math.cos(a) * 0.48, -0.04, Math.sin(a) * 0.48);
    const foot = new Vector3(Math.cos(a) * 0.78, -0.56, Math.sin(a) * 0.78);
    b.add(strut(hip, foot, 0.04, 5), deck);
    b.add(lathe([[0, -0.03], [0.13, -0.03], [0.1, 0.02], [0, 0.03]], 6), "gold", { at: foot.toArray() as [number, number, number] });
  }
  emitter(b, accent, -0.08);
}

function pilot(b: Build, accent: PaletteName) {
  b.add(lathe(DISC, 14), accent);
  b.add(lathe([[0, 0.12], [0.44, 0.12], [0.46, 0.2], [0.4, 0.22], [0, 0.22]], 10), deck);
  b.add(new IcosahedronGeometry(0.3, 1), "go", { at: [0, 0.44, 0], scale: [1, 1.12, 0.95] });
  for (const s of [1, -1]) {
    b.add(new IcosahedronGeometry(0.075, 0), "ink", { at: [s * 0.11, 0.48, 0.26], scale: [1, 1.5, 0.6], rot: [0, 0, s * 0.5] });
    b.add(strut(new Vector3(s * 0.1, 0.7, 0), new Vector3(s * 0.22, 0.9, 0), 0.02, 4), "go");
    b.add(new IcosahedronGeometry(0.05, 0), "gold", { at: [s * 0.23, 0.92, 0] });
  }
  lights(b, 8, 0.72, -0.12, ["gold"]);
}

function mothership(b: Build, accent: PaletteName) {
  b.add(lathe([[0, -0.14], [0.7, -0.14], [1, -0.04], [1, 0.02], [0.72, 0.08], [0, 0.08]], 16), steel);
  b.add(lathe([[0, 0.06], [0.62, 0.06], [0.6, 0.14], [0.36, 0.2], [0, 0.2]], 12), deck);
  b.add(rod(0.09, 0.42, 6), accent, { at: [0, 0.38, 0] });
  b.add(new IcosahedronGeometry(0.08, 0), "gold", { at: [0, 0.62, 0] });
  lights(b, 12, 0.95, -0.03, ["gold", "berry", "crystal"], 0.05);
  lights(b, 6, 0.48, 0.17, [accent], 0.05, 0.3);
  emitter(b, "gold", -0.14);
}

const MODELS = [classic, bell, ringed, lens, lander, pilot, mothership];
const ACCENTS: PaletteName[] = ["berry", "lagoon", "plum", "gold", "crystal", "portal", "go", "turquoise"];

function build(i: number, round: number) {
  const b = new Build();
  MODELS[i](b, ACCENTS[(i + round * 3) % ACCENTS.length]);
  return fit(b.geometry(), 0.97, true);
}

const saucers: Skin = {
  id: "saucers",
  name: "Saucers",
  ball: (index, seed) => {
    const i = index % MODELS.length;
    const round = Math.floor(index / MODELS.length) % 3;
    return ballOf(seed + index * 5, cached(`saucers-${i}-${round}`, () => build(i, round)), { spin: { axis: [0, 1, 0], speed: 2.4 } });
  },
};

export default saucers;
