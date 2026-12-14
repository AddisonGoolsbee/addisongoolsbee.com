import { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, Mesh, OctahedronGeometry, Quaternion, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { convex, sphere, zone, type Body } from "../../../engine/physics3d";
import { faceted, paint, rock, withOutline } from "../../../engine/style";
import { halo, orient } from "../kit/art";
import { G, beside, facing, lift, on, toward } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { CRUMBLE, TICK, WICK } from "../layout";

const C = CRUMBLE.center;
const R = CRUMBLE.radius;
const CORE = CRUMBLE.core;
export const TILE = { thick: 0.4, stand: 0.35, shake: 0.6, fall: 11, top: 6, rest: 0.9, mend: 2 };
export const ARRIVE = facing(C, TICK.center, 0.5);
export const HOME = facing(C, WICK.center, 0.2);
export const SEED = toward(C, TICK.center).negate();

export type TileState = "set" | "shake" | "fall" | "down";

interface Tile {
  dir: Vector3;
  points: Vector3[];
  r0: number;
  body: Body;
  mesh: Mesh;
  state: TileState;
  t: number;
  r: number;
  v: number;
  fixed: boolean;
}

export function tileFaces() {
  const g = new IcosahedronGeometry(R, 1);
  const pos = g.getAttribute("position");
  const faces: Vector3[][] = [];
  for (let i = 0; i < pos.count; i += 3) faces.push([0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, i + k)));
  g.dispose();
  return faces;
}

function prism(face: Vector3[]) {
  const inner = face.map((p) => p.clone().multiplyScalar((R - TILE.thick) / R));
  return [...face, ...inner];
}

function tileGeometry(points: Vector3[]) {
  const [a, b, c, d, e, f] = points;
  const tris = [a, b, c, f, e, d, a, d, e, a, e, b, b, e, f, b, f, c, c, f, d, c, d, a];
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(tris.flatMap((p) => [p.x, p.y, p.z]), 3));
  g.computeVertexNormals();
  return g;
}

export const crumble: Planet = {
  id: "crumble",
  name: "Crumble",
  region: "open",
  center: C,
  size: R,
  build(b) {
    b.zone(zone.sphere(C, R, { g: G, range: 9, name: "crumble" }));
    b.still(sphere(CORE), C);
    const core = new Mesh(faceted(rock(CORE, 41.2, 1, 0.1, 1)), b.kit.glow("berry"));
    core.position.copy(C);
    b.add(core);
    const glow = halo("gold", CORE + 1.2, 0.35);
    glow.position.copy(C);
    b.add(glow);

    const q = new Quaternion();
    const tiles: Tile[] = tileFaces().map((face, i) => {
      const points = prism(face);
      const hull = convex(points.map((p) => p.clone()));
      const dir = hull.center.clone().normalize();
      const fixed = dir.angleTo(HOME) < 0.42;
      const geometry = paint(faceted(tileGeometry(points.map((p) => p.clone().sub(hull.center)))), fixed ? "gold-deep" : i % 3 ? "paper-dim" : "moon", 0.08);
      const mesh = withOutline(new Mesh(geometry, b.kit.lit));
      const body = b.body({ shape: hull.shape, kind: "kinematic", position: C.clone().add(hull.center), friction: 0.9, restitution: 0.05, grabbable: false, name: `crumble-${i}` });
      b.world.bind(body, mesh);
      b.add(mesh);
      return { dir, points, r0: hull.center.length(), body, mesh, state: "set" as TileState, t: 0, r: hull.center.length(), v: 0, fixed };
    });
    const shell = withOutline(new Mesh(mergeGeometries(tiles.map((t) => t.mesh.geometry.clone().translate(C.x + t.dir.x * t.r0, C.y + t.dir.y * t.r0, C.z + t.dir.z * t.r0))), b.kit.lit));
    shell.visible = false;
    b.add(shell);
    b.sky((on) => {
      const whole = on && tiles.every((t) => t.state === "set");
      shell.visible = whole;
      for (const t of tiles) t.mesh.visible = !whole;
    });

    b.arrival(b.spot("tick", on(C, R, ARRIVE)));
    b.bloom({ id: "crumble-home", pad: on(C, R, HOME), to: "wick:crumble", tint: "crystal" });
    b.spot("wick", beside(C, R, HOME, 0.9));
    b.hazard({ kind: "magma", at: C, radius: CORE, hit: (feet) => feet.distanceTo(C) < CORE + 0.15, looks: () => "a molten core, glowing" });
    const seedSpot: Spot = lift(on(C, CORE, SEED), TILE.rest + 0.2);
    const piece = b.piece("crumble", "Crumble", seedSpot);
    const seed = new Mesh(faceted(new OctahedronGeometry(0.22, 0)), b.kit.glow(piece.finished ? "paper-dim" : "gold"));
    orient(seed, seedSpot);
    b.add(seed);

    const stop = (t: Tile) => (t.r0 * (CORE + TILE.rest)) / R;
    const at = new Vector3();
    const settle = (t: Tile) => {
      const s = t.r / t.r0;
      b.world.unbind(t.mesh);
      b.world.remove(t.body);
      const hull = convex(t.points.map((p) => p.clone().multiplyScalar(s)));
      t.body = b.still(hull.shape, C.clone().addScaledVector(t.dir, t.r));
      t.state = "down";
    };
    const mend = () => {
      for (const t of tiles) {
        if (t.state === "set") continue;
        if (t.state === "down") {
          b.world.remove(t.body);
          t.body = b.body({ shape: convex(t.points.map((p) => p.clone())).shape, kind: "kinematic", position: C.clone().addScaledVector(t.dir, t.r0), friction: 0.9, restitution: 0.05, grabbable: false });
          b.world.bind(t.body, t.mesh);
        }
        t.state = "set";
        t.t = 0;
        t.r = t.r0;
        t.v = 0;
        t.body.teleport(C.clone().addScaledVector(t.dir, t.r0), q);
      }
    };
    let away = 0;
    b.step(({ h }) => {
      const ground = b.character.grounded ? b.character.ground?.body : undefined;
      away = b.character.feet.distanceTo(C) > R + 8 ? away + h : 0;
      if (away > TILE.mend) mend();
      for (const t of tiles) {
        if (t.state === "set") {
          if (t.fixed) continue;
          t.t = ground === t.body ? t.t + h : Math.max(0, t.t - h * 0.5);
          if (t.t > TILE.stand) {
            t.state = "shake";
            t.t = 0;
            b.note("crumble:shake");
          }
        } else if (t.state === "shake") {
          t.t += h;
          if (t.t > TILE.shake) {
            t.state = "fall";
            b.note("crumble:fall");
          }
        } else if (t.state === "fall") {
          t.v = Math.min(TILE.top, t.v + TILE.fall * h);
          t.r = Math.max(stop(t), t.r - t.v * h);
          t.body.drive(at.copy(C).addScaledVector(t.dir, t.r), q, h);
          if (t.r <= stop(t)) settle(t);
        }
      }
      if (!piece.finished && b.character.body.position.clone().addScaledVector(b.character.up, -b.character.ride * 0.4).distanceTo(seedSpot.at) < 1.2) piece.done();
    });
    b.reset(mend);
    b.frame((_dt, time) => {
      for (const t of tiles) {
        const s = t.r / t.r0;
        t.mesh.scale.setScalar(s);
        if (t.state === "shake" && !b.reduced) t.mesh.position.addScaledVector(t.dir, Math.sin(time * 60) * 0.04);
        if (t.state === "down") t.mesh.position.copy(C).addScaledVector(t.dir, t.r);
      }
      seed.rotation.y = b.reduced ? 0 : time * 1.5;
      seed.material = b.kit.glow(piece.finished ? "paper-dim" : "gold");
    });
    b.status(() => ({ crumbleDown: tiles.filter((t) => t.state === "down").length, crumbleFalling: tiles.filter((t) => t.state === "fall").length }));
  },
};
