import { describe, expect, it } from "vitest";
import { Group, Mesh, Vector3 } from "three";
import { CharacterController, Moves, World, frameQuaternion, zoneAt, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { GLOWER, createGlower, glowerMesh } from "../../src/worlds/galaxy/kit/e-glower";
import { LID } from "../../src/worlds/galaxy/kit/cues-lid";
import { beside, lift, on, perpendicular, rotateDir } from "../../src/worlds/galaxy/kit/place";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { LID_DIR } from "../../src/worlds/galaxy/planets/wick";
import { ORBITS, SATELLITE, TELL, ahead, orbitAt } from "../../src/worlds/galaxy/planets/orrery";
import { BALL, CUE, CUPS, DISC, DISC_MID, GATE, HIT, HOME, TEE, cupSpot, discTee, signSpot, standSpot, teeSpot } from "../../src/worlds/galaxy/planets/divot";
import { OFF_BLOOM, ON_BLOOM } from "../../src/worlds/galaxy/kit/runtime";
import { DIVOT, WICK } from "../../src/worlds/galaxy/layout";

function setup(ids: string[], done: string[] = []) {
  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
  const moves = new Moves(character);
  const notes: [number, string][] = [];
  const petals: string[] = [];
  const flights: string[] = [];
  const glints = new Set<string>();
  const awards: string[] = [];
  const runtime = createRuntime({ world, scene: new Group(), kit: createKit(), reduced: false, character, moves, interact: { register: () => () => undefined } as unknown as Interact, look: new Look(), planets: PLANETS.filter((p) => ids.includes(p.id)), lit: new Set(), glints, pieces: new Set(done), grab: () => undefined, reaches: () => true, onLit: () => undefined, onGlint: () => undefined, onFly: (b) => flights.push(b.id), onPetal: (b) => petals.push(b.id), onNote: (e) => notes.push([runtime.t, e]), sees: () => true, onPiece: (p) => awards.push(p.id), onDie: () => undefined });
  const idle: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false };
  const tick = (i: Partial<MoveInput> = {}, n = 1) => {
    for (let k = 0; k < n; k++) {
      character.input = { ...idle, ...i };
      moves.input(character.input);
      world.fixedStep();
    }
  };
  const heard = (e: string) => notes.filter(([, n]) => n === e).map(([t]) => t);
  return { world, runtime, character, moves, tick, notes, heard, glints, petals, flights, awards };
}

describe("Wick's loose lid", () => {
  const top = () => lift(on(WICK.center, WICK.radius, LID_DIR), LID.high);

  it("rattles under a hop and stays shut, keeping its glint buried", () => {
    const s = setup(["wick"]);
    s.runtime.land(top());
    s.tick({}, 30);
    s.tick({ jump: true }, 6);
    s.tick({}, 70);
    expect(s.heard("wick:rattle").length).toBeGreaterThanOrEqual(1);
    expect(s.runtime.status().wickLid).toBe("shut");
    expect(s.glints.has("wick:g2")).toBe(false);
  });

  it("flips off under a ground pound and gives up its glint", () => {
    const s = setup(["wick"]);
    s.runtime.land(top());
    s.tick({}, 30);
    s.tick({ jump: true }, 6);
    s.tick({}, 14);
    s.tick({ crouch: true }, 4);
    s.tick({}, 50);
    expect(s.heard("wick:pop").length).toBe(1);
    expect(s.runtime.status().wickLid).toBe("open");
    s.tick({}, 60);
    expect(s.glints.has("wick:g2")).toBe(true);
  });
});

describe("the Glower's weak back", () => {
  it("faces its eye where it lunges and marks the weak half with the seam and cracks", () => {
    const mesh = glowerMesh(createKit());
    const up = new Vector3(0, 1, 0);
    const heading = new Vector3(0.6, 0, -0.8);
    mesh.group.quaternion.copy(frameQuaternion(up, heading));
    mesh.group.updateMatrixWorld(true);
    const along = (o: { getWorldPosition(v: Vector3): Vector3 }) => o.getWorldPosition(new Vector3()).dot(heading);
    expect(along(mesh.iris)).toBeGreaterThan(1);
    const span = (m: Mesh) => {
      const pos = m.geometry.getAttribute("position");
      const v = new Vector3();
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        const d = v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).dot(heading);
        lo = Math.min(lo, d);
        hi = Math.max(hi, d);
      }
      return [lo, hi];
    };
    const seamMesh = mesh.turn.children.find((c) => (c as Mesh).material === mesh.seam) as Mesh;
    const [lo, hi] = span(seamMesh);
    expect(Math.abs((lo + hi) / 2 - GLOWER.back)).toBeLessThan(0.02);
    for (const c of mesh.cracks) expect(span(c)[1]).toBeLessThan(GLOWER.back + 0.06);
  });

  it("counts a pound behind the seam and bonks one in front of it", () => {
    const center = new Vector3();
    const g = createGlower({ center, radius: 3.2, home: new Vector3(0, 1, 0), hits: 0 });
    const at = g.pose(new Vector3());
    expect(g.pound(at.clone().addScaledVector(g.heading, GLOWER.back + 0.1))).toBe("bonk");
    expect(g.pound(at.clone().addScaledVector(g.heading, GLOWER.back - 0.1))).toBe("hit");
  });

  it("reels without turning after a pound on its front, long enough to hop onto its back", () => {
    const center = new Vector3();
    const g = createGlower({ center, radius: 3.2, home: new Vector3(0, 1, 0), hits: 1 });
    expect(g.pound(g.pose(new Vector3()).addScaledVector(g.heading, 0.6))).toBe("bonk");
    expect(g.mode).toBe("daze");
    const before = g.heading.clone();
    const feet = center.clone().addScaledVector(g.heading.clone().negate().add(new Vector3(0, 1, 0)).normalize(), 3.2);
    for (let i = 0; i < 60; i++) g.step(1 / 60, feet, true);
    expect(g.heading.angleTo(before)).toBeLessThan(1e-6);
    expect(g.mode).toBe("daze");
    for (let i = 0; i < 30; i++) g.step(1 / 60, feet, true);
    expect(g.mode).not.toBe("daze");
  });
});

describe("the Orrery satellite's pass", () => {
  const stand = (tilt: number, early: number) => {
    const s = setup(["orrery", "wick", "sprig"]);
    const a = (((tilt % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI);
    const pass = SATELLITE.period * (2 + a);
    while (s.runtime.t < pass - early) s.tick();
    const d = new Vector3(0, 1, 0).multiplyScalar(Math.cos(tilt)).addScaledVector(ahead(s.runtime.t), Math.sin(tilt));
    s.runtime.land({ at: orbitAt(3, s.runtime.t).addScaledVector(d, ORBITS[3].size), up: d });
    return { s, pass };
  };

  const catches = (s: ReturnType<typeof setup>) => {
    s.tick({ jump: true }, 18);
    for (let i = 0; i < 150; i++) {
      s.tick();
      if (s.character.grounded && s.character.ground?.body?.name === "orrery-satellite") return true;
    }
    return false;
  };

  for (const tilt of [0, Math.PI, 0.5, -0.5, 2.7])
    it(`counts down to the pass and a held jump on the chime lands on it (${tilt.toFixed(1)} rad from the top)`, () => {
      const { s, pass } = stand(tilt, 2.6);
      while (!s.heard("orrery:chime").length && s.runtime.t < pass) s.tick();
      const ticks = s.heard("orrery:tick");
      const chime = s.heard("orrery:chime");
      expect(chime.length).toBe(1);
      expect(Math.abs(chime[0] - (pass - TELL.lead))).toBeLessThan(0.15);
      expect(ticks.length).toBe(TELL.ticks);
      ticks.forEach((t, i) => expect(chime[0] - t).toBeCloseTo((TELL.ticks - i) * TELL.beat, 1));
      expect(catches(s)).toBe(true);
    });

  it("only counts down when the chime's jump will land, even as the path drifts", () => {
    for (const tilt of [-1.6, -1.2, -0.8, -0.6, 0.6, 0.8, 1.2, 1.6, 2.4]) {
      const { s, pass } = stand(tilt, 2.6);
      while (!s.heard("orrery:chime").length && s.runtime.t < pass) s.tick();
      if (!s.heard("orrery:chime").length) {
        expect(s.heard("orrery:tick").length).toBe(0);
        continue;
      }
      expect(catches(s)).toBe(true);
    }
  });

  it("stays quiet when you stand off the satellite's path", () => {
    const s = setup(["orrery", "wick", "sprig"]);
    while (s.runtime.t < SATELLITE.period * 2 - 2.6) s.tick();
    const off = ahead(s.runtime.t).cross(new Vector3(0, 1, 0)).normalize();
    s.runtime.land({ at: orbitAt(3, s.runtime.t).addScaledVector(off, ORBITS[3].size), up: off });
    s.tick({}, 60 * 3);
    expect(s.notes.filter(([, e]) => e.startsWith("orrery:")).length).toBe(0);
  });
});

describe("Divot's gated cup", () => {
  const putt = (metres: number) => {
    const s = setup(["divot"]);
    const ball = s.world.bodies.find((b) => b.name === "divot-ball")!;
    const cup = cupSpot(1);
    const mouth = on(DIVOT.center, DIVOT.radius, TEE).at.sub(cup.at).projectOnPlane(cup.up).normalize();
    const back = rotateDir(cup.at.clone().sub(DIVOT.center), cup.up.clone().cross(mouth), metres / DIVOT.radius);
    const at = DIVOT.center.clone().addScaledVector(back, DIVOT.radius + BALL.radius + 0.02);
    s.tick({}, 60);
    for (let k = 0; k < 60 * GATE.period && s.runtime.t % GATE.period > 0.05; k++) s.tick();
    ball.teleport(at, ball.quaternion);
    ball.velocity.copy(cup.at.clone().sub(at).projectOnPlane(back).normalize()).multiplyScalar(HIT.spin).addScaledVector(back, HIT.lift);
    s.tick({}, 60 * 3);
    return s.runtime.status().divotCups;
  };

  it("ticks each lamp as the gate rises and clicks once as it drops, only while you're on Divot", () => {
    const s = setup(["divot", "wick"]);
    s.runtime.last = "wick";
    s.runtime.land(on(WICK.center, WICK.radius, TEE));
    s.tick({}, Math.round(60 * GATE.period * 2));
    expect(s.notes.filter(([, e]) => e === "divot:gate" || e === "divot:lamp").length).toBe(0);
    s.runtime.last = "divot";
    s.runtime.land(on(DIVOT.center, DIVOT.radius, TEE));
    s.tick({}, Math.round(60 * GATE.period * 3));
    const drops = s.heard("divot:gate");
    expect(drops.length).toBeGreaterThanOrEqual(2);
    drops.slice(1).forEach((t, i) => expect(t - drops[i]).toBeCloseTo(GATE.period, 1));
    const before = s.heard("divot:lamp").filter((t) => t < drops[1] && t > drops[1] - GATE.period);
    expect(before.length).toBeGreaterThanOrEqual(5);
    before.forEach((t) => expect((t % GATE.period) / GATE.period).toBeGreaterThan(GATE.open));
  });

  it("lets you walk through the ball without moving it", () => {
    const s = setup(["divot"]);
    const ball = s.world.bodies.find((b) => b.name === "divot-ball")!;
    s.tick({}, 60);
    const at = ball.position.clone();
    const up = at.clone().sub(DIVOT.center).normalize();
    const line = cupSpot(0).at.sub(at).projectOnPlane(up).normalize();
    s.runtime.last = "divot";
    s.runtime.land(on(DIVOT.center, DIVOT.radius, rotateDir(up, up.clone().cross(line), -1.5 / DIVOT.radius)));
    s.tick({}, 20);
    const c = s.character;
    c.yaw = Math.atan2(c.forward.clone().cross(line).dot(c.up), c.forward.dot(line));
    s.tick({ z: 1 }, 90);
    expect(c.feet.clone().sub(at).projectOnPlane(up).dot(line)).toBeGreaterThan(0.5);
    expect(ball.position.distanceTo(at)).toBeLessThan(0.02);
  });

  it("takes a straight spin putt from the tee struck at any point of half the gate's cycle", () => {
    for (const at of [0.35, 0.55, 0.75]) {
      const s = setup(["divot"]);
      const ball = s.world.bodies.find((b) => b.name === "divot-ball")!;
      s.tick({}, 240);
      while (Math.abs((s.runtime.t % GATE.period) / GATE.period - at) > 0.01) s.tick();
      const up = ball.position.clone().sub(DIVOT.center).normalize();
      ball.wake();
      ball.velocity.copy(cupSpot(1).at.sub(ball.position).projectOnPlane(up).normalize()).multiplyScalar(HIT.spin).addScaledVector(up, HIT.lift);
      s.tick({}, 60 * 4);
      expect(s.runtime.status().divotCups).toBe("010");
    }
  });

  it("takes a spin putt from 2 to 4 m struck as the gate drops", () => {
    for (const m of [2, 3, 4]) expect(putt(m)).toBe("010");
  });
});

describe("Divot's ground pound", () => {
  type Ground = "globe" | "disc";
  type How = "stand" | "run";
  const pound = (ground: Ground, metres: number, bearing: number, how: How = "stand") => {
    const s = setup(["divot"]);
    const ball = s.world.bodies.find((b) => b.name === "divot-ball")!;
    if (ground === "disc") ball.teleport(discTee().at, ball.quaternion);
    s.tick({}, 60);
    const at = ball.position.clone();
    const up = ground === "disc" ? DISC.up.clone() : at.clone().sub(DIVOT.center).normalize();
    const way = rotateDir(perpendicular(up), up, bearing);
    const back = how === "stand" ? metres : 2.6;
    const spot =
      ground === "disc"
        ? { at: at.clone().addScaledVector(up, -BALL.radius).addScaledVector(way, back), up }
        : on(DIVOT.center, DIVOT.radius, rotateDir(up, up.clone().cross(way), back / DIVOT.radius));
    s.runtime.last = "divot";
    s.runtime.land(spot);
    s.tick({}, 20);
    const c = s.character;
    const face = () => {
      const line = ball.position.clone().sub(c.feet).projectOnPlane(c.up).normalize();
      c.yaw = Math.atan2(c.forward.clone().cross(line).dot(c.up), c.forward.dot(line));
    };
    face();
    const z = how === "run" ? 1 : 0;
    if (how === "run")
      for (let k = 0; k < 240 && c.feet.clone().sub(ball.position).projectOnPlane(c.up).length() > metres; k++) {
        face();
        s.tick({ z: 1 });
      }
    const slam: { feet?: Vector3; ball?: Vector3; v?: Vector3 } = {};
    s.moves.on((e) => {
      if (e.kind === "slam") {
        slam.feet = e.point.clone();
        slam.ball = ball.position.clone();
        slam.v = ball.velocity.clone();
      }
    });
    s.tick({ z, jump: true }, 6);
    s.tick({ z }, 8);
    s.tick({ z, crouch: true }, 4);
    for (let k = 0; k < 90 && !slam.feet; k++) s.tick();
    s.tick({}, 30);
    const from = slam.feet ?? c.feet;
    const ballAt = slam.ball ?? ball.position.clone();
    const go = (slam.v ?? new Vector3()).clone().projectOnPlane(up).normalize();
    return {
      drive: s.heard("divot:hit:drive").length,
      gap: from.clone().sub(ballAt).projectOnPlane(up).length(),
      moved: ball.position.distanceTo(at),
      ahead: go.dot(c.heading(new Vector3()).projectOnPlane(up).normalize()),
      away: go.dot(ballAt.clone().sub(from).projectOnPlane(up).normalize()),
    };
  };

  const bearings = [0, 1, 2, 3, 4, 5].map((a) => (a * Math.PI) / 3);

  for (const ground of ["globe", "disc"] as Ground[])
    it(`drives the ball away from you along the ground from a pound landed anywhere within reach on the ${ground}`, () => {
      let n = 0;
      for (const how of ["stand", "run"] as How[])
        for (const m of [0.2, 0.5, 0.8, 1.1, 1.4])
          for (const a of bearings) {
            const r = pound(ground, m, a, how);
            if (r.gap > HIT.reach) continue;
            n++;
            expect(r.drive, `${how} ${m} m at ${a.toFixed(1)} landed ${r.gap.toFixed(2)} m off`).toBe(1);
            expect(r.gap < BALL.radius ? r.ahead : r.away).toBeGreaterThan(0.9);
          }
      expect(n).toBeGreaterThan(50);
    });

  it("leaves the ball alone from a pound clearly out of reach", () => {
    let n = 0;
    for (const ground of ["globe", "disc"] as Ground[])
      for (const a of bearings) {
        const r = pound(ground, 2.2, a);
        if (r.gap < HIT.reach + 0.5) continue;
        n++;
        expect(r.drive).toBe(0);
        expect(r.moved).toBeLessThan(0.02);
      }
    expect(n).toBeGreaterThan(8);
  });

  it("drives the ball the way you face from a pound landed on top of it", () => {
    for (const ground of ["globe", "disc"] as Ground[])
      for (const a of bearings) {
        const r = pound(ground, 0, a);
        expect(r.drive).toBe(1);
        expect(r.ahead).toBeGreaterThan(0.95);
      }
  });
});

describe("Divot's driven ball", () => {
  type Where = { kind: "globe"; dir: Vector3 } | { kind: "top" | "under"; out: Vector3 };
  const away = (s: ReturnType<typeof setup>) => {
    s.runtime.last = "divot";
    s.runtime.land(on(DIVOT.center, DIVOT.radius, TEE.clone().negate()));
  };
  const onDisc = (s: ReturnType<typeof setup>) => {
    const ball = s.world.bodies.find((b) => b.name === "divot-ball")!;
    for (const i of [0, 1]) {
      const c = cupSpot(i);
      ball.teleport(c.at.clone().addScaledVector(c.up, BALL.radius), ball.quaternion);
      ball.velocity.set(0, 0, 0);
      s.tick({}, 45);
    }
  };
  const ground = (w: Where) => {
    if (w.kind === "globe") return on(DIVOT.center, DIVOT.radius, w.dir);
    const up = DISC.up.clone().multiplyScalar(w.kind === "top" ? 1 : -1);
    return { at: DISC_MID.clone().addScaledVector(up, DISC.edge).add(w.out), up };
  };
  const drive = (w: Where, bearing: number) => {
    const s = setup(["divot", "wick", "pebbles"]);
    const ball = s.world.bodies.find((b) => b.name === "divot-ball")!;
    if (w.kind !== "globe") onDisc(s);
    const g = ground(w);
    ball.teleport(g.at.clone().addScaledVector(g.up, BALL.radius + 0.02), ball.quaternion);
    ball.velocity.set(0, 0, 0);
    s.tick({}, 20);
    const at = ball.position.clone();
    const way = rotateDir(perpendicular(g.up), g.up, bearing);
    const spot = w.kind === "globe" ? on(DIVOT.center, DIVOT.radius, rotateDir(g.up, g.up.clone().cross(way), 0.6 / DIVOT.radius)) : { at: g.at.clone().addScaledVector(way, 0.6), up: g.up };
    s.runtime.last = "divot";
    s.runtime.land(spot);
    s.tick({}, 20);
    const c = s.character;
    const line = ball.position.clone().sub(c.feet).projectOnPlane(c.up).normalize();
    c.yaw = Math.atan2(c.forward.clone().cross(line).dot(c.up), c.forward.dot(line));
    s.tick({ jump: true }, 6);
    s.tick({}, 8);
    s.tick({ crouch: true }, 4);
    for (let k = 0; k < 90 && !s.heard("divot:hit:drive").length; k++) s.tick();
    const struck = s.heard("divot:hit:drive").length > 0;
    let left = false;
    let homes = 0;
    let back = false;
    let high = 0;
    let top = 0;
    const last = ball.position.clone();
    for (let k = 0; k < 60 * 8; k++) {
      s.tick();
      if (ball.position.distanceTo(last) > 0.5 && !s.runtime.status().divotBack && !s.notes.some(([t, e]) => e.startsWith("divot:cup") && s.runtime.t - t < 1)) homes++;
      if (s.runtime.status().divotBack) back = true;
      last.copy(ball.position);
      if (zoneAt(s.world.zones, ball.position)?.name !== "divot") left = true;
      high = Math.max(high, ball.position.distanceTo(DIVOT.center) - DIVOT.radius - BALL.radius);
      top = Math.max(top, ball.velocity.length());
    }
    const rel = ball.position.clone().sub(DISC_MID);
    const rest = ball.position.distanceTo(DIVOT.center) < DIVOT.radius + 0.5 ? "globe" : rel.projectOnPlane(DISC.up).length() < DISC.half + 0.3 ? (rel.dot(DISC.up) > 0 ? "top" : "under") : "away";
    return { struck, left, homes, back, high, top, rest, sunk: s.notes.filter(([, e]) => e.startsWith("divot:cup")).length, moved: ball.position.distanceTo(at), speed: ball.velocity.length() };
  };

  const side = perpendicular(DISC.up);
  const spots: [string, Where][] = [
    ...[0, 1, 2, 3, 4, 5].map((i): [string, Where] => [`the globe ${i}`, { kind: "globe", dir: rotateDir(TEE, perpendicular(TEE), i * 0.9) }]),
    ["the disc's tee", { kind: "top", out: discTee().at.sub(DISC_MID).projectOnPlane(DISC.up) }],
    ["the disc's middle", { kind: "top", out: new Vector3() }],
    ["the disc's rim", { kind: "top", out: side.clone().multiplyScalar(1.7) }],
    ["under the disc's rim", { kind: "under", out: side.clone().multiplyScalar(-1.7) }],
  ];

  for (const [name, w] of spots)
    it(`keeps a hard drive from ${name} on Divot, and never resets it without the hop`, () => {
      for (const a of [0, 1, 2, 3, 4, 5]) {
        const r = drive(w, (a * Math.PI) / 3);
        expect(r.left).toBe(false);
        expect(r.homes).toBe(0);
        if (w.kind === "globe") expect(r.high).toBeLessThan(1);
        expect(["globe", "top", "under"]).toContain(r.rest);
      }
    });

  it("hops a ball that falls off the disc back to the disc's tee, hidden until it lands", () => {
    const s = setup(["divot"]);
    const ball = s.world.bodies.find((b) => b.name === "divot-ball")!;
    away(s);
    onDisc(s);
    expect(ball.position.distanceTo(discTee().at)).toBeLessThan(0.1);
    const fell = on(DIVOT.center, DIVOT.radius + BALL.radius + 0.02, rotateDir(TEE, perpendicular(TEE), 1.2)).at;
    ball.teleport(fell, ball.quaternion);
    ball.velocity.set(0, 0, 0);
    const t0 = s.runtime.t;
    let start = -1;
    let end = -1;
    let moves = 0;
    const last = ball.position.clone();
    for (let k = 0; k < 60 * 4; k++) {
      s.tick();
      const b = s.runtime.status().divotBack;
      if (b && start < 0) start = s.runtime.t;
      if (!b && start >= 0 && end < 0) end = s.runtime.t;
      if (b && ball.position.distanceTo(last) > 0.01 && start !== s.runtime.t) moves++;
      last.copy(ball.position);
    }
    expect(start - t0).toBeGreaterThan(HIT.astray - 0.05);
    expect(start - t0).toBeLessThan(HIT.astray + 0.3);
    expect(end - start).toBeCloseTo(CUE.hop, 1);
    expect(moves).toBe(0);
    expect(ball.position.distanceTo(discTee().at)).toBeLessThan(0.1);
  });
});

describe("Divot's ball by the home bloom", () => {
  it("keeps the home bloom and the Wick arrival clear of the tee, the cups and where you stand to putt them", () => {
    const C = DIVOT.center;
    const R = DIVOT.radius;
    const ground = (d: Vector3) => on(C, R, d).at;
    const line = (to: Vector3) => {
      const axis = TEE.clone().cross(to).normalize();
      const out: Vector3[] = [];
      for (let m = -2.5; m <= TEE.angleTo(to) * R; m += 0.25) out.push(ground(TEE.clone().applyAxisAngle(axis, m / R)));
      return out;
    };
    const putting = [ground(TEE), ...CUPS.map(ground), ...line(CUPS[0]), ...line(CUPS[1])];
    const near = (p: Vector3) => Math.min(...putting.map((q) => q.distanceTo(p)));
    expect(near(ground(HOME))).toBeGreaterThan(3.5);
    expect(near(beside(C, R, HOME, 1.6).at)).toBeGreaterThan(3.5);
    expect(ground(HOME).distanceTo(ground(DISC.up))).toBeGreaterThan(DISC.half + 3);
  });

  const pad = on(DIVOT.center, DIVOT.radius, HOME);
  const rest = (metres: number, bearing: number, speed = 0) => {
    const s = setup(["divot"]);
    const ball = s.world.bodies.find((b) => b.name === "divot-ball")!;
    s.runtime.last = "divot";
    s.runtime.land(on(DIVOT.center, DIVOT.radius, HOME.clone().negate()));
    const way = rotateDir(perpendicular(pad.up), pad.up, bearing);
    const at = on(DIVOT.center, DIVOT.radius + BALL.radius + 0.02, rotateDir(pad.up, pad.up.clone().cross(way), metres / DIVOT.radius)).at;
    ball.teleport(at, ball.quaternion);
    ball.velocity.copy(way).multiplyScalar(-speed);
    let top = 0;
    let jump = 0;
    const last = ball.position.clone();
    for (let k = 0; k < 60 * 8; k++) {
      s.tick();
      top = Math.max(top, ball.velocity.clone().projectOnPlane(ball.position.clone().sub(DIVOT.center).normalize()).length());
      jump = Math.max(jump, ball.position.distanceTo(last));
      last.copy(ball.position);
    }
    const ground = ball.position.clone().sub(DIVOT.center).setLength(DIVOT.radius).add(DIVOT.center);
    return { off: ground.distanceTo(pad.at), top, jump, still: ball.velocity.length() };
  };

  it("rolls a ball left on the pad slowly clear of the launch radius to the nearest spot outside it", () => {
    for (const m of [0, 0.3, 0.6, 0.9, 1.1])
      for (const a of [0, 1.6, 3.1, 4.7]) {
        const r = rest(m, a);
        expect(r.off, `${m} m at ${a}`).toBeGreaterThan(ON_BLOOM);
        expect(r.off).toBeLessThan(ON_BLOOM + BALL.radius + 0.4);
        expect(r.top).toBeLessThan(HIT.clear + 0.05);
        expect(r.jump).toBeLessThan(0.05);
        expect(r.still).toBeLessThan(0.05);
      }
  });

  it("rolls a slow putt that dies on the pad back out of it", () => {
    for (const a of [0, 2.1, 4.2]) {
      const r = rest(2, a, 1.6);
      expect(r.off).toBeGreaterThan(ON_BLOOM);
      expect(r.still).toBeLessThan(0.05);
    }
  });
});

describe("Divot after it's finished", () => {
  const visit = (done: string[] = []) => {
    const s = setup(["divot"], done);
    s.runtime.last = "divot";
    s.runtime.land(on(DIVOT.center, DIVOT.radius, TEE.clone().negate()));
    return s;
  };
  const ballOf = (s: ReturnType<typeof setup>) => s.world.bodies.find((b) => b.name === "divot-ball")!;
  const gold = (s: ReturnType<typeof setup>) => {
    s.runtime.frame(1 / 60, new Vector3());
    return s.runtime.status().divotGold;
  };
  const sinkAll = (s: ReturnType<typeof setup>, cups = CUPS.length + 1) => {
    const ball = ballOf(s);
    for (let i = 0; i < cups; i++) {
      const c = cupSpot(i);
      ball.teleport(c.at.clone().addScaledVector(c.up, BALL.radius), ball.quaternion);
      ball.velocity.set(0, 0, 0);
      const n = s.heard(`divot:cup:${i}`).length;
      for (let k = 0; k < 90 && s.heard(`divot:cup:${i}`).length === n; k++) s.tick();
      s.tick({}, 40);
    }
  };
  const putt = (s: ReturnType<typeof setup>) => {
    s.runtime.last = "divot";
    s.runtime.land(standSpot());
    s.tick({}, 30);
    const at = ballOf(s).position.clone();
    s.tick({ jump: true }, 6);
    s.tick({}, 8);
    s.tick({ jump: true }, 4);
    s.tick({}, 60);
    return ballOf(s).position.distanceTo(at);
  };

  it("loads a finished Divot with the ball on the tee, in play, and every flag gold", () => {
    const s = visit(["divot"]);
    const ball = ballOf(s);
    expect(ball).toBeDefined();
    s.tick({}, 30);
    expect(ball.position.distanceTo(teeSpot().at)).toBeLessThan(0.1);
    expect(s.runtime.status().divotCups).toBe("000");
    expect(gold(s)).toBe(CUPS.length + 1);
    expect(putt(s)).toBeGreaterThan(1);
    expect(s.heard("divot:hit:putt").length).toBe(1);
  });

  it("plays the whole course again without a second award, then tees the ball up for another round", () => {
    const s = visit(["divot"]);
    sinkAll(s);
    expect(s.heard("divot:cup:2").length).toBe(1);
    expect(s.awards).toEqual([]);
    expect(s.runtime.pieces.find((p) => p.id === "divot")!.finished).toBe(true);
    expect(s.runtime.status().divotCups).toBe("000");
    expect(ballOf(s).position.distanceTo(teeSpot().at)).toBeLessThan(0.1);
    expect(gold(s)).toBe(CUPS.length + 1);
    expect(putt(s)).toBeGreaterThan(1);
  });

  it("awards Divot once on the first finish and never again on a replay in the same visit", () => {
    const s = visit();
    expect(gold(s)).toBe(0);
    sinkAll(s);
    expect(s.awards).toEqual(["divot"]);
    expect(gold(s)).toBe(CUPS.length + 1);
    expect(ballOf(s).position.distanceTo(teeSpot().at)).toBeLessThan(0.1);
    sinkAll(s);
    expect(s.awards).toEqual(["divot"]);
    expect(putt(s)).toBeGreaterThan(1);
  });

  it("still rolls a ball off the pad and hops a ball lost off the disc back to the disc's tee in a replay", () => {
    const s = visit(["divot"]);
    const ball = ballOf(s);
    const pad = on(DIVOT.center, DIVOT.radius, HOME);
    ball.teleport(pad.at.clone().addScaledVector(pad.up, BALL.radius + 0.02), ball.quaternion);
    ball.velocity.set(0, 0, 0);
    s.tick({}, 60 * 6);
    const ground = ball.position.clone().sub(DIVOT.center).setLength(DIVOT.radius).add(DIVOT.center);
    expect(ground.distanceTo(pad.at)).toBeGreaterThan(ON_BLOOM);
    expect(ball.velocity.length()).toBeLessThan(0.05);
    sinkAll(s, CUPS.length);
    expect(ball.position.distanceTo(discTee().at)).toBeLessThan(0.1);
    ball.teleport(on(DIVOT.center, DIVOT.radius + BALL.radius + 0.02, rotateDir(TEE, perpendicular(TEE), 1.2)).at, ball.quaternion);
    ball.velocity.set(0, 0, 0);
    let back = false;
    for (let k = 0; k < 60 * 4; k++) {
      s.tick();
      if (s.runtime.status().divotBack) back = true;
    }
    expect(back).toBe(true);
    expect(ball.position.distanceTo(discTee().at)).toBeLessThan(0.1);
  });

  it("stands its putt sign by the tee, clear of the putting lines, the cups and the pad", () => {
    const C = DIVOT.center;
    const R = DIVOT.radius;
    const at = signSpot().at;
    const lineGap = (to: Vector3) => {
      const axis = TEE.clone().cross(to).normalize();
      let best = Infinity;
      for (let m = -2.5; m <= TEE.angleTo(to) * R; m += 0.1) best = Math.min(best, on(C, R, TEE.clone().applyAxisAngle(axis, m / R)).at.distanceTo(at));
      return best;
    };
    expect(at.distanceTo(on(C, R, TEE).at)).toBeLessThan(1.6);
    for (const cup of CUPS) expect(lineGap(cup)).toBeGreaterThan(0.9);
    expect(at.distanceTo(on(C, R, HOME).at)).toBeGreaterThan(ON_BLOOM + 2);
  });
});

describe("a bloom's chime", () => {
  const pad = on(DIVOT.center, DIVOT.radius, HOME);
  const at = (metres: number) => on(DIVOT.center, DIVOT.radius, rotateDir(pad.up, perpendicular(pad.up), metres / DIVOT.radius));
  const stand = (s: ReturnType<typeof setup>, metres: number) => {
    s.runtime.land(at(metres));
    for (let k = 0; k < 20; k++) {
      s.tick();
      s.runtime.frame(1 / 60, new Vector3());
    }
  };

  it("chimes once on stepping onto the pad and not again while you shuffle about its edge", () => {
    const s = setup(["divot", "wick"]);
    s.runtime.last = "divot";
    stand(s, 2);
    expect(s.petals).toEqual([]);
    stand(s, ON_BLOOM - 0.15);
    expect(s.petals).toEqual(["divot-home"]);
    for (const m of [ON_BLOOM + 0.1, ON_BLOOM - 0.1, OFF_BLOOM - 0.05, ON_BLOOM - 0.2]) stand(s, m);
    expect(s.petals).toEqual(["divot-home"]);
    stand(s, OFF_BLOOM + 0.2);
    stand(s, ON_BLOOM - 0.15);
    expect(s.petals).toEqual(["divot-home", "divot-home"]);
  });

  it("still launches only from inside the launch radius", () => {
    for (const [m, flies] of [
      [ON_BLOOM - 0.2, true],
      [ON_BLOOM + 0.15, false],
    ] as const) {
      const s = setup(["divot", "wick"]);
      s.runtime.last = "divot";
      stand(s, ON_BLOOM - 0.2);
      stand(s, m);
      s.tick({ jump: true }, 6);
      expect(s.flights.length > 0, `${m} m`).toBe(flies);
    }
  });
});
