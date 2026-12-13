import { BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, CylinderGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, SRGBColorSpace, TorusGeometry, Vector3 } from "three";
import { box } from "../../engine/physics3d";
import { faceted, toon, withOutline } from "../../engine/style";
import type { Ctx, Room, Sense } from "./context";
import { DRIFT, PORTHOLE, UPPER } from "./layout";
import { TONE } from "./shell";

const SNAKE = ["#101010", "#2c3fa8", "#f4f1ea", "#f2c81e"];

export function snakeRings() {
  return [0.18, 0.34, 0.5, 0.66, 0.82, 0.98].map((r, i) => ({ r, n: 8 + i * 4, turn: i % 2 ? -1 : 1 }));
}

function snakes() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const m = 256;
  g.fillStyle = "#7d7a72";
  g.fillRect(0, 0, 512, 512);
  const rings = snakeRings();
  for (let k = rings.length - 1; k >= 0; k--) {
    const { r, n, turn } = rings[k];
    const inner = k ? rings[k - 1].r : 0.04;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 4; j++) {
        const a0 = ((i + j / 4) / n) * Math.PI * 2;
        const a1 = ((i + (j + 0.82) / 4) / n) * Math.PI * 2;
        g.fillStyle = SNAKE[turn > 0 ? j : 3 - j];
        g.beginPath();
        g.arc(m, m, r * m, a0, a1);
        g.arc(m, m, inner * m + 3, a1, a0, true);
        g.closePath();
        g.fill();
      }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function* buildDrift(ctx: Ctx): Generator<unknown, Room> {
  const { kit, group, host, space, synth } = ctx;
  const { x0, x1, z0, z1, wall, gate, disc } = DRIFT;
  const { y, ceiling: top } = UPPER;
  kit.floor(PORTHOLE.back, x1, PORTHOLE.z0, z1, y, 0.2, TONE.wood);
  kit.floor(PORTHOLE.back - 5.25, x1, PORTHOLE.z0, z1, top + 0.2, 0.2, TONE.dark);
  kit.wallX(wall, x0, x1, y, top, 0.2, TONE.inner, [{ a: gate.x0, b: gate.x1, c: y, d: y + gate.h }]);
  for (const s of [gate.x0 - 0.06, gate.x1 + 0.06]) kit.block([0.12, gate.h + 0.12, 0.3], [s, y + (gate.h + 0.12) / 2, wall], TONE.trim, { solid: false });
  kit.block([gate.x1 - gate.x0 + 0.24, 0.12, 0.3], [(gate.x0 + gate.x1) / 2, y + gate.h + 0.06, wall], TONE.trim, { solid: false });
  yield;

  const face = new Mesh(new CircleGeometry(disc.r, 64).rotateY(-Math.PI / 2), new MeshBasicMaterial({ map: snakes() }));
  face.position.copy(disc.at);
  group.add(face);
  const rim = withOutline(new Mesh(faceted(new TorusGeometry(disc.r + 0.04, 0.05, 6, 40).rotateY(Math.PI / 2)), toon("gold")));
  rim.position.copy(disc.at);
  group.add(rim);
  kit.block([0.1, 0.24, 0.24], [x1 - 0.05, disc.at.y, disc.at.z], TONE.dark, { solid: false });

  const drumAt = new Vector3((gate.x0 + gate.x1) / 2, y + gate.h + 0.45, wall + 0.3);
  const drum = withOutline(new Mesh(faceted(new CylinderGeometry(0.16, 0.16, gate.x1 - gate.x0 + 0.3, 10).rotateZ(Math.PI / 2)), toon(TONE.wood)));
  drum.position.copy(drumAt);
  group.add(drum);
  const belt = new BufferGeometry();
  const pts = [disc.at.clone().add(new Vector3(-0.08, 0.1, 0)), drumAt.clone().add(new Vector3(0, 0.16, 0)), disc.at.clone().add(new Vector3(-0.08, -0.1, 0)), drumAt.clone().add(new Vector3(0, -0.16, 0))];
  belt.setAttribute("position", new Float32BufferAttribute(pts.flatMap((p) => p.toArray()), 3));
  group.add(new LineSegments(belt, new LineBasicMaterial({ color: TONE.rope })));

  const size: [number, number, number] = [gate.x1 - gate.x0, gate.h, 0.14];
  const bars = withOutline(new Mesh(faceted(new BoxGeometry(...size)), toon("#3a3266")));
  group.add(bars);
  for (let i = 1; i < 5; i++) {
    const bar = new Mesh(new BoxGeometry(0.05, gate.h, 0.16), toon("gold"));
    bar.position.set(-size[0] / 2 + (size[0] * i) / 5, 0, 0);
    bars.add(bar);
  }
  const gateAt = (k: number) => new Vector3((gate.x0 + gate.x1) / 2, y + gate.h / 2 + k * (gate.h - 0.1), wall);
  const gateBody = host.world.add({ shape: box(...size), kind: "kinematic", position: space.point(gateAt(0)), friction: 0.5 });
  host.world.keepAwake(gateBody);
  const state = { turn: 0, open: 0, seen: 0, clicks: 0 };
  ctx.own(
    () => host.world.remove(gateBody),
    host.world.onStep((dt) => gateBody.drive(space.point(gateAt(state.open)), space.q, dt)),
  );
  bars.position.copy(gateAt(0));

  const world = space.point(disc.at.clone());
  const ndc = new Vector3();
  const to = new Vector3();
  const inRoom = (p: Vector3) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && p.y > y - 0.2;
  return {
    frame(s: Sense) {
      ndc.copy(world).project(host.camera);
      const inView = Math.abs(ndc.x) < 0.96 && Math.abs(ndc.y) < 0.96 && ndc.z < 1;
      const off = s.gaze.angleTo(to.subVectors(disc.at, s.eye));
      state.seen = inRoom(s.eye) && inView ? (off > DRIFT.fovea ? 2 : 1) : 0;
      if (state.seen === 2 && state.turn < DRIFT.turns) {
        state.turn = Math.min(DRIFT.turns, state.turn + s.dt * DRIFT.speed * (ctx.reduced ? 0.5 : 1));
        const click = Math.floor(state.turn * 24);
        if (click > state.clicks) {
          state.clicks = click;
          synth.tone(520 + 40 * (click % 3), { dur: 0.05, type: "square", gain: 0.012 });
        }
        if (state.turn === DRIFT.turns) synth.noise({ dur: 0.5, freq: 240, gain: 0.08, q: 1 });
      }
      state.open = state.turn / DRIFT.turns;
      face.rotation.x = -state.turn * Math.PI * 2;
      drum.rotation.x = -state.turn * Math.PI * 4;
      bars.position.copy(gateAt(state.open));
    },
    status: () => ({ gate: state.open >= 1 ? 1 : 0, drift: state.turn.toFixed(2), seen: state.seen }),
    probe: {
      disc: () => world.toArray(),
      gateSpot: () => space.point(gateAt(0).setY(y)).toArray(),
    },
  };
}
