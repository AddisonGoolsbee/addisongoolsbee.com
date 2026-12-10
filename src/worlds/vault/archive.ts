import * as THREE from "three";
import { palette } from "../../palette";
import { floorDisc, glowPoints, ROCK } from "./antechamber";
import { Builder, bakedMaterial, canvasTexture, color, hash, litMaterial, rockLathe, type BakeLight } from "./geo";
import { ARCADE_ANGLE, ARCHIVE, aroundArchive, DOOR, FACE_Z, LADDER_ANGLE, TUNNEL, TUNNEL_HALF, VERSION_ANGLES, type V3 } from "./layout";
import { createOdometer } from "./odometer";
import { OPENING } from "./versionDoors";

const STONE = color("#b9b1a0");
const MOSAIC = [color(palette.turquoise), color("#d9d2bd"), color(palette.gold), color("#d9d2bd")];
const LAMP = color("#ffd08a");

export const openings = [
  ...VERSION_ANGLES.map((a) => ({ angle: a, half: 5.4, top: OPENING.h + 0.2 })),
  { angle: ARCADE_ANGLE, half: 7.4, top: 3.25 },
  { angle: 180, half: TUNNEL_HALF + 7.5, top: 5.6 },
];

export const LADDER = { bottom: 8.35, top: 7.7, topY: 5.75 };

const sconceAngles = (() => {
  const sorted = [...openings].sort((a, b) => a.angle - b.angle);
  return sorted.map((o, i) => {
    const next = sorted[(i + 1) % sorted.length];
    const span = ((next.angle - o.angle + 360) % 360) / 2;
    const a = o.angle + span;
    return a > 180 ? a - 360 : a;
  }).filter((a) => Math.abs(a - LADDER_ANGLE) > 6);
})();

const at = (angle: number, r: number, y: number): V3 => {
  const p = aroundArchive(angle, r);
  return [p.x, y, p.z];
};

function masonry(b: Builder) {
  const sorted = [...openings].sort((a, b) => a.angle - b.angle);
  const rIn = ARCHIVE.r;
  const rOut = ARCHIVE.rock + 0.1;
  const rows = 5;
  const rowH = ARCHIVE.wallTop / rows;
  sorted.forEach((o, i) => {
    const next = sorted[(i + 1) % sorted.length];
    const a0 = o.angle + o.half;
    let a1 = next.angle - next.half;
    if (a1 < a0) a1 += 360;
    const blocks = Math.max(1, Math.round((a1 - a0) / 4.2));
    for (let row = 0; row < rows; row++) {
      const edges = [0];
      for (let e = row % 2 ? 0.5 : 1; e < blocks; e++) edges.push(e);
      edges.push(blocks);
      for (let k = 0; k < edges.length - 1; k++) {
        const s0 = a0 + ((a1 - a0) * edges[k]) / blocks;
        const s1 = a0 + ((a1 - a0) * edges[k + 1]) / blocks;
        const y0 = row * rowH;
        const y1 = y0 + rowH - 0.03;
        const tone = STONE.clone().multiplyScalar(0.84 + 0.3 * hash(k + i * 31, row));
        const pts = [at(s0 + 0.1, rIn, y0), at(s1 - 0.1, rIn, y0), at(s1 - 0.1, rIn, y1), at(s0 + 0.1, rIn, y1)];
        b.quad(pts[0], pts[1], pts[2], pts[3], tone);
      }
    }
    for (let k = 0; k < blocks; k++) {
      const s0 = a0 + ((a1 - a0) * k) / blocks;
      const s1 = a0 + ((a1 - a0) * (k + 1)) / blocks;
      b.quad(at(s0, rIn + 0.03, 0), at(s1, rIn + 0.03, 0), at(s1, rIn + 0.03, ARCHIVE.wallTop), at(s0, rIn + 0.03, ARCHIVE.wallTop), STONE.clone().multiplyScalar(0.45));
      b.quad(at(s0, rIn - 0.02, ARCHIVE.wallTop), at(s1, rIn - 0.02, ARCHIVE.wallTop), at(s1, rOut, ARCHIVE.wallTop), at(s0, rOut, ARCHIVE.wallTop), STONE.clone().multiplyScalar(0.7));
      b.quad(at(s0, rIn - 0.12, ARCHIVE.wallTop - 0.02), at(s1, rIn - 0.12, ARCHIVE.wallTop - 0.02), at(s1, rIn - 0.12, ARCHIVE.wallTop + 0.14), at(s0, rIn - 0.12, ARCHIVE.wallTop + 0.14), color(palette.gold).multiplyScalar(0.7));
    }
    if (o.angle !== 180) {
      const l0 = o.angle - o.half;
      const l1 = o.angle + o.half;
      b.quad(at(l0, rIn, o.top), at(l1, rIn, o.top), at(l1, rIn, ARCHIVE.wallTop), at(l0, rIn, ARCHIVE.wallTop), STONE.clone().multiplyScalar(0.9));
      b.quad(at(l0, rIn - 0.02, ARCHIVE.wallTop), at(l1, rIn - 0.02, ARCHIVE.wallTop), at(l1, rOut, ARCHIVE.wallTop), at(l0, rOut, ARCHIVE.wallTop), STONE.clone().multiplyScalar(0.7));
      b.quad(at(l0, rIn - 0.12, ARCHIVE.wallTop - 0.02), at(l1, rIn - 0.12, ARCHIVE.wallTop - 0.02), at(l1, rIn - 0.12, ARCHIVE.wallTop + 0.14), at(l0, rIn - 0.12, ARCHIVE.wallTop + 0.14), color(palette.gold).multiplyScalar(0.7));
    }
  });
}

function tunnel(b: Builder) {
  const steel = color("#4b536a");
  const z1 = FACE_Z - 0.3;
  const z0 = ARCHIVE.z + ARCHIVE.r + 0.1;
  b.cylinder([0, DOOR.y, z0], TUNNEL.r, TUNNEL.r, z1 - z0, 20, steel, { axis: "z", inward: true, jitter: 0.06, spin: Math.PI / 20 });
  for (let z = z0 + 0.4; z < z1; z += 0.7) b.ring([0, DOOR.y, z], TUNNEL.r - 0.1, TUNNEL.r, -0.06, 0.06, 20, color("#6b7590"), color("#c9a24a"));
  const half = Math.sqrt(TUNNEL.r ** 2 - DOOR.y ** 2) + 0.05;
  for (let z = z0; z < z1 - 0.01; z += 0.3) {
    const zz = Math.min(z1, z + 0.3);
    b.quad([-half, 0.01, zz], [half, 0.01, zz], [half, 0.01, z], [-half, 0.01, z], color(z % 0.6 < 0.3 ? "#3a4156" : "#444c63"));
  }
  const pz = z0 + 0.02;
  const sq = 2.9;
  const segs = 24;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const onSquare = (a: number): V3 => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const k = sq / Math.max(Math.abs(c), Math.abs(s));
      return [c * k, Math.max(-0.05, DOOR.y + s * k), pz];
    };
    const onCircle = (a: number): V3 => [Math.cos(a) * TUNNEL.r, DOOR.y + Math.sin(a) * TUNNEL.r, pz];
    b.quad(onCircle(a1), onSquare(a1), onSquare(a0), onCircle(a0), steel.clone().multiplyScalar(0.85 + 0.2 * hash(i, 5)));
  }
  b.ring([0, DOOR.y, pz], TUNNEL.r, TUNNEL.r + 0.25, -0.2, 0, 24, color("#c9a24a"), color("#8a6a24"));
}

function ladder(b: Builder) {
  const iron = color("#3a3f4c");
  const steps = 16;
  for (const side of [-0.28, 0.28]) {
    for (let i = 0; i < steps; i++) {
      const u0 = i / steps;
      const u1 = (i + 1) / steps;
      const p = (u: number) => {
        const r = LADDER.bottom + (LADDER.top - LADDER.bottom) * u;
        const base = aroundArchive(LADDER_ANGLE, r);
        const a = (LADDER_ANGLE * Math.PI) / 180;
        return [base.x + Math.cos(a) * side, LADDER.topY * u, base.z + Math.sin(a) * side] as V3;
      };
      const q0 = p(u0);
      const q1 = p(u1);
      b.box([Math.min(q0[0], q1[0]) - 0.035, q0[1], Math.min(q0[2], q1[2]) - 0.035], [Math.max(q0[0], q1[0]) + 0.035, q1[1], Math.max(q0[2], q1[2]) + 0.035], iron);
    }
  }
  for (let y = 0.35; y < LADDER.topY - 0.1; y += 0.36) {
    const u = y / LADDER.topY;
    const r = LADDER.bottom + (LADDER.top - LADDER.bottom) * u;
    const a = (LADDER_ANGLE * Math.PI) / 180;
    const c = aroundArchive(LADDER_ANGLE, r);
    const dx = Math.cos(a) * 0.28;
    const dz = Math.sin(a) * 0.28;
    for (let k = 0; k < 5; k++) {
      const t0 = -1 + (k * 2) / 5;
      const t1 = -1 + ((k + 1) * 2) / 5;
      b.box(
        [Math.min(c.x + dx * t0, c.x + dx * t1) - 0.022, y - 0.022, Math.min(c.z + dz * t0, c.z + dz * t1) - 0.022],
        [Math.max(c.x + dx * t0, c.x + dx * t1) + 0.022, y + 0.022, Math.max(c.z + dz * t0, c.z + dz * t1) + 0.022],
        color("#c9a24a").multiplyScalar(0.8),
      );
    }
  }
  const top = aroundArchive(LADDER_ANGLE, LADDER.top - 0.1);
  b.cylinder([top.x, LADDER.topY + 0.15, top.z], 0.7, 0.7, 1.4, 12, color("#4b536a"), { inward: true });
  b.cylinder([top.x, LADDER.topY + 0.1, top.z], 0.78, 0.72, 0.12, 12, color("#c9a24a"));
}

function sconce(b: Builder, angle: number) {
  const p = at(angle, ARCHIVE.r - 0.25, 2.65);
  const w = at(angle, ARCHIVE.r - 0.02, 2.65);
  const iron = color("#2b2f3a");
  b.box([Math.min(p[0], w[0]) - 0.04, 2.5, Math.min(p[2], w[2]) - 0.04], [Math.max(p[0], w[0]) + 0.04, 2.58, Math.max(p[2], w[2]) + 0.04], iron);
  b.cylinder([p[0], 2.48, p[2]], 0.09, 0.15, 0.1, 6, iron, { caps: true });
  b.cylinder([p[0], 2.58, p[2]], 0.08, 0.06, 0.26, 6, color("#ffd98a"), { glow: 2.2 });
  return p;
}

function pedestal(b: Builder) {
  const c: V3 = [ARCHIVE.x, 0, ARCHIVE.z];
  const stone = color("#cfc6b3");
  b.cylinder(c, 0.72, 0.66, 0.16, 8, stone.clone().multiplyScalar(0.8), { caps: true, spin: Math.PI / 8 });
  b.cylinder([c[0], 0.16, c[2]], 0.46, 0.4, 0.82, 8, stone, { spin: Math.PI / 8, jitter: 0.04 });
  b.cylinder([c[0], 0.98, c[2]], 0.6, 0.62, 0.12, 8, stone.clone().multiplyScalar(0.9), { caps: true, spin: Math.PI / 8 });
}

function highFiveHand() {
  const b = new Builder();
  const gold = color(palette.gold);
  b.box([-0.12, -0.18, 0], [0.12, 0.04, 0.04], gold, { glow: 0.3 });
  [-0.09, -0.03, 0.03, 0.09].forEach((x, i) => b.box([x - 0.022, 0.04, 0], [x + 0.022, 0.18 + (i === 1 || i === 2 ? 0.03 : 0), 0.035], gold, { glow: 0.3 }));
  b.box([0.12, -0.1, 0], [0.2, -0.04, 0.035], gold, { glow: 0.3 });
  const hand = new THREE.Mesh(b.geometry(), litMaterial());
  hand.position.set(ARCHIVE.x, 0.6, ARCHIVE.z + 0.42);
  return hand;
}

function plateTexture() {
  return canvasTexture(512, 96, (g) => {
    g.fillStyle = "#2a2410";
    g.fillRect(0, 0, 512, 96);
    g.fillStyle = palette.gold;
    g.font = "800 40px Nunito, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("GLOBAL HIGH FIVES", 256, 50);
  });
}

export function buildArchive(glowTex: THREE.Texture) {
  const group = new THREE.Group();
  const b = new Builder();
  floorDisc(b, [0.8, 1.6, 2.6, 3.6, 4.6, 5.8, 7.0, 8.0, ARCHIVE.rock + 0.2], 36, STONE, 21, {
    cx: ARCHIVE.x,
    cz: ARCHIVE.z,
    paint: (i, ri) => (ri === -1 ? color(palette.gold) : ri === 2 || ri === 5 ? MOSAIC[i % 4] : ri === 0 ? color(palette.turquoise) : null),
  });
  masonry(b);
  rockLathe(
    b,
    [
      [ARCHIVE.rock, ARCHIVE.wallTop - 0.2],
      [ARCHIVE.rock - 0.1, 4.4],
      [8.6, 5.5],
      [7.4, 6.4],
      [5.6, 7.05],
      [3.2, 7.45],
      [0.6, ARCHIVE.ceiling],
    ],
    40,
    ROCK.clone().multiplyScalar(0.92),
    {
      cx: ARCHIVE.x,
      cz: ARCHIVE.z,
      seed: 17,
      bump: 0.06,
      skip: (a, y) => (Math.abs(Math.abs(a) - 180) < 22 && y < 5.2) || (Math.abs(a - LADDER_ANGLE) < 6 && y > 5),
    },
  );
  tunnel(b);
  ladder(b);
  pedestal(b);
  const sconces = sconceAngles.map((a) => sconce(b, a));

  const lights: BakeLight[] = [
    ...sconces.map((p) => ({ pos: [p[0], p[1] + 0.2, p[2]] as V3, color: LAMP, power: 1.7, range: 9 })),
    { pos: [ARCHIVE.x, 5.5, ARCHIVE.z], color: color("#ffe2a8"), power: 1.0, range: 11 },
  ];
  b.bake(lights, { sky: color("#34406a"), ground: color("#1c1b20") });
  const material = bakedMaterial();
  group.add(new THREE.Mesh(b.geometry(), material));

  const sconceGlow = glowPoints(sconces.map((p) => [p[0], p[1] + 0.06, p[2]] as V3), color("#ffbf55"), 1.4, glowTex);
  group.add(sconceGlow.points);

  const sconceFull = sconceGlow.base.slice();
  sconceGlow.base.fill(0);

  const placeOdometer = (value: number) => {
    const digits = Math.max(6, String(value).length);
    const odometer = createOdometer(digits);
    odometer.group.position.set(ARCHIVE.x, 1.26, ARCHIVE.z + 0.12);
    odometer.group.rotation.x = -0.55;
    odometer.group.scale.setScalar(1.5);
    const span = digits * 0.108 + 0.1;
    const housing = new Builder();
    housing.box([-span / 2, -0.1, -0.12], [span / 2, 0.1, 0.0], color("#8a6a24"));
    housing.box([-span / 2 - 0.03, -0.12, -0.14], [span / 2 + 0.03, -0.1, 0.03], color(palette.gold));
    housing.box([-span / 2 - 0.03, 0.1, -0.14], [span / 2 + 0.03, 0.12, 0.03], color(palette.gold));
    housing.box([-span / 2, 0.028, 0.0], [span / 2, 0.1, 0.09], color("#8a6a24"));
    housing.box([-span / 2, -0.1, 0.0], [span / 2, -0.028, 0.09], color("#8a6a24"));
    housing.box([-span / 2 - 0.03, -0.035, 0.09], [span / 2 + 0.03, -0.025, 0.1], color(palette.gold));
    housing.box([-span / 2 - 0.03, 0.025, 0.09], [span / 2 + 0.03, 0.035, 0.1], color(palette.gold));
    odometer.group.add(new THREE.Mesh(housing.geometry(), litMaterial()));
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.094), new THREE.MeshLambertMaterial({ map: plateTexture() }));
    plate.position.set(ARCHIVE.x, 0.9, ARCHIVE.z + 0.4);
    group.add(odometer.group, plate);
    return odometer;
  };

  const hatchTop = aroundArchive(LADDER_ANGLE, LADDER.top - 0.1);
  const hatchPivot = new THREE.Group();
  hatchPivot.position.set(hatchTop.x - 0.62, LADDER.topY + 0.18, hatchTop.z);
  const hb = new Builder();
  hb.cylinder([0.62, 0, 0], 0.64, 0.64, 0.1, 12, color("#5d6680"), { caps: true });
  hb.box([0.45, -0.12, -0.05], [0.79, -0.02, 0.05], color("#c9a24a"));
  const hatch = new THREE.Mesh(hb.geometry(), litMaterial());
  hatchPivot.add(hatch);
  group.add(hatchPivot);
  const moonlight = new THREE.Mesh(new THREE.CircleGeometry(0.66, 16), new THREE.MeshBasicMaterial({ color: "#dfe7ff", fog: false }));
  moonlight.rotation.x = Math.PI / 2;
  moonlight.position.set(hatchTop.x, LADDER.topY + 1.5, hatchTop.z);
  moonlight.visible = false;
  group.add(moonlight);

  const hand = highFiveHand();
  group.add(hand);

  return { group, material, sconceGlow, sconceFull, placeOdometer, hatchPivot, moonlight, hand };
}
