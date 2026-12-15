import { BoxGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, Vector3, type BufferGeometry } from "three";
import { box, frameQuaternion, type Body } from "../../../engine/physics3d";
import { color, faceted, paint } from "../../../engine/style";
import type { Builder, Spot } from "../kit/types";
import type { darkness } from "./lodestone-lamps";

type Dark = ReturnType<typeof darkness>;

export interface Frame3 {
  at: Vector3;
  up: Vector3;
  q: Quaternion;
}

export const framed = (spot: Spot, forward: Vector3): Frame3 => ({ at: spot.at.clone(), up: spot.up.clone(), q: frameQuaternion(spot.up, forward.clone().projectOnPlane(spot.up).normalize()) });

export const offset = (f: Frame3, x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(f.q).add(f.at);

const slabGeo = (b: Builder, w: number, h: number, d: number, tint: string) => {
  const key = `tick-slab-${w}-${h}-${d}-${tint}`;
  let g = b.kit.shared.get(key);
  if (!g) b.kit.shared.set(key, (g = paint(faceted(new BoxGeometry(w, h, d)), tint, 0.08, (c) => (c.y > h / 2 - 0.01 && (Math.abs(c.x) > w / 2 - 0.22 || Math.abs(c.z) > d / 2 - 0.22) ? color("seafoam") : null))));
  return g;
};

export function slab(b: Builder, dark: Dark, f: Frame3, size: [number, number, number], tint = "lagoon-deep", name = "tick-slab") {
  const [w, h, d] = size;
  const center = f.at.clone().addScaledVector(f.up, -h / 2);
  const body = b.still(box(w, h, d), center, f.q, { name });
  const mesh = new Mesh(slabGeo(b, w, h, d, tint), dark.lamp("#ffffff", { vertexColors: true, glow: 0.03, rim: 0.4 }));
  mesh.position.copy(center);
  mesh.quaternion.copy(f.q);
  b.add(mesh);
  return { body, mesh };
}

export const GATE = { fill: 0.6 };

export interface Ring {
  at: Vector3;
  up: Vector3;
  radius: number;
}

export interface GateOptions {
  window: number;
  tint: string;
  pips: number;
  rings: Ring[];
  held?: () => boolean;
}

export interface Gate {
  left: number;
  readonly open: boolean;
  trigger(): void;
  close(): void;
  platform(f: Frame3, size: [number, number, number], name: string): Body;
}

const pipGeo = (b: Builder) => {
  let g = b.kit.shared.get("tick-pip") as BufferGeometry | undefined;
  if (!g) b.kit.shared.set("tick-pip", (g = new OctahedronGeometry(0.075, 0)));
  return g;
};

export function gate(b: Builder, dark: Dark, o: GateOptions): Gate {
  const parts: { body: Body; solid: Mesh; ghost: Mesh }[] = [];
  const ghostMat = new MeshBasicMaterial({ color: color(o.tint), transparent: true, opacity: 0.12, depthWrite: false });
  const pipMat = new MeshBasicMaterial({ color: color(o.tint) });
  const bright = color(o.tint);
  const blink = color("cream");
  const rings = o.rings;
  const pips = new InstancedMesh(pipGeo(b), pipMat, Math.max(1, o.pips * rings.length));
  const m = new Matrix4();
  const q = new Quaternion();
  const one = new Vector3(1, 1, 1);
  rings.forEach((ring, j) => {
    const f = framed({ at: ring.at, up: ring.up }, new Vector3(1, 0.3, 0.2));
    for (let k = 0; k < o.pips; k++) {
      const a = (k / o.pips) * Math.PI * 2;
      const p = offset(f, Math.cos(a) * ring.radius, 0.08, Math.sin(a) * ring.radius);
      q.copy(f.q);
      pips.setMatrixAt(k * rings.length + j, m.compose(p, q, one));
    }
  });
  pips.instanceMatrix.needsUpdate = true;
  pips.computeBoundingSphere();
  pips.count = 0;
  b.add(pips);

  let open = false;
  let age = 0;
  const set = (next: boolean) => {
    if (next === open) return;
    open = next;
    age = 0;
    for (const p of parts) {
      if (open) b.world.add(p.body);
      else b.world.remove(p.body);
      p.solid.visible = open;
      p.ghost.visible = !open;
    }
  };

  const g: Gate = {
    left: 0,
    get open() {
      return open;
    },
    trigger() {
      g.left = o.window;
      set(true);
    },
    close() {
      g.left = 0;
      set(false);
    },
    platform(f, size, name) {
      const s = slab(b, dark, f, size, "lagoon-deep", name);
      const ghost = new Mesh(s.mesh.geometry, ghostMat);
      ghost.position.copy(s.mesh.position);
      ghost.quaternion.copy(s.mesh.quaternion);
      b.add(ghost);
      s.mesh.visible = false;
      b.world.remove(s.body);
      parts.push({ body: s.body, solid: s.mesh, ghost });
      return s.body;
    },
  };

  b.step(({ h }) => {
    if (o.held?.()) g.left = o.window;
    else g.left = Math.max(0, g.left - h);
    set(g.left > 0);
  });

  b.frame((dt, t) => {
    age += dt;
    const fill = open && !b.reduced ? Math.ceil(Math.min(1, age / GATE.fill) * o.pips) : o.pips;
    const lit = Math.min(fill, Math.ceil((g.left / o.window) * o.pips - 1e-6));
    pips.count = lit * rings.length;
    const late = open && g.left < o.window * 0.3 && !o.held?.();
    pipMat.color.copy(late && !b.reduced && Math.sin(t * 18) > 0 ? blink : bright);
    const pop = b.reduced ? 1 : Math.min(1, 0.55 + age * 3);
    for (const p of parts) if (open) p.solid.scale.setScalar(pop);
  });
  return g;
}

export interface Plate {
  pressed(bodies: Body[], feet: Vector3): boolean;
  holds(bodies: Body[]): boolean;
  glow(on: boolean): void;
}

export function plate(b: Builder, dark: Dark, f: Frame3, half: number, rim: number, tint: string): Plate {
  const wall = 0.18;
  slab(b, dark, f, [half * 2 + wall * 2, 0.14, half * 2 + wall * 2], "dusk", "tick-plate");
  for (const [x, z, w, d] of [
    [half + wall / 2, 0, wall, half * 2 + wall * 2],
    [-half - wall / 2, 0, wall, half * 2 + wall * 2],
    [0, half + wall / 2, half * 2, wall],
    [0, -half - wall / 2, half * 2, wall],
  ]) {
    const top = { at: offset(f, x, rim, z), up: f.up, q: f.q };
    slab(b, dark, top, [w, rim, d], "dusk", "tick-rim");
  }
  const padMat = new MeshBasicMaterial({ color: color("ink") });
  const pad = new Mesh(new BoxGeometry(half * 1.7, 0.03, half * 1.7), padMat);
  pad.position.copy(offset(f, 0, 0.015, 0));
  pad.quaternion.copy(f.q);
  b.add(pad);
  const lit = color(tint);
  const off = color("ink");
  const inv = f.q.clone().invert();
  const local = new Vector3();
  const inside = (p: Vector3, top: number) => {
    local.copy(p).sub(f.at).applyQuaternion(inv);
    return Math.abs(local.x) < half && Math.abs(local.z) < half && local.y > -0.05 && local.y < top;
  };
  return {
    pressed: (bodies, feet) => inside(feet, 0.35) || bodies.some((body) => inside(body.position, 0.9)),
    holds: (bodies) => bodies.some((body) => !body.held && inside(body.position, 0.9)),
    glow: (on) => void padMat.color.copy(on ? lit : off),
  };
}
