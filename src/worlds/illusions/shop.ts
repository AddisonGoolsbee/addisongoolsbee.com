import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, TorusGeometry, Vector3 } from "three";
import { faceted, toon, withOutline } from "../../engine/style";
import { amesRoom, type Ames } from "./ames";
import type { Ctx, Room, Sense } from "./context";
import { cut, type Hole, type Kit } from "./kit";
import { AMES, AMES_DOOR, ATTIC, BALCONY, BENCH, LEDGE, PEEP, SHOP, UPPER, WINDOW } from "./layout";
import { createToys } from "./resize";
import { TONE } from "./shell";

const N = 10;
const BACK_DOOR: Hole = { a: 0.7, b: 0.9, c: 0, d: 0.8 };
const HATCH: Hole = { a: 0.1, b: 0.4, c: 0.55, d: 0.9 };
const RISE = 0.35;

type Face = "floor" | "ceiling" | "left" | "right" | "back";

export function amesSpec() {
  return amesRoom({ eye: PEEP, forward: new Vector3(-1, 0, 0), ...AMES });
}

export function apparent(face: Face, u: number, v: number): [number, number, number] {
  const h = AMES.width / 2;
  const f = AMES.front + (AMES.depth - AMES.front) * (face === "back" ? 1 : face === "floor" || face === "ceiling" ? v : u);
  const y = face === "floor" ? -AMES.below : face === "ceiling" ? AMES.above : -AMES.below + (AMES.below + AMES.above) * v;
  const r = face === "left" ? -h : face === "right" ? h : -h + 2 * h * u;
  return [r, y, f];
}

export const realAt = (a: Ames, face: Face, u: number, v: number) => a.real(...apparent(face, u, v));

const PAPER = { floor: ["#e9dcc0", "#3b4677"], wall: ["#d97a8a", "#c9606f"], back: ["#8fd3c7", "#6fbfb2"], ceiling: ["#efe0b8", "#efe0b8"] };

function tone(face: Face, i: number, j: number) {
  if (face === "floor") return PAPER.floor[(i + j) % 2];
  if (face === "ceiling") return PAPER.ceiling[0];
  if (j < 3) return "#5e33a8";
  if (j === 3) return "#ffcf3f";
  const set = face === "back" ? PAPER.back : PAPER.wall;
  if (face === "back" && (i === 2 || i === 3 || i === 6 || i === 7) && j >= 5 && j <= 8) return j === 5 || j === 8 || i === 2 || i === 7 ? "#fff5dc" : "#121838";
  return set[i % 2];
}

function buildFace(kit: Kit, parent: Group, a: Ames, face: Face, holes: Hole[], center: Vector3) {
  const pos: number[] = [];
  const col: number[] = [];
  const c = new Color();
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const u0 = i / N;
      const v0 = j / N;
      if (holes.some((h) => u0 >= h.a - 1e-6 && u0 + 1 / N <= h.b + 1e-6 && v0 >= h.c - 1e-6 && v0 + 1 / N <= h.d + 1e-6)) continue;
      const p = [realAt(a, face, u0, v0), realAt(a, face, u0 + 1 / N, v0), realAt(a, face, u0 + 1 / N, v0 + 1 / N), realAt(a, face, u0, v0 + 1 / N)];
      c.set(tone(face, i, j));
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(...p[k].toArray());
        col.push(c.r, c.g, c.b);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  kit.bake(g, undefined, 0.03);
  parent.add(new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: 2 })));
  for (const [u0, u1, v0, v1] of cut(0, 1, 0, 1, holes)) {
    const q = [realAt(a, face, u0, v0), realAt(a, face, u1, v0), realAt(a, face, u1, v1), realAt(a, face, u0, v1)];
    const n = q[1].clone().sub(q[0]).cross(q[3].clone().sub(q[0])).normalize();
    if (n.dot(q[0].clone().sub(center)) < 0) n.negate();
    kit.hull([...q, ...q.map((p) => p.clone().addScaledVector(n, 0.2))]);
  }
}

export function* buildShop(ctx: Ctx): Generator<unknown, Room> {
  const { kit, group, host, space, synth } = ctx;
  const { x0, x1, z0, z1, y, ceiling } = SHOP;
  kit.floor(x0, x1, z0, z1, y, 0.2, TONE.wood);
  kit.wallX(z0, x0, x1, y - 0.2, ceiling, 0.25, TONE.inner, [{ a: UPPER.door.x0, b: UPPER.door.x1, c: y, d: y + UPPER.door.h }]);
  for (const s of [UPPER.door.x0 - 0.06, UPPER.door.x1 + 0.06]) kit.block([0.12, UPPER.door.h + 0.12, 0.34], [s, y + (UPPER.door.h + 0.12) / 2, z0], TONE.trim, { solid: false });
  kit.block([UPPER.door.x1 - UPPER.door.x0 + 0.24, 0.12, 0.34], [(UPPER.door.x0 + UPPER.door.x1) / 2, y + UPPER.door.h + 0.06, z0], TONE.trim, { solid: false });
  kit.floor(BALCONY.x0, BALCONY.x1, z0, z1, BALCONY.y, 0.2, TONE.wood);
  kit.block([0.2, BALCONY.y - 0.2 - y, z1 - z0], [BALCONY.x1 - 0.1, (BALCONY.y - 0.2 + y) / 2, (z0 + z1) / 2], TONE.wall);
  kit.block([0.12, 0.1, z1 - z0], [BALCONY.x1 - 0.03, BALCONY.y - 0.04, (z0 + z1) / 2], TONE.trim, { solid: false });
  kit.wallZ(x0, z0, z1, BALCONY.y, ceiling, 0.2, TONE.inner, [
    { a: PEEP.z - WINDOW.w / 2, b: PEEP.z + WINDOW.w / 2, c: PEEP.y - WINDOW.h / 2, d: PEEP.y + WINDOW.h / 2 },
    { a: AMES_DOOR.z0, b: AMES_DOOR.z1, c: BALCONY.y, d: BALCONY.y + AMES_DOOR.h },
    { a: LEDGE.z0 + 0.3, b: LEDGE.z1 - 0.3, c: LEDGE.y, d: ceiling - 0.12 },
  ]);
  for (const s of [-1, 1]) kit.block([1.0, 2.3, 0.1], [x0 + 0.6, BALCONY.y + 1.15, PEEP.z + s * 0.45], TONE.trim);
  kit.block([1.0, 0.1, 1.0], [x0 + 0.6, BALCONY.y + 2.35, PEEP.z], TONE.dark);
  kit.block([0.06, 0.5, 0.06], [x0 + 0.13, PEEP.y, PEEP.z - 0.21], TONE.trim, { solid: false });
  kit.block([0.06, 0.5, 0.06], [x0 + 0.13, PEEP.y, PEEP.z + 0.21], TONE.trim, { solid: false });
  yield;

  kit.block([1.5, 0.08, 0.75], [BENCH.x, y + 0.85, BENCH.z], TONE.plank);
  for (const [dx, dz] of [[-0.65, -0.3], [0.65, -0.3], [-0.65, 0.3], [0.65, 0.3]]) kit.block([0.08, 0.81, 0.08], [BENCH.x + dx, y + 0.405, BENCH.z + dz], TONE.dark);
  for (let i = 0; i < 5; i++) kit.block([0.5, 0.35 + (i % 3) * 0.25, 0.5], [x1 - 0.6, y + 2.2, -1.2 - i * 1.4], i % 2 ? "#7fe283" : "#5fd6e8", { solid: false });
  kit.block([0.4, 0.06, 8], [x1 - 0.5, y + 2.0, -4], TONE.plank);

  kit.block([LEDGE.x1 - LEDGE.x0, 0.15, LEDGE.z1 - LEDGE.z0], [(LEDGE.x0 + LEDGE.x1) / 2, LEDGE.y - 0.075, (LEDGE.z0 + LEDGE.z1) / 2], TONE.plank);
  kit.block([0.05, 0.05, LEDGE.z1 - LEDGE.z0], [LEDGE.x1 - 0.03, LEDGE.y + 0.5, (LEDGE.z0 + LEDGE.z1) / 2], TONE.trim, { solid: false });
  ctx.jug("jug-ledge", new Vector3(LEDGE.x0 + 0.55, LEDGE.y + 0.01, -1.9), 0.55);
  yield;

  const a = amesSpec();
  const center = a.real(0, (AMES.above - AMES.below) / 2, (AMES.front + AMES.depth) / 2);
  const ames = new Group();
  group.add(ames);
  for (const [face, holes] of [["floor", []], ["ceiling", [HATCH]], ["left", []], ["right", []], ["back", [BACK_DOOR]]] as [Face, Hole[]][]) {
    buildFace(kit, ames, a, face, holes, center);
    yield;
  }
  for (const [w, top] of [[0.45, 6.25], [0.45, 5.9]] as const) {
    const xx = top > 6 ? x0 - 0.33 : x0 - 0.78;
    kit.block([w, top - 5.3, AMES_DOOR.z1 - AMES_DOOR.z0], [xx, (top + 5.3) / 2, (AMES_DOOR.z0 + AMES_DOOR.z1) / 2], TONE.plank);
  }
  ctx.jug("jug-ames-giant", realAt(a, "floor", 0.14, 0.86).add(new Vector3(0, 0.02, 0)), 0.8);
  ctx.jug("jug-ames-tiny", realAt(a, "floor", 0.86, 0.86).add(new Vector3(0, 0.02, 0)), 0.8);

  const hatch = [realAt(a, "ceiling", HATCH.a, HATCH.c), realAt(a, "ceiling", HATCH.b, HATCH.c), realAt(a, "ceiling", HATCH.b, HATCH.d), realAt(a, "ceiling", HATCH.a, HATCH.d)];
  const hx0 = Math.min(...hatch.map((p) => p.x)) - 0.05;
  const hx1 = Math.max(...hatch.map((p) => p.x)) + 0.05;
  const hz0 = Math.min(...hatch.map((p) => p.z)) - 0.05;
  const hz1 = Math.max(...hatch.map((p) => p.z)) + 0.05;
  const hy = Math.min(...hatch.map((p) => p.y));
  kit.floor(ATTIC.x0, ATTIC.x1, ATTIC.z0, ATTIC.z1, ATTIC.y, ATTIC.slab, TONE.wood, [{ a: hx0, b: hx1, c: hz0, d: hz1 }]);
  kit.wallX(ATTIC.z0, ATTIC.x0, ATTIC.x1, ATTIC.y, ceiling, 0.15, TONE.dark);
  kit.wallX(ATTIC.z1, ATTIC.x0, ATTIC.x1, ATTIC.y, ceiling, 0.15, TONE.dark);
  kit.wallZ(ATTIC.x0, ATTIC.z0, ATTIC.z1, ATTIC.y, ceiling, 0.15, TONE.dark);
  const shaftLow = hy - 0.05;
  const shaftHigh = ATTIC.y - ATTIC.slab;
  kit.block([hx1 - hx0, shaftHigh - shaftLow, 0.06], [(hx0 + hx1) / 2, (shaftLow + shaftHigh) / 2, hz0], TONE.dark);
  kit.block([hx1 - hx0, shaftHigh - shaftLow, 0.06], [(hx0 + hx1) / 2, (shaftLow + shaftHigh) / 2, hz1], TONE.dark);
  kit.block([0.06, shaftHigh - shaftLow, hz1 - hz0], [hx0, (shaftLow + shaftHigh) / 2, (hz0 + hz1) / 2], TONE.dark);
  kit.block([0.06, shaftHigh - shaftLow, hz1 - hz0], [hx1, (shaftLow + shaftHigh) / 2, (hz0 + hz1) / 2], TONE.dark);
  for (let i = 0; i < 4; i++) kit.block([0.12, 1.1, 0.9], [ATTIC.x0 + 1 + i * 0.25, ATTIC.y + 0.55, -9.5 + i * 0.4], i % 2 ? TONE.flat : "#d97a8a", { solid: false });
  yield;

  const front = hatch[0].clone().lerp(hatch[1], 0.5);
  const backEdge = hatch[3].clone().lerp(hatch[2], 0.5);
  const run = backEdge.clone().sub(front).setY(0);
  const length = run.length();
  run.normalize();
  const base = realAt(a, "floor", (HATCH.a + HATCH.b) / 2, HATCH.c);
  const steps = Math.ceil((ATTIC.y - base.y) / RISE);
  const rise = (ATTIC.y - base.y) / steps;
  const tread = (length - 0.15) / steps;
  const width = Math.min(hx1 - hx0, hz1 - hz0) - 0.2;
  const stair = new Group();
  group.add(stair);
  const treads: { size: [number, number, number]; at: [number, number, number] }[] = [];
  for (let i = 0; i < steps; i++) {
    const c = front.clone().addScaledVector(run, 0.1 + tread * (i + 0.5));
    const top = base.y + rise * (i + 1);
    const along = Math.abs(run.x) > Math.abs(run.z);
    const size: [number, number, number] = along ? [tread, 0.08, width] : [width, 0.08, tread];
    treads.push({ size, at: [c.x, top - 0.04, c.z] });
    const m = withOutline(new Mesh(faceted(new BoxGeometry(...size)), toon(TONE.plank)));
    m.position.set(c.x, top - 0.04, c.z);
    stair.add(m);
  }
  stair.visible = false;
  const lift = shaftHigh - base.y;
  stair.position.y = lift;

  const ringHome = hatch.reduce((s, p) => s.add(p), new Vector3()).divideScalar(4).add(new Vector3(0, -0.42, 0));
  const ring = withOutline(new Mesh(faceted(new TorusGeometry(0.09, 0.022, 5, 12)), toon("gold")));
  ring.position.copy(ringHome);
  const cord = new Mesh(new CylinderGeometry(0.01, 0.01, 0.34, 4), toon(TONE.rope));
  cord.position.set(0, 0.26, 0);
  ring.add(cord);
  group.add(ring);
  const lid = withOutline(new Mesh(faceted(new BoxGeometry(hx1 - hx0 - 0.1, 0.06, hz1 - hz0 - 0.1)), toon(PAPER.ceiling[0])));
  lid.position.set((hx0 + hx1) / 2, hy - 0.02, (hz0 + hz1) / 2);
  group.add(lid);

  const state = { pull: 0, open: 0, built: false };
  ctx.own(
    host.interact.register({
      id: "ames-ring",
      label: "Ring",
      object: ring,
      enabled: () => state.open === 0,
      grip: {
        motion: { kind: "slide", axis: space.dir(new Vector3(0, -1, 0)) },
        move: (m) => {
          const before = state.pull;
          state.pull = Math.max(0, Math.min(0.32, state.pull + m));
          ring.position.y = ringHome.y - state.pull;
          if (state.pull > 0.26 && state.open === 0) {
            state.open = 0.001;
            stair.visible = true;
            synth.noise({ dur: 0.5, freq: 260, gain: 0.1, q: 0.8 });
            synth.tone(98, { dur: 0.5, type: "triangle", gain: 0.06 });
          }
          return state.pull - before;
        },
        end: () => {
          if (state.open === 0) state.pull = 0;
        },
      },
    }),
  );

  const toys = createToys({
    world: host.world,
    scene: host.scene,
    interact: host.interact,
    grabber: host.grabber,
    character: host.character,
    eye: (out) => out.copy(host.camera.position),
    aim: (out) => host.aimDir(out),
    onChange: (t) => {
      if (t.scale > 2) synth.tone(196 / Math.sqrt(t.scale), { dur: 0.6, type: "triangle", gain: 0.06 });
      else synth.tone(880, { dur: 0.12, type: "sine", gain: 0.04 });
    },
  });
  ctx.own(() => toys.dispose());
  const top = new Vector3(BENCH.x, BENCH.y + 0.9, BENCH.z);
  toys.add("block-berry", "Block", [0.16, 0.16, 0.16], "berry", space.point(top.clone().add(new Vector3(-0.4, 0.09, 0.05))));
  toys.add("block-lagoon", "Block", [0.2, 0.2, 0.2], "lagoon", space.point(top.clone().add(new Vector3(0.05, 0.11, -0.1))));
  toys.add("block-gold", "Block", [0.32, 0.1, 0.16], "gold", space.point(top.clone().add(new Vector3(0.45, 0.06, 0.12))));

  return {
    frame(s: Sense) {
      if (state.open > 0 && state.open < 1) {
        state.open = Math.min(1, state.open + s.dt * 2.2);
        const k = 1 - (1 - state.open) * (1 - state.open);
        stair.position.y = lift * (1 - k);
        lid.position.y = hy - 0.02 - k * 0.04;
        lid.rotation.x = k * 1.5;
        if (state.open === 1 && !state.built) {
          state.built = true;
          for (const t of treads) kit.collider(t.size, t.at);
          synth.noise({ dur: 0.3, freq: 180, gain: 0.12 });
        }
      }
    },
    status: () => ({ hatch: state.built ? 1 : 0, toys: toys.toys.map((t) => t.scale.toFixed(2)).join(",") }),
    probe: {
      peep: () => space.point(PEEP.clone()).toArray(),
      ring: () => ring.getWorldPosition(new Vector3()).toArray(),
      toy: (name: string) => {
        const t = toys.toys.find((x) => x.name === name)!;
        return { at: t.body.position.toArray(), scale: t.scale };
      },
      putToy: (name: string, x: number, yy: number, z: number) => {
        const t = toys.toys.find((x) => x.name === name)!;
        t.body.teleport(new Vector3(x, yy, z));
      },
      jugSpot: (u: number, v: number) => space.point(realAt(a, "floor", u, v)).toArray(),
    },
  };
}
