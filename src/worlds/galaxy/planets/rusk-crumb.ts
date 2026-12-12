import { BoxGeometry, Group, Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry } from "three";
import { box, type Body } from "../../../engine/physics3d";
import { color, faceted, paint, withOutline } from "../../../engine/style";
import type { Builder, Spot } from "../kit/types";

export const CRUMB = { thick: 0.5, fall: 1.3, crack: 0.05 };

export interface Tile {
  body: Body;
  top: Spot;
  delay: number;
  state: "solid" | "shake" | "fall";
  t: number;
  view: Group;
  pieces: Mesh[];
  home: Vector3[];
  base: Vector3;
  side: Vector3;
}

export const basis = (up: Vector3, along: Vector3) => {
  const y = up.clone().normalize();
  const x = along.clone().projectOnPlane(y).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)));
};

function geometry(b: Builder, key: string, make: () => BufferGeometry) {
  let g = b.kit.shared.get(key);
  if (!g) b.kit.shared.set(key, (g = make()));
  return g;
}

const near = (v: number, at: number, half: number) => Math.abs(Math.abs(v) - at) < half;

function biscuit(w: number, h: number, d: number, tint: string, trim: string, dots: string) {
  const g = new BoxGeometry(w, h, d, 5, 1, 5);
  const t = color(trim);
  const k = color(dots);
  return paint(faceted(g), tint, 0.07, (c) => {
    if (c.y < h / 2 - 0.01) return null;
    if (Math.abs(c.x) > w * 0.3 || Math.abs(c.z) > d * 0.3) return t;
    return (near(c.x, w / 5, w / 10) && near(c.z, d / 5, d / 10)) || (Math.abs(c.x) < w / 10 && Math.abs(c.z) < d / 10) ? k : null;
  });
}

export function crumbs(b: Builder, name: string, reach: number) {
  const tiles: Tile[] = [];
  const amp = b.reduced ? 0.015 : 0.05;
  const turn = b.reduced ? 0 : 1;

  const still = (top: Spot, along: Vector3, w: number, d: number, h: number) => {
    const q = basis(top.up, along);
    return { q, body: b.still(box(w, h, d), top.at.clone().addScaledVector(top.up, -h / 2), q, { name }) };
  };

  const solid = (top: Spot, along: Vector3, w: number, d: number, o: { tint: string; trim: string; dots: string; h?: number }) => {
    const h = o.h ?? CRUMB.thick;
    const { q, body } = still(top, along, w, d, h);
    const key = `${name}:solid:${w}:${d}:${h}:${o.tint}`;
    const mesh = withOutline(new Mesh(geometry(b, key, () => biscuit(w, h, d, o.tint, o.trim, o.dots).translate(0, -h / 2, 0)), b.kit.lit));
    mesh.position.copy(top.at);
    mesh.quaternion.copy(q);
    b.add(mesh);
    return body;
  };

  const crumb = (top: Spot, along: Vector3, w: number, d: number, o: { tint: string; delay: number }) => {
    const h = CRUMB.thick;
    const { q, body } = still(top, along, w, d, h);
    const gap = CRUMB.crack;
    const pw = w / 2 - gap;
    const pd = d / 2 - gap;
    const piece = geometry(b, `${name}:crumb:${w}:${d}:${o.tint}`, () => paint(faceted(new BoxGeometry(pw, h, pd)), o.tint, 0.1, (c) => (c.y > h / 2 - 0.01 && (Math.abs(c.x) > pw * 0.35 || Math.abs(c.z) > pd * 0.35) ? color("paper") : null)));
    const view = new Group();
    view.position.copy(top.at);
    view.quaternion.copy(q);
    const pieces: Mesh[] = [];
    const home: Vector3[] = [];
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const m = withOutline(new Mesh(piece, b.kit.lit));
      m.position.set((sx * w) / 4, -h / 2, (sz * d) / 4);
      home.push(m.position.clone());
      pieces.push(m);
      view.add(m);
    }
    b.add(view);
    const tile: Tile = { body, top, delay: o.delay, state: "solid", t: 0, view, pieces, home, base: top.at.clone(), side: along.clone().projectOnPlane(top.up).normalize() };
    tiles.push(tile);
    return tile;
  };

  const restore = (tile: Tile) => {
    if (tile.state === "fall") b.world.add(tile.body);
    tile.state = "solid";
    tile.t = 0;
    tile.view.visible = true;
    tile.view.position.copy(tile.base);
    tile.pieces.forEach((p, i) => {
      p.position.copy(tile.home[i]);
      p.rotation.set(0, 0, 0);
      p.scale.setScalar(1);
    });
  };

  let fallen = 0;
  b.step(({ h }) => {
    const c = b.character;
    if (fallen && c.body.position.distanceToSquared(b.planet.center) > reach * reach) {
      tiles.forEach(restore);
      fallen = 0;
    }
    const ground = c.grounded ? c.ground?.body : undefined;
    for (const tile of tiles) {
      if (tile.state === "solid") {
        if (ground === tile.body) {
          tile.state = "shake";
          tile.t = 0;
        }
        continue;
      }
      tile.t += h;
      if (tile.state === "shake" && tile.t >= tile.delay) {
        b.world.remove(tile.body);
        tile.state = "fall";
        tile.t = 0;
        fallen++;
      }
    }
  });

  b.frame((_dt, t) => {
    for (const tile of tiles) {
      if (tile.state === "shake") {
        const k = tile.t / tile.delay;
        tile.view.position.copy(tile.base).addScaledVector(tile.side, amp * (0.4 + k) * Math.sin(t * 47 + tile.base.x));
        tile.view.position.addScaledVector(tile.top.up, -0.04 * k);
      } else if (tile.state === "fall" && tile.view.visible) {
        const f = tile.t;
        if (f > CRUMB.fall) {
          tile.view.visible = false;
          continue;
        }
        const drop = 4.5 * f * f;
        const spread = 1 + 0.5 * f;
        const fade = Math.max(0.01, 1 - (f / CRUMB.fall) ** 2);
        tile.pieces.forEach((p, i) => {
          const home = tile.home[i];
          p.position.set(home.x * spread, home.y - drop * (0.85 + 0.1 * i), home.z * spread);
          p.rotation.set(home.z * f * 2.4 * turn, 0, -home.x * f * 2.4 * turn);
          p.scale.setScalar(fade);
        });
      }
    }
  });

  b.reset(() => {
    tiles.forEach(restore);
    fallen = 0;
  });
  const key = `${b.planet.id}Crumbled`;
  b.status(() => ({ [key]: fallen }));

  return { tiles, solid, crumb };
}
