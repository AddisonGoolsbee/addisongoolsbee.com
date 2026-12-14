import { BufferAttribute, BufferGeometry, Euler, IcosahedronGeometry, Quaternion, TorusGeometry, Vector3 } from "three";
import { rod, tube } from "../../../engine/style/shapes";
import { ramps } from "../../../palette";
import { Build, ballOf, cached, convex, fit, hash, hex, mix, type P3, type Skin, type Tint } from "./kit/look";

const R = 0.6;
const TUBE = 0.36;
const SEGS = 14;
const SIDES = 6;

const dough = hex(ramps.leather[1]);
const crumb = hex(ramps.leather[0]);
const cocoa = hex(ramps.leather[5]);

const point = (u: number, phi: number, r: number, ring = R) =>
  new Vector3((ring + r * Math.cos(phi)) * Math.cos(u), r * Math.sin(phi), (ring + r * Math.cos(phi)) * Math.sin(u));

function torus(arc = Math.PI * 2, ridges = 0) {
  const g = new TorusGeometry(R, TUBE, SIDES, SEGS, arc);
  g.rotateX(Math.PI / 2);
  if (ridges) {
    const pos = g.getAttribute("position");
    const v = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const u = Math.atan2(v.z, v.x);
      const c = new Vector3(Math.cos(u) * R, 0, Math.sin(u) * R);
      const d = v.clone().sub(c);
      const phi = Math.atan2(d.y, d.dot(c.clone().normalize()));
      d.multiplyScalar(1 + 0.16 * Math.cos(ridges * phi + 3 * u));
      pos.setXYZ(i, c.x + d.x, c.y + d.y, c.z + d.z);
    }
  }
  return g;
}

function glaze(seed: number, depth = 1, arc = Math.PI * 2) {
  const pos: number[] = [];
  const r = TUBE * 1.07;
  const segs = Math.round((SEGS * arc) / (Math.PI * 2));
  const range = (k: number) => {
    const drip = hash(seed * 13 + k * 3.7);
    return [-(0.12 + 0.55 * drip * drip) * depth, Math.PI + (0.2 + 0.3 * hash(seed * 7 + k)) * depth];
  };
  const rows = 6;
  for (let k = 0; k < segs; k++) {
    const [a0, b0] = range(k);
    const [a1, b1] = range(k + 1 === SEGS ? 0 : k + 1);
    const u0 = (k / segs) * arc;
    const u1 = ((k + 1) / segs) * arc;
    for (let j = 0; j < rows; j++) {
      const p00 = point(u0, a0 + ((b0 - a0) * j) / rows, r);
      const p01 = point(u0, a0 + ((b0 - a0) * (j + 1)) / rows, r);
      const p10 = point(u1, a1 + ((b1 - a1) * j) / rows, r);
      const p11 = point(u1, a1 + ((b1 - a1) * (j + 1)) / rows, r);
      pos.push(...p00.toArray(), ...p01.toArray(), ...p11.toArray(), ...p00.toArray(), ...p11.toArray(), ...p10.toArray());
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

function sprinkles(b: Build, seed: number, colours: Tint[], count = 18, arc = Math.PI * 2) {
  for (let i = 0; i < count; i++) {
    const u = (hash(seed + i * 1.3) * arc * 0.94 + 0.03) % (Math.PI * 2);
    const phi = 0.45 + hash(seed * 3 + i * 2.1) * 2.2;
    const at = point(u, phi, TUBE * 1.07 + 0.012);
    const along = new Vector3(-Math.sin(u), 0, Math.cos(u));
    const across = point(u, phi + 0.01, TUBE).sub(point(u, phi, TUBE)).normalize();
    const a = hash(seed * 5 + i * 0.7) * Math.PI;
    const dir = along.multiplyScalar(Math.cos(a)).add(across.multiplyScalar(Math.sin(a)));
    const rot = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir));
    b.add(rod(0.024, 0.11, 4), colours[i % colours.length], { at: at.toArray() as P3, rot, outline: false, jitter: 0.03 });
  }
}

function drizzle(b: Build, colour: Tint) {
  const points: Vector3[] = [];
  for (let k = 0; k <= 22; k++) {
    const u = (k / 22) * Math.PI * 2;
    points.push(point(u, k % 2 ? 0.5 : 2.6, TUBE * 1.07 + 0.03));
  }
  b.add(tube(points, 0.036, 44, 3, true), colour, { outline: false, jitter: 0.02 });
}

function bite(b: Build, arc: number, side: number) {
  const u = side ? arc : 0;
  const ring = Array.from({ length: SIDES }, (_, k) => point(u, (k / SIDES) * Math.PI * 2, TUBE * 0.98));
  const back = new Vector3(-Math.sin(u), 0, Math.cos(u)).multiplyScalar(side ? -0.03 : 0.03);
  b.add(convex([...ring, ...ring.map((p) => p.clone().add(back))].map((p) => p.toArray() as P3)), crumb, { jitter: 0.03 });
}

const SPRINKLES: Tint[] = ["gold", "crystal", "moonlit", "go", "portal"];

const pick = <T,>(list: T[], round: number) => list[round % list.length];

const BAKES: ((b: Build, round: number) => void)[] = [
  (b, round) => {
    b.add(torus(), dough);
    b.add(glaze(1 + round), pick<Tint>(["berry", "lagoon", "plum"], round), { outline: false });
    sprinkles(b, 1 + round, SPRINKLES);
  },
  (b, round) => {
    b.add(torus(), dough);
    b.add(glaze(2 + round, 0.4), pick<Tint>([mix("gold-hi", "gold", 0.3), "moonlit-hi", "seafoam"], round), { outline: false });
  },
  (b, round) => {
    b.add(torus(), dough);
    b.add(glaze(3 + round), cocoa, { outline: false });
    drizzle(b, pick<Tint>(["seafoam", "berry", "gold-hi"], round));
  },
  (b, round) => {
    const arc = Math.PI * 2 - 1.1;
    b.add(torus(arc), crumb);
    b.add(glaze(4 + round, 0.9, arc), pick<Tint>(["moonlit", "crystal", "gold-hi"], round), { outline: false });
    sprinkles(b, 4 + round, ["berry", "lagoon"], 12, arc);
    bite(b, arc, 0);
    bite(b, arc, 1);
  },
  (b, round) => {
    b.add(new IcosahedronGeometry(0.95, 1), dough, { scale: [1, 0.72, 1] });
    b.add(new IcosahedronGeometry(0.97, 1), crumb, { scale: [1, 0.18, 1], outline: false });
    b.add(new IcosahedronGeometry(0.97, 1), "moonlit", { scale: [0.8, 0.62, 0.8], at: [0, 0.12, 0], outline: false });
    b.add(new IcosahedronGeometry(0.14, 0), pick<Tint>(["berry", "plum", "gold"], round), { at: [0.93, 0.04, 0.1], scale: [0.6, 1, 1] });
  },
  (b, round) => {
    b.add(torus(Math.PI * 2, 6), mix("gold", "gold-lo", 0.5));
    b.add(glaze(6 + round, 0.25), pick<Tint>(["gold-hi", "berry", "moonlit"], round), { outline: false });
  },
  (b, round) => {
    b.add(torus(), dough);
    b.add(glaze(7 + round), pick<Tint>(["seafoam", "portal", "gold"], round), { outline: false });
    sprinkles(b, 7 + round, ["plum", "crystal", "berry"], 20);
  },
];

function build(i: number, round: number) {
  const b = new Build();
  BAKES[i](b, round);
  return fit(b.geometry(), 0.97, true);
}

const donuts: Skin = {
  id: "donuts",
  name: "Donuts",
  ball: (index, seed) => {
    const i = index % BAKES.length;
    const round = Math.floor(index / BAKES.length) % 3;
    return ballOf(seed + index * 11, cached(`donuts-${i}-${round}`, () => build(i, round)));
  },
};

export default donuts;
