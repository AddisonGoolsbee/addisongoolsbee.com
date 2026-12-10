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

export interface Overhang {
  x: number;
  y: number;
  edge: number;
  cm: number;
}

export interface Features {
  heightCm: number;
  standing: number;
  overhangs: Overhang[];
  corners: number;
  inverted: number;
  bridges: number;
  heavyOverLight: number;
  gildedTop: boolean;
}

const TAU = Math.PI * 2;
export const MIN_OVERHANG_CM = 6;

export function overhangOf(x: number, y: number, plinth: Bounds): Overhang | undefined {
  const edge = x < plinth.left ? plinth.left : x > plinth.right ? plinth.right : undefined;
  if (edge === undefined) return undefined;
  const cm = Math.round(Math.abs(x - edge) / UNITS_PER_CM);
  return cm > MIN_OVERHANG_CM ? { x, y, edge, cm } : undefined;
}

const PLINTH_TOP_SLACK = 6;

interface Support {
  node: NodeId;
  y: number;
}

const carries = (pose: Pose, y: number) => y > pose.y + Math.max(4, (pose.y - pose.top) / 2);

function supportsByJug(poses: Pose[], contacts: Contact[]) {
  const byId = new Map(poses.map((p) => [p.id, p]));
  const supports = new Map<number, Support[]>(poses.map((p) => [p.id, []]));
  const floored = new Set<number>();
  for (const c of contacts) {
    for (const [top, base] of [
      [c.a, c.b],
      [c.b, c.a],
    ]) {
      const pose = typeof top === "number" ? byId.get(top) : undefined;
      if (!pose) continue;
      if (base === "floor") floored.add(pose.id);
      if (carries(pose, c.y)) supports.get(pose.id)!.push({ node: base, y: c.y });
    }
  }
  return { supports, floored };
}

export function standingSet(poses: Pose[], contacts: Contact[], plinth: Bounds): Set<number> {
  const { supports, floored } = supportsByJug(poses, contacts);
  const onTop = (s: Support) => s.node === "plinth" && s.y <= plinth.top + PLINTH_TOP_SLACK;
  const candidates = new Set(poses.filter((p) => p.y < plinth.top && !floored.has(p.id) && supports.get(p.id)!.length).map((p) => p.id));
  for (let shrank = true; shrank; ) {
    shrank = false;
    for (const id of candidates) {
      if (supports.get(id)!.every((s) => onTop(s) || (typeof s.node === "number" && candidates.has(s.node)))) continue;
      candidates.delete(id);
      shrank = true;
    }
  }
  const standing = new Set<number>();
  for (let grew = true; grew; ) {
    grew = false;
    for (const id of candidates) {
      if (standing.has(id) || !supports.get(id)!.some((s) => onTop(s) || (typeof s.node === "number" && standing.has(s.node)))) continue;
      standing.add(id);
      grew = true;
    }
  }
  return standing;
}

export function supportsOf(pose: Pose, contacts: Contact[]): NodeId[] {
  const out = new Set<NodeId>();
  for (const c of contacts) {
    const other = c.a === pose.id ? c.b : c.b === pose.id ? c.a : undefined;
    if (other !== undefined && carries(pose, c.y)) out.add(other);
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
  const standing = standingSet(poses, contacts, plinth);
  const up = poses.filter((p) => standing.has(p.id));
  const byId = new Map(poses.map((p) => [p.id, p]));
  const features: Features = {
    heightCm: 0,
    standing: up.length,
    overhangs: [],
    corners: 0,
    inverted: 0,
    bridges: 0,
    heavyOverLight: 0,
    gildedTop: false,
  };
  let highest: Pose | undefined;
  for (const p of up) {
    if (!highest || p.top < highest.top) highest = p;
    const overhang = overhangOf(p.x, p.y, plinth);
    if (overhang) features.overhangs.push(overhang);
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
