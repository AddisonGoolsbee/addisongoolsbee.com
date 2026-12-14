import { Box3, LatheGeometry, Quaternion, Vector2, Vector3 } from "three";
import { TriMesh, World, box, convex, sphere, zone, type Body } from "../../engine/physics3d";
import { BUBBLE, CAP, OMEGA, R_NECK, R_WALL, R_WATER, ROWS, SIDES, TILE_DEPTH, Z_BASE, Z_CAP, Z_NECK, Z_SHOULDER, Z_WET, radial, standing, tileWidth } from "./layout";

export const PROFILE: [number, number][] = [
  [0, Z_BASE],
  [10.5, Z_BASE],
  [13.1, Z_BASE + 0.35],
  [R_WALL, Z_BASE + 1.3],
  [R_WALL, Z_SHOULDER],
  [R_NECK + 0.35, Z_NECK - 0.5],
  [R_NECK, Z_NECK],
  [R_NECK, Z_CAP + CAP.thick + 0.5],
  [R_NECK + 0.5, Z_CAP + CAP.thick + 0.9],
];

export function shellGeometry(segments = 40) {
  const g = new LatheGeometry(
    PROFILE.map(([r, z]) => new Vector2(r, z)),
    segments,
  );
  g.rotateX(Math.PI / 2);
  return g;
}

export interface Tile {
  body: Body;
  phi: number;
  z: number;
}

export interface Bubble {
  body: Body;
  phi: number;
  z: number;
  r: number;
  age: number;
  live: boolean;
  seed: number;
}

const PARK = new Vector3(0, 0, -200);

export function createPhysics() {
  const region = new Box3(new Vector3(-R_WALL - 1.6, -R_WALL - 1.6, Z_BASE - 1.6), new Vector3(R_WALL + 1.6, R_WALL + 1.6, Z_CAP + 1.2));
  const world = new World({ gravity: [zone.spin(new Vector3(), new Vector3(0, 0, 1), OMEGA, region)] });
  const shell = world.addMesh(TriMesh.fromGeometry(shellGeometry(), undefined, { friction: 0.7, restitution: 0.1 }));

  const tiles: Tile[] = [];
  const length = (Z_WET - Z_BASE) / ROWS;
  const width = tileWidth();
  const q = new Quaternion();
  for (let k = 0; k < SIDES; k++) {
    const phi = (k / SIDES) * Math.PI * 2;
    standing(phi, q);
    for (let row = 0; row < ROWS; row++) {
      const z = Z_BASE + (row + 0.5) * length;
      const body = world.add({
        shape: box(width, TILE_DEPTH, length + 0.02),
        kind: "static",
        position: radial(phi, R_WATER + TILE_DEPTH / 2, z),
        quaternion: q,
        friction: 0.55,
        restitution: 0.05,
        name: "water",
      });
      tiles.push({ body, phi, z });
    }
  }

  const rim: Vector3[] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    for (const z of [0, CAP.thick]) rim.push(new Vector3(Math.cos(a) * CAP.radius, Math.sin(a) * CAP.radius, z));
  }
  const hull = convex(rim);
  const cap = world.add({ shape: hull.shape, kind: "kinematic", position: capPose(0), friction: 0.8, name: "cap" });

  const bubbles: Bubble[] = [0, 1, 2].map((i) => ({
    body: world.add({ shape: sphere(BUBBLE.radius), kind: "kinematic", position: PARK.clone().setX(i * 5), friction: 0.9, restitution: 0, name: "bubble" }),
    phi: BUBBLE.phi,
    z: BUBBLE.z,
    r: R_WATER + BUBBLE.radius + 0.15,
    age: 0,
    live: false,
    seed: i,
  }));

  return { world, shell, tiles, cap, bubbles, park: PARK };
}

export type InsidePhysics = ReturnType<typeof createPhysics>;

const target = new Vector3();
const still = new Quaternion();

export function stepBubbles(p: InsidePhysics, clock: { t: number; next: number }, h: number, onPop: (b: Bubble) => void) {
  clock.t += h;
  if (clock.t >= clock.next) {
    const free = p.bubbles.find((b) => !b.live);
    if (free) {
      free.live = true;
      free.age = 0;
      free.r = R_WATER + BUBBLE.radius + 0.15;
      free.seed = (free.seed * 7 + 3) % 11;
      free.phi = BUBBLE.phi + (free.seed / 11 - 0.5) * 0.05;
      free.z = BUBBLE.z + (free.seed / 11 - 0.5) * 0.6;
      free.body.teleport(radial(free.phi, free.r, free.z, target));
    }
    clock.next = clock.t + BUBBLE.every;
  }
  for (const b of p.bubbles) {
    if (!b.live) {
      b.body.velocity.set(0, 0, 0);
      continue;
    }
    b.age += h;
    b.r -= BUBBLE.speed * h * Math.min(1, 0.35 + b.age);
    const sway = Math.sin(b.age * 2.1 + b.seed) * 0.012;
    b.phi += sway * h * 4;
    if (b.r <= BUBBLE.pop) {
      b.live = false;
      onPop(b);
      b.body.teleport(p.park.clone().setX(b.seed * 5));
      continue;
    }
    b.body.drive(radial(b.phi, b.r, b.z, target), still, h);
  }
}

export const capPose = (turned: number, out = new Vector3()) => out.set(0, 0, Z_CAP + CAP.thick / 2 + (CAP.pitch * turned) / (Math.PI * 2));
