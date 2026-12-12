import { boost, mul, origin, rotation, type M3 } from "../../engine/hyper/lorentz";
import { TILE, Tiling, edgeAngle, vertexAngle, type Cell } from "../../engine/hyper/tiling";
import type { Wall } from "../../engine/hyper/space";
import { ENTRANCE, R, type EdgeKind } from "./layout";

export interface Placed {
  name: string;
  local: M3;
}

export interface Pickup {
  id: string;
  label: string;
  part: string;
  cell: string;
  local: M3;
  y: number;
}

export interface Plan {
  edges: Map<string, EdgeKind>;
  floors: Map<string, string>;
  noPost: Set<string>;
  decor: Map<string, Placed[]>;
  walls: Map<string, Wall[]>;
  pickups: Pickup[];
  pentagon: string[];
  behind: string;
  plinth: string;
  gallery: string[];
  hall: string[];
  ring: string[];
  jug: { cell: string; local: M3 };
}

export const SPIRE = { column: 0.62, top: 4.2, steps: 12, rise: 0.35, inner: 0.95, outer: 1.95, width: 0.8, needle: 12 };
export const PLINTH = { half: 0.6, top: 1.14, step: 0.4 };
export const ROW = { start: 0.72, spacing: 0.28, offset: 0.2, center: 5.6, side: 4.3 };

export const pair = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const at = (angle: number, distance: number) => mul(rotation(angle), boost(distance, 0));

function around(t: Tiling, start: Cell, vertex: number) {
  const cells = [start];
  const exits = [vertex];
  const backs = [(vertex + 1) % 4];
  let c = start;
  let e = vertex;
  for (let i = 0; i < 4; i++) {
    const n = t.neighbor(c, e);
    const b = n.next.indexOf(c);
    c = n;
    e = (b + 3) % 4;
    cells.push(c);
    exits.push(e);
    backs.push(b);
  }
  return { cells, exits, backs };
}

function straight(t: Tiling, start: Cell, edge: number, n: number) {
  const cells = [start];
  const exits = [edge];
  let c = start;
  let e = edge;
  for (let i = 0; i < n; i++) {
    const next = t.neighbor(c, e);
    const b = next.next.indexOf(c);
    c = next;
    e = (b + 2) % 4;
    cells.push(c);
    exits.push(e);
  }
  return { cells, exits };
}

const kleinOf = (local: M3): [number, number] => {
  const p = origin(local);
  return [(p[0] / p[2]) * R, (p[1] / p[2]) * R];
};

export function makePlan(t: Tiling): Plan {
  const plan: Plan = { edges: new Map(), floors: new Map(), noPost: new Set(), decor: new Map(), walls: new Map(), pickups: [], pentagon: [], behind: "", plinth: "", gallery: [], hall: [], ring: [], jug: { cell: "", local: new Float64Array(9) } };
  const root = t.root;
  const edge = (a: Cell, e: number, kind: EdgeKind) => plan.edges.set(pair(a.key, t.neighbor(a, e).key), kind);
  const place = (c: Cell, name: string, local: M3) => {
    const list = plan.decor.get(c.key) ?? [];
    list.push({ name, local });
    plan.decor.set(c.key, list);
  };
  const wall = (c: Cell, w: Wall) => {
    const list = plan.walls.get(c.key) ?? [];
    list.push(w);
    plan.walls.set(c.key, list);
  };

  const hallEdge = (ENTRANCE.edge + 2) % 4;
  const room = around(t, root, hallEdge);
  plan.pentagon = room.cells.map((c) => c.key);
  room.cells.forEach((c, i) => {
    plan.noPost.add(`${c.key}|${room.exits[i]}`);
    edge(c, room.exits[i], "open");
    plan.floors.set(c.key, "#246f78");
  });
  place(root, "lantern", at(vertexAngle(room.exits[0]), TILE.vertex));
  place(root, "lantern-glow", at(vertexAngle(room.exits[0]), TILE.vertex));
  const lantern = kleinOf(at(vertexAngle(room.exits[0]), TILE.vertex));
  wall(root, { a: [lantern[0] - 0.06, lantern[1]], b: [lantern[0] + 0.06, lantern[1]], thick: 0.26, y0: 0, y1: 2 });
  plan.jug = { cell: room.cells[2].key, local: at(vertexAngle(room.exits[2]), TILE.vertex * 0.3) };

  const hall = straight(t, root, hallEdge, 2);
  const [, h1, h2] = hall.cells;
  plan.plinth = h2.key;
  const behind = around(t, root, (ENTRANCE.edge + 3) % 4);
  const [, e1, a, b, p] = behind.cells;
  plan.behind = p.key;

  room.cells.forEach((c, i) => {
    let opened = false;
    for (let k = 0; k < 4; k++) {
      if (k === room.exits[i] || k === room.backs[i]) continue;
      if (c === root && k === ENTRANCE.edge) continue;
      const n = t.neighbor(c, k);
      const key = pair(c.key, n.key);
      if (c === root) plan.edges.set(key, "door");
      else if (c === h1 && n === h2) plan.edges.set(key, "window");
      else if (c === e1 && n === a) plan.edges.set(key, "door");
      else if (i === 3 && !opened) {
        plan.edges.set(key, "door");
        opened = true;
      } else plan.edges.set(key, "solid");
    }
  });
  edge(h2, hall.exits[2], "door");
  plan.floors.set(h2.key, "#2d5d7a");
  const facing = edgeAngle(hall.exits[2]);
  const local = (x: number, z: number): [number, number] => [x * Math.cos(facing) - z * Math.sin(facing), x * Math.sin(facing) + z * Math.cos(facing)];
  const ph = PLINTH.half;
  wall(h2, { a: local(-ph, 0), b: local(ph, 0), thick: ph * 2, y0: 0, y1: PLINTH.top });
  wall(h2, { a: local(ph, 0), b: local(ph + PLINTH.step, 0), thick: ph * 2, y0: 0, y1: (PLINTH.top * 2) / 3 });
  wall(h2, { a: local(ph + PLINTH.step, 0), b: local(ph + PLINTH.step * 2, 0), thick: ph * 2, y0: 0, y1: PLINTH.top / 3 });
  place(h2, "plinth", rotation(facing));
  plan.pickups.push({ id: "hyper-sock", label: "Sock", part: "sock", cell: h2.key, local: rotation(facing + 0.6), y: PLINTH.top });

  edge(e1, behind.exits[1], "door");
  edge(a, behind.exits[2], "door");
  edge(b, behind.exits[3], "door");
  const entry = behind.backs[4];
  for (let k = 0; k < 4; k++) {
    const n = t.neighbor(p, k);
    if (k === entry || n === root) continue;
    plan.edges.set(pair(p.key, n.key), "solid");
  }
  plan.floors.set(p.key, "#3b2a6e");
  plan.floors.set(a.key, "#1f5a66");
  plan.floors.set(b.key, "#1f5a66");
  const theta0 = edgeAngle(entry) + 0.7;
  const step = (2 * Math.PI - 0.5) / SPIRE.steps;
  wall(p, { a: [-SPIRE.column, 0], b: [SPIRE.column, 0], thick: SPIRE.column * 2, y0: 0, y1: SPIRE.top });
  for (let i = 0; i < SPIRE.steps; i++) {
    const th = theta0 + i * step;
    const c = Math.cos(th);
    const s = Math.sin(th);
    wall(p, { a: [c * SPIRE.inner, s * SPIRE.inner], b: [c * SPIRE.outer, s * SPIRE.outer], thick: SPIRE.width, y0: 0, y1: SPIRE.rise * (i + 1) });
  }
  place(p, "spire", rotation(theta0));
  place(p, "needle", rotation(0));
  plan.pickups.push({ id: "hyper-point", label: "Point", part: "point", cell: p.key, local: at(theta0 - 0.9, 0.36 / R), y: SPIRE.top });

  const gallery = straight(t, root, (ENTRANCE.edge + 1) % 4, 7);
  plan.gallery = gallery.cells.map((c) => c.key);
  gallery.cells.forEach((c, i) => {
    if (i === 0) return;
    plan.floors.set(c.key, "#1b4f63");
    if (i < gallery.cells.length - 1) plan.edges.set(pair(c.key, gallery.cells[i + 1].key), "open");
  });
  plan.edges.set(pair(root.key, gallery.cells[1].key), "door");

  const axis = rotation(edgeAngle(gallery.exits[0]));
  const lamp = (cell: Cell, local: M3) => {
    place(cell, "lamp", local);
    place(cell, "lamp-glow", local);
    const [x, z] = kleinOf(local);
    wall(cell, { a: [x - 0.05, z], b: [x + 0.05, z], thick: 0.16, y0: 0, y1: 0.95 });
  };
  const row = (start: M3, length: number, open: boolean) => {
    const ds = 0.02;
    const every = Math.round(ROW.spacing / ds);
    let local: M3 = new Float64Array(start);
    let cell = t.locate(local, root);
    const samples = Math.ceil(length / ds);
    for (let i = 0; i <= samples; i++) {
      if (i > 0) {
        local = mul(local, boost(ds, 0));
        const was = cell;
        cell = t.locate(local, cell);
        if (open && cell !== was && was.next.indexOf(cell) >= 0) plan.edges.set(pair(was.key, cell.key), "open");
      }
      if (i % every === 0) lamp(cell, new Float64Array(local));
    }
    return { cell, local };
  };
  const centerStart = mul(axis, boost(ROW.start, 0));
  row(centerStart, ROW.center - ROW.start, false);
  const side = row(mul(centerStart, boost(0, -ROW.offset)), ROW.side - ROW.start, true);
  plan.pickups.push({ id: "hyper-parallels", label: "Parallels", part: "parallels", cell: side.cell.key, local: mul(side.local, boost(0.12, 0)), y: 0 });
  plan.floors.set(side.cell.key, "#2f6a5a");

  const y = room.cells[3];
  const out = [0, 1, 2, 3].find((k) => plan.edges.get(pair(y.key, t.neighbor(y, k).key)) === "door")!;
  const line = straight(t, y, out, 5).cells;
  const q = line[3];
  const ball = new Set<Cell>([q]);
  for (let v = 0; v < 4; v++) around(t, q, v).cells.forEach((c) => ball.add(c));
  const ringSet = new Set<Cell>();
  for (const c of ball) for (let v = 0; v < 4; v++) for (const n of around(t, c, v).cells) if (!ball.has(n)) ringSet.add(n);
  const ring: Cell[] = [line[1]];
  for (let prev: Cell | null = null, at = line[1]; ring.length < ringSet.size; ) {
    const next = at.next.find((n): n is Cell => !!n && ringSet.has(n) && n !== prev && n !== ring[0]) ?? null;
    if (!next) break;
    ring.push(next);
    prev = at;
    at = next;
  }
  plan.hall = [...ball].map((c) => c.key);
  plan.ring = ring.map((c) => c.key);
  for (const c of ball) {
    plan.floors.set(c.key, "#2b8189");
    for (let k = 0; k < 4; k++) {
      const n = t.neighbor(c, k);
      if (ball.has(n)) plan.edges.set(pair(c.key, n.key), "open");
      else if ((c === line[2] && n === line[1]) || (c === line[4] && n === line[5])) plan.edges.set(pair(c.key, n.key), "door");
      else plan.edges.set(pair(c.key, n.key), "solid");
    }
  }
  ring.forEach((c, i) => {
    plan.floors.set(c.key, "#1a4a5c");
    plan.edges.set(pair(c.key, ring[(i + 1) % ring.length].key), "open");
    for (let k = 0; k < 4; k++) {
      const n = t.neighbor(c, k);
      const key = pair(c.key, n.key);
      if (plan.edges.has(key)) continue;
      plan.edges.set(key, (c === line[1] && n === y) || (c === line[5] && n === line[6]) ? "door" : "solid");
    }
  });
  return plan;
}
