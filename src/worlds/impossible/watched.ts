import { BoxGeometry, Frustum, Matrix4, Mesh, Sphere, Vector3, type Camera } from "three";
import type { Body } from "../../engine/physics3d";
import { block, collider, glow, lamp, room, stub, world, type Build, type V3 } from "./kit";
import { WATCHED, WATCHED_HOLES } from "./layout";

interface Piece {
  name: string;
  size: V3;
  spots: [number, number][];
  tint: string;
  at: number;
  calm: number;
  mesh: Mesh;
  body: Body;
  seen: boolean[];
}

const PIECES: { name: string; size: V3; tint: string; spots: [number, number][] }[] = [
  { name: "wardrobe", size: [1.5, 2.6, 0.8], tint: "plum-deep", spots: [[2.5, 3.9], [-3.6, 3.9], [3.7, -1]] },
  { name: "crate", size: [1, 1, 1], tint: "gold-deep", spots: [[-1.5, 0], [1, 2], [-3.6, -1.5]] },
  { name: "box", size: [0.8, 0.8, 0.8], tint: "turquoise", spots: [[1.5, -2], [-2, 2.5], [0.5, 0.6]] },
  { name: "bench", size: [2.2, 0.5, 0.6], tint: "dusk", spots: [[-0.5, -3.6], [0, 3.9], [-2.8, 1]] },
  { name: "post", size: [0.3, 2.4, 0.3], tint: "paper", spots: [[3.5, 2.5], [-3.8, 0.6], [2, -3.5]] },
];

const CALM = 0.35;

export function buildWatched(b: Build) {
  const shell = room(b, WATCHED);
  const entry = shell.frames.get(WATCHED_HOLES.entry)!;
  const exit = shell.frames.get(WATCHED_HOLES.exit)!;
  stub(b, entry, WATCHED_HOLES.entry.size, "gold-deep");
  stub(b, exit, WATCHED_HOLES.exit.size, "gold-deep");
  const [cx, , cz] = WATCHED.center;
  lamp(b, [1.4, 0.05, 1.4], [cx, shell.inner.y1 - 0.03, cz], "paper");
  const spot = (p: { size: V3 }, s: [number, number]): V3 => [cx + s[0], p.size[1] / 2, cz + s[1]];
  const pieces: Piece[] = PIECES.map((p) => {
    const at = spot(p, p.spots[0]);
    const mesh = block(b, p.size, at, p.tint, { outline: true, solid: false });
    const body = collider(b, p.size, at);
    if (p.name === "post") {
      const cap = new Mesh(new BoxGeometry(0.36, 0.2, 0.36), glow("gold"));
      cap.position.y = p.size[1] / 2 + 0.1;
      mesh.add(cap);
    }
    return { ...p, at: 0, calm: 0, mesh, body, seen: p.spots.map(() => false) };
  });
  const sphere = new Sphere();
  const frustum = new Frustum();
  const m = new Matrix4();
  const centre = (p: Piece, i: number) => world(b, spot(p, p.spots[i]));
  const near = (p: Piece, i: number, q: Vector3, pad: number) => {
    const c = centre(p, i);
    return Math.abs(q.x - c.x) < p.size[0] / 2 + pad && Math.abs(q.z - c.z) < p.size[2] / 2 + pad && q.y < c.y + p.size[1] / 2 + pad;
  };
  return {
    entry,
    exit,
    pieces,
    reset() {
      for (const p of pieces) p.seen.fill(false);
    },
    look(camera: Camera, projection: Matrix4) {
      frustum.setFromProjectionMatrix(m.multiplyMatrices(projection, camera.matrixWorldInverse));
      for (const p of pieces)
        for (let i = 0; i < p.spots.length; i++) {
          sphere.set(centre(p, i), Math.hypot(...p.size) / 2);
          if (frustum.intersectsSphere(sphere)) p.seen[i] = true;
        }
    },
    step(dt: number, blockers: Vector3[]) {
      for (const p of pieces) {
        const next = (p.at + 1) % p.spots.length;
        if (p.seen[p.at] || p.seen[next]) {
          p.calm = 0;
          continue;
        }
        p.calm += dt;
        if (p.calm < CALM || blockers.some((q) => near(p, next, q, 0.55))) continue;
        p.at = next;
        p.calm = 0;
        const c = centre(p, next);
        p.mesh.position.copy(c);
        p.body.position.copy(c);
        p.body.previous.position.copy(c);
        p.body.stamp = -1;
      }
    },
    layout: () => pieces.map((p) => p.at).join(""),
  };
}
