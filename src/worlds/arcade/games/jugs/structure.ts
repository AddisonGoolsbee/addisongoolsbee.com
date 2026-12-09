import { UNITS_PER_CM } from "./geometry";

export type NodeId = number | "plinth" | "floor";

export interface Contact {
  a: NodeId;
  b: NodeId;
  y: number;
}

export interface Pose {
  id: number;
  x: number;
  y: number;
  angle: number;
  top: number;
  fill: number;
  gilded: boolean;
}

export interface Bounds {
  left: number;
  right: number;
  top: number;
}

export interface Features {
  heightCm: number;
  standing: number;
  cantilevers: number[];
  corners: number;
  inverted: number;
  bridges: number;
  heavyOverLight: number;
  gildedTop: boolean;
}

const TAU = Math.PI * 2;

export function standingSet(ids: number[], contacts: Contact[]): Set<number> {
  const grounded = new Set<number>();
  const links = new Map<NodeId, NodeId[]>();
  for (const c of contacts) {
    if (c.a === "floor" && typeof c.b === "number") grounded.add(c.b);
    if (c.b === "floor" && typeof c.a === "number") grounded.add(c.a);
    links.set(c.a, [...(links.get(c.a) ?? []), c.b]);
    links.set(c.b, [...(links.get(c.b) ?? []), c.a]);
  }
  const known = new Set(ids);
  const seen = new Set<number>();
  const queue: NodeId[] = ["plinth"];
  while (queue.length) {
    for (const next of links.get(queue.shift()!) ?? []) {
      if (typeof next !== "number" || !known.has(next) || grounded.has(next) || seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

export function supportsOf(pose: Pose, contacts: Contact[]): NodeId[] {
  const out = new Set<NodeId>();
  for (const c of contacts) {
    const other = c.a === pose.id ? c.b : c.b === pose.id ? c.a : undefined;
    if (other !== undefined && c.y > pose.y + 4) out.add(other);
  }
  return [...out];
}

export const normalAngle = (angle: number) => ((angle % TAU) + TAU) % TAU;

export function orientation(angle: number): "upright" | "inverted" | "lying" | "corner" {
  const a = normalAngle(angle);
  const toQuarter = Math.abs(a / (Math.PI / 2) - Math.round(a / (Math.PI / 2))) * 90;
  if (toQuarter > 20) return "corner";
  const quarter = Math.round(a / (Math.PI / 2)) % 4;
  return quarter === 0 ? "upright" : quarter === 2 ? "inverted" : "lying";
}

export function analyze(poses: Pose[], contacts: Contact[], plinth: Bounds): Features {
  const standing = standingSet(
    poses.map((p) => p.id),
    contacts,
  );
  const up = poses.filter((p) => standing.has(p.id));
  const byId = new Map(poses.map((p) => [p.id, p]));
  const features: Features = {
    heightCm: 0,
    standing: up.length,
    cantilevers: [],
    corners: 0,
    inverted: 0,
    bridges: 0,
    heavyOverLight: 0,
    gildedTop: false,
  };
  let highest: Pose | undefined;
  for (const p of up) {
    if (!highest || p.top < highest.top) highest = p;
    const overhang = Math.max(plinth.left - p.x, p.x - plinth.right);
    if (overhang > 6 * UNITS_PER_CM) features.cantilevers.push(Math.round(overhang / UNITS_PER_CM));
    const o = orientation(p.angle);
    if (o === "corner") features.corners++;
    if (o === "inverted") features.inverted++;
    const below = supportsOf(p, contacts);
    const jugsBelow = below.filter((s): s is number => typeof s === "number" && standing.has(s));
    if (jugsBelow.length >= 2 && !below.includes("plinth")) features.bridges++;
    if (p.fill >= 0.8 && jugsBelow.length > 0 && !below.includes("plinth") && jugsBelow.every((s) => byId.get(s)!.fill <= 0.1)) {
      features.heavyOverLight++;
    }
  }
  if (highest) {
    features.heightCm = Math.max(0, Math.round((plinth.top - highest.top) / UNITS_PER_CM));
    features.gildedTop = highest.gilded;
  }
  return features;
}
