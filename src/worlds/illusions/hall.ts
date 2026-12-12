import { BoxGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { box } from "../../engine/physics3d";
import type { Ctx, Room, Sense } from "./context";
import { cut } from "./kit";
import { AMES, CELLAR, DOWNSTAIR, EXIT, HALL, HOLE, PAINTED, SHOP, UPSTAIR, VANTAGE } from "./layout";
import { paintMaterial } from "./paint";
import { TONE } from "./shell";
import { amesSpec, realAt } from "./shop";

const TILE = 0.6;
const WALL = "#4a3f7d";

function doorCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const g = c.getContext("2d")!;
  const sx = 256 / w;
  const sy = 512 / h;
  g.fillStyle = WALL;
  g.fillRect(0, 0, 256, 512);
  g.fillStyle = "#2a2350";
  g.beginPath();
  g.moveTo(0, 512);
  g.lineTo(256, 512);
  g.lineTo(256 - 0.25 * sx, 512 - 0.1 * sy);
  g.lineTo(0.08 * sx, 512 - 0.06 * sy);
  g.fill();
  g.fillStyle = "#8f55e8";
  g.fillRect(0.08 * sx, 0.06 * sy, 256 - 0.16 * sx, 512 - 0.12 * sy);
  g.fillStyle = "#5e33a8";
  g.fillRect(0.08 * sx, 0.06 * sy, 0.1 * sx, 512 - 0.12 * sy);
  for (const [y0, y1] of [[0.25, 1.0], [1.2, 2.05]]) {
    g.strokeStyle = "#c9a6ff";
    g.lineWidth = 5;
    g.strokeRect(0.28 * sx, 512 - y1 * sy, 256 - 0.48 * sx, (y1 - y0) * sy);
    g.strokeStyle = "#3d2373";
    g.lineWidth = 3;
    g.strokeRect(0.3 * sx, 512 - y1 * sy + 4, 256 - 0.5 * sx, (y1 - y0) * sy - 4);
  }
  g.fillStyle = "#ffcf3f";
  g.beginPath();
  g.arc(256 - 0.22 * sx, 512 - 1.05 * sy, 9, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#fff5dc";
  g.beginPath();
  g.arc(256 - 0.22 * sx - 3, 512 - 1.05 * sy - 3, 3, 0, Math.PI * 2);
  g.fill();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function buildHall(ctx: Ctx): Room {
  const { kit, group, host, space, synth } = ctx;
  const { x0, x1, z0, z1, y, ceiling } = HALL;
  const holeRect = { a: HOLE.x0, b: HOLE.x1, c: z0, d: z1 };
  const stairRect = { a: UPSTAIR.x, b: UPSTAIR.x + UPSTAIR.steps * UPSTAIR.run, c: UPSTAIR.z0, d: UPSTAIR.z1 };
  kit.floor(x0, x1, z0, z1, y, 0.2, null, [holeRect, stairRect]);
  const floorPaint = paintMaterial({ toLocal: space.inv, eye: VANTAGE.pit, floor: y, tile: TILE, rect: [PAINTED.x0, z0, PAINTED.x1, z1], depth: 3.4, mode: "floor" });
  for (const [a, b, c, d] of cut(x0, x1, z0, z1, [holeRect, stairRect])) {
    const p = new Mesh(new PlaneGeometry(b - a, d - c).rotateX(-Math.PI / 2), floorPaint);
    p.position.set((a + b) / 2, y + 0.002, (c + d) / 2);
    group.add(p);
  }
  const holePaint = paintMaterial({ toLocal: space.inv, eye: VANTAGE.hole, floor: y, tile: TILE, mode: "hole" });
  const low = y - HOLE.depth;
  const sides: [number, number, number, number, number][] = [
    [HOLE.x0, (z0 + z1) / 2, z1 - z0, Math.PI / 2, -1],
    [HOLE.x1, (z0 + z1) / 2, z1 - z0, -Math.PI / 2, 1],
  ];
  for (const [x, z, w, rot, s] of sides) {
    const p = new Mesh(new PlaneGeometry(w, HOLE.depth).rotateY(rot), holePaint);
    p.position.set(x, (y + low) / 2, z);
    group.add(p);
    kit.block([0.1, HOLE.depth, w], [x + s * 0.05, (y + low) / 2, z], TONE.dark);
  }
  for (const [z, rot, s] of [[z0, 0, -1], [z1, Math.PI, 1]] as const) {
    const p = new Mesh(new PlaneGeometry(HOLE.x1 - HOLE.x0, HOLE.depth).rotateY(rot), holePaint);
    p.position.set((HOLE.x0 + HOLE.x1) / 2, (y + low) / 2, z);
    group.add(p);
    kit.block([HOLE.x1 - HOLE.x0 + 0.2, HOLE.depth, 0.1], [(HOLE.x0 + HOLE.x1) / 2, (y + low) / 2, z + s * 0.05], TONE.dark);
  }

  kit.floor(x0, SHOP.x0, z0, z1, ceiling + 0.2, 0.2, TONE.dark);
  kit.wallX(z0, x0, x1, y, ceiling, 0.2, WALL, [{ a: DOWNSTAIR.x0, b: DOWNSTAIR.x1, c: y, d: ceiling }]);
  kit.wallZ(x0 + 0.05, z0, z1, y, ceiling, 0.1, WALL);
  for (let x = x0 + 2; x < x1 - 1; x += 3.4) kit.block([0.18, ceiling - y, 0.18], [x, (y + ceiling) / 2, z0 + 0.12], TONE.trim, { solid: false });

  const ames = amesSpec();
  const top = 6.0;
  const rise = top / DOWNSTAIR.steps;
  const sx = (DOWNSTAIR.x0 + DOWNSTAIR.x1) / 2;
  const sw = DOWNSTAIR.x1 - DOWNSTAIR.x0;
  const footZ = DOWNSTAIR.z + DOWNSTAIR.steps * 0.3;
  kit.stairs([sx, y, footZ], [0, 0, -1], DOWNSTAIR.steps, rise, 0.3, sw, TONE.plank);
  const doorA = realAt(ames, "back", 0.7, 0);
  const doorB = realAt(ames, "back", 0.9, 0);
  const out = new Vector3().crossVectors(doorB.clone().sub(doorA), new Vector3(0, 1, 0)).normalize();
  if (out.dot(doorA.clone().sub(ames.real(0, 0, AMES.depth / 2))) < 0) out.negate();
  const lip = [doorA, doorB].map((p) => p.clone().addScaledVector(out, 0.25).add(new Vector3(0, -0.02, 0)));
  const landing = [...lip, new Vector3(DOWNSTAIR.x0, top, DOWNSTAIR.z), new Vector3(DOWNSTAIR.x1, top, DOWNSTAIR.z), new Vector3(DOWNSTAIR.x0, top, DOWNSTAIR.z - 1.4), new Vector3(DOWNSTAIR.x1, top, DOWNSTAIR.z - 1.4), ...[doorA, doorB].map((p) => p.clone().addScaledVector(out, -0.05).add(new Vector3(0, -0.02, 0)))];
  const slab = [...landing, ...landing.map((p) => p.clone().add(new Vector3(0, -0.3, 0)))];
  kit.hull(slab);
  kit.shape(new ConvexGeometry(slab), TONE.plank);
  const north = DOWNSTAIR.z - 1.5;
  kit.wallX(north, x0, ames.corner(1, -1, true).x - 0.1, ceiling + 0.2, 9.6, 0.15, TONE.dark);
  kit.wallZ(DOWNSTAIR.x1 + 0.08, DOWNSTAIR.z, z0, y, top + 2.4, 0.15, TONE.dark);
  kit.floor(x0, -1.5, north, z0, ceiling + 0.4, 0.2, TONE.dark);

  const { x0: cx0, x1: cx1, z0: cz0, z1: cz1, y: cy, ceiling: cc } = CELLAR;
  kit.wallZ(cx0, cz0, cz1, cy, cc, 0.2, TONE.inner);
  kit.wallX(cz0, cx0, cx1, cy, cc, 0.2, TONE.inner);
  kit.floor(cx0, cx1, cz0, cz1, cy + 0.01, 0.02, "#2a3158");
  kit.stairs([UPSTAIR.x, cy, (UPSTAIR.z0 + UPSTAIR.z1) / 2], [1, 0, 0], UPSTAIR.steps, (y - cy) / UPSTAIR.steps, UPSTAIR.run, UPSTAIR.z1 - UPSTAIR.z0, TONE.plank);
  kit.block([stairRect.b - stairRect.a, 1.0, 0.06], [(stairRect.a + stairRect.b) / 2, y + 0.5, stairRect.d + 0.03], TONE.trim);
  kit.block([0.06, 1.0, stairRect.d - stairRect.c], [stairRect.a - 0.03, y + 0.5, (stairRect.c + stairRect.d) / 2], TONE.trim);
  ctx.jug("jug-hall", new Vector3(-8.2, y + 0.01, -5.6), 0.9);
  ctx.jug("jug-cellar", new Vector3(10.6, cy + 0.01, -1.2), 0.4, { capped: true });

  const hinge = new Vector3(EXIT.x - EXIT.w / 2, y, 0);
  const door = new Group();
  door.position.copy(hinge);
  group.add(door);
  const leafSize: [number, number, number] = [EXIT.w - 0.02, EXIT.h - 0.02, 0.12];
  const art = new MeshBasicMaterial({ map: doorCanvas(EXIT.w, EXIT.h) });
  const leaf = new Mesh(new BoxGeometry(...leafSize), [kit.material(WALL), kit.material(WALL), kit.material(WALL), kit.material(WALL), art, art]);
  leaf.position.set(EXIT.w / 2, EXIT.h / 2, 0);
  door.add(leaf);
  const doorBody = host.world.add({ shape: box(...leafSize), kind: "kinematic", position: space.point(hinge.clone().add(leaf.position)), friction: 0.5 });
  host.world.keepAwake(doorBody);
  ctx.own(() => host.world.remove(doorBody));
  const state = { door: 0, opened: false, eye: new Vector3() };
  const q = new Quaternion();
  const Y = new Vector3(0, 1, 0);
  ctx.own(
    host.world.onStep((h) => {
      q.setFromAxisAngle(Y, state.door);
      const c = leaf.position.clone().applyQuaternion(q).add(hinge);
      doorBody.drive(space.point(c), space.turn(q), h);
    }),
    host.interact.register({
      id: "painted-door",
      object: leaf,
      grip: {
        motion: { kind: "turn", axis: space.dir(Y), center: space.point(hinge) },
        move: (a) => {
          if (!state.opened && state.eye.z > 0) return 0;
          const next = Math.max(-1.7, Math.min(0, state.door + a));
          const took = next - state.door;
          state.door = next;
          if (next < -0.05 && !state.opened) {
            state.opened = true;
            synth.noise({ dur: 0.4, freq: 600, gain: 0.08, q: 2 });
          }
          if (Math.abs(took) > 0.02 && Math.random() < 0.3) synth.tone(150 + Math.random() * 40, { dur: 0.12, type: "triangle", gain: 0.03, to: 120 });
          return took;
        },
      },
    }),
  );

  return {
    frame(s: Sense) {
      state.eye.copy(s.eye);
      door.rotation.y = state.door;
    },
    status: () => ({ door: state.opened ? 1 : 0 }),
    probe: {
      vantage: (which: "pit" | "hole") => space.point(VANTAGE[which].clone()).toArray(),
      painted: () => space.point(new Vector3((PAINTED.x0 + PAINTED.x1) / 2, y, (z0 + z1) / 2)).toArray(),
      hole: () => space.point(new Vector3((HOLE.x0 + HOLE.x1) / 2, y, (z0 + z1) / 2)).toArray(),
      exitHandle: () => space.point(hinge.clone().add(new Vector3(EXIT.w - 0.2, 1.05, -0.07))).toArray(),
    },
  };
}
