// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { CharacterController, Moves, World, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { Round } from "../../src/worlds/galaxy/kit/a-wick";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { DIVOT, PUFFBALL, SPRIG, WICK } from "../../src/worlds/galaxy/layout";
import { BORE_AXIS, ROUND, postAngle, roundDir } from "../../src/worlds/galaxy/planets/wick";
import { BLINK, blinkAt } from "../../src/worlds/galaxy/planets/blink";
import { ACORN, STUMP, TRACK, podAt, trackDir } from "../../src/worlds/galaxy/planets/sprig";
import { LOG, RADII, logEnds, logTop, pebbleCenters } from "../../src/worlds/galaxy/planets/pebbles";
import { CAPS, capTop, islandFrame } from "../../src/worlds/galaxy/planets/puffball";
import { SATELLITE, orbitAt, satelliteAt } from "../../src/worlds/galaxy/planets/orrery";

function setup() {
  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
  const moves = new Moves(character);
  const glints = new Set<string>();
  const lit = new Set<string>();
  let deaths = 0;
  const died: string[] = [];
  const runtime = createRuntime({ world, scene: new Group(), kit: createKit(), reduced: false, character, moves, interact: { register: () => () => undefined } as unknown as Interact, look: new Look(), planets: PLANETS, lit, glints, grab: () => undefined, reaches: () => true, onLit: (b) => lit.add(b.id), onGlint: () => undefined, onFly: () => undefined, onPetal: () => undefined, onNote: () => undefined, pieces: new Set(), sees: () => true, onPiece: () => undefined, onDie: (r) => {
    deaths++;
    died.push(r);
  } });
  const idle: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false };
  const tick = (i: Partial<MoveInput> = {}, n = 1) => {
    for (let k = 0; k < n; k++) {
      character.input = { ...idle, ...i };
      moves.input(character.input);
      world.fixedStep();
    }
  };
  const face = (to: Vector3) => {
    const d = to.clone().sub(character.body.position).projectOnPlane(character.up);
    if (d.lengthSq() < 1e-6) return;
    d.normalize();
    character.yaw = Math.atan2(character.forward.clone().cross(d).dot(character.up), character.forward.dot(d));
  };
  const on = () => (character.grounded ? (character.ground?.body?.name ?? "static") : "air");
  return { world, runtime, character, moves, tick, face, on, glints, lit, died, deaths: () => deaths };
}

describe("Wick's round", () => {
  it("lights only while every post still burns, and stays lit once done", () => {
    const round = new Round(3, 2);
    expect(round.touch(0, 0)).toBe(false);
    expect(round.touch(1, 1)).toBe(false);
    expect(round.touch(2, 2.5)).toBe(false);
    expect(round.burning(0, 2.5)).toBe(false);
    expect(round.touch(1, 2.6)).toBe(false);
    expect(round.touch(0, 2.7)).toBe(true);
    expect(round.burning(1, 99)).toBe(true);
    round.reset();
    expect(round.done).toBe(false);
    expect(round.burning(0, 0)).toBe(false);
  });

  it("a straight walk laps the whole planet", () => {
    const s = setup();
    const n = new Vector3(0.613, -0.756, 0.228).normalize();
    const d = n.clone().cross(new Vector3(0, 0, 1)).normalize();
    s.runtime.land({ at: WICK.center.clone().addScaledVector(d, WICK.radius), up: d });
    s.tick({}, 20);
    s.face(s.character.feet.clone().addScaledVector(n.clone().cross(d), 2));
    let swept = 0;
    let prev = s.character.feet.clone().sub(WICK.center).normalize();
    for (let i = 0; i < 60 * 12 && swept < Math.PI * 2; i++) {
      s.tick({ z: 1 });
      const now = s.character.feet.clone().sub(WICK.center).normalize();
      swept += now.angleTo(prev);
      prev = now;
    }
    expect(swept).toBeGreaterThan(Math.PI * 2);
    expect(s.deaths()).toBe(0);
  });

  it("running the round opens the bore, and a drop through it takes the core glint out the far side", () => {
    const s = setup();
    const c = WICK.center;
    const r = WICK.radius;
    expect(s.runtime.status()).toMatchObject({ wickBore: "shut" });
    for (let i = 0; i < ROUND.posts; i++) {
      const d = roundDir(postAngle(i));
      s.runtime.land({ at: c.clone().addScaledVector(d, r), up: d });
      s.tick({}, 20);
    }
    expect(s.runtime.status()).toMatchObject({ wickRound: "done", wickBore: "open" });
    s.runtime.land({ at: c.clone().addScaledVector(BORE_AXIS, r + 0.3), up: BORE_AXIS.clone() });
    let far = 0;
    for (let i = 0; i < 60 * 4; i++) {
      s.tick();
      far = Math.max(far, -s.character.feet.clone().sub(c).dot(BORE_AXIS));
    }
    expect(s.glints.has("wick:g1")).toBe(true);
    expect(far).toBeGreaterThan(r);
    expect(s.runtime.current).toBe("wick");
  });
});

describe("Sprig's moons", () => {
  const c = SPRIG.center;
  const r = SPRIG.radius;
  const up = trackDir(TRACK.acorn);
  const jumpFrom = (at: Vector3, d: Vector3, high = false) => {
    const s = setup();
    s.runtime.land({ at, up: d });
    s.tick({}, 30);
    s.tick({ crouch: high }, high ? 6 : 0);
    s.tick({ jump: true, crouch: high }, 30);
    for (let i = 0; i < 150 && !s.character.grounded; i++) s.tick();
    return s.on();
  };

  it("the acorn is out of reach of a plain jump but caught from the stump", () => {
    expect(jumpFrom(c.clone().addScaledVector(up.clone().applyAxisAngle(new Vector3(0, 1, 0), 1.1 / r), r), up)).not.toBe("sprig-acorn");
    expect(jumpFrom(c.clone().addScaledVector(up, r + STUMP.height), up)).toBe("sprig-acorn");
  });

  it("a high jump from the ground still reaches Blink as it passes over", () => {
    const s = setup();
    const lead = blinkAt(BLINK.speed * 0.8).sub(c).normalize();
    s.runtime.land({ at: c.clone().addScaledVector(lead, r), up: lead });
    s.tick({}, 6);
    s.tick({ crouch: true }, 6);
    s.tick({ jump: true, crouch: true }, 30);
    for (let i = 0; i < 150 && !(s.character.grounded && i > 5); i++) s.tick();
    expect(s.on()).toBe("blink");
  });

  it("a timed jump off the acorn rides a pod that drops you on the crate", () => {
    const s = setup();
    let over = 0;
    for (let t = 0; t < 40; t += 0.02) if (podAt(0, t).clone().sub(c).normalize().angleTo(up) < 0.01) { over = t; break; }
    s.runtime.land({ at: c.clone().addScaledVector(up, r + ACORN.height + ACORN.radius), up: up.clone() });
    while (s.runtime.t < over - 0.6) s.tick();
    s.tick({ jump: true }, 20);
    for (let i = 0; i < 100 && !(s.character.grounded && i > 5); i++) s.tick();
    expect(s.on()).toBe("sprig-pod-0");
    const spire = trackDir(TRACK.spire);
    let drop = 0;
    for (let t = s.runtime.t; t < s.runtime.t + 40; t += 0.02) if (podAt(0, t).clone().sub(c).normalize().angleTo(spire) < 0.01) { drop = t; break; }
    while (s.runtime.t < drop - 0.3) s.tick();
    s.tick({ jump: true }, 10);
    for (let i = 0; i < 230 && !(s.character.grounded && i > 5); i++) s.tick();
    expect(s.character.feet.distanceTo(c) - r).toBeGreaterThan(5.4);
    s.tick({ jump: true }, 18);
    s.tick({ crouch: true }, 2);
    s.tick({}, 90);
    expect(s.runtime.status()).toMatchObject({ sprigCrate: "broken" });
    expect(s.lit.has("sprig")).toBe(true);
  });
});

describe("the Pebbles' log", () => {
  const cs = pebbleCenters();
  it("turns a start or respawn on the arrival pebble toward Divot, so its pin is in the first view", () => {
    const s = setup();
    s.runtime.land(s.runtime.spotOf("pebbles"));
    const c = s.character;
    const to = DIVOT.center.clone().sub(c.feet).projectOnPlane(c.up).normalize();
    expect(c.heading(new Vector3()).projectOnPlane(c.up).normalize().angleTo(to)).toBeLessThan(0.02);
  });

  const log = logEnds();
  const top = logTop(log.axis);
  const side = log.axis.clone().cross(top).normalize();
  const length = log.from.distanceTo(log.to);
  const along = (k: number, d: Vector3) => log.from.clone().addScaledVector(log.axis, k * length).addScaledVector(d.clone().normalize(), LOG.radius);
  const walk = (route: Vector3[]) => {
    const s = setup();
    const d = new Vector3(0, 1, 0).addScaledVector(log.axis, -0.5).normalize();
    s.runtime.land({ at: cs[3].clone().addScaledVector(d, RADII[3]), up: d });
    s.tick({}, 20);
    let w = 0;
    for (let i = 0; i < 60 * 6 && w < route.length && !s.deaths(); i++) {
      s.face(route[w]);
      s.tick({ z: 1 });
      if (s.character.feet.distanceTo(route[w]) < 0.5) w++;
    }
    return { s, reached: w === route.length };
  };

  it("kills you across the top", () => {
    expect(walk([along(0.05, top), along(0.5, top), along(1, top)]).s.deaths()).toBe(1);
  });

  it("carries you round the side and under to the last pebble, past the underside glint", () => {
    const under = top.clone().negate();
    const { s, reached } = walk([along(0.05, side), along(0.3, side.clone().add(under)), along(0.5, under), along(0.75, side.clone().add(under)), along(1, side)]);
    expect(reached).toBe(true);
    expect(s.deaths()).toBe(0);
    expect(s.glints.has("pebbles:g4")).toBe(true);
  });
});

describe("the thorny pebble", () => {
  const cs = pebbleCenters();
  const s = setup();
  const pad = s.runtime.blooms.find((b) => b.id === "pebbles-divot")!.pad.at;
  const up = new Vector3(0, 1, 0);
  const ahead = cs[2].clone().sub(cs[1]).projectOnPlane(up).normalize();
  const side = ahead.clone().cross(up);
  const stance = (fwd: number, lat: number) => {
    const d = up.clone().applyAxisAngle(side, -fwd).applyAxisAngle(ahead, lat);
    return { at: cs[1].clone().addScaledVector(d, RADII[1]), up: d };
  };
  type Hop = "hop" | "lead" | "run" | "long";
  const hop = (from: { at: Vector3; up: Vector3 }, to: Vector3, kind: Hop, turn = 0) => {
    s.died.length = 0;
    s.runtime.land(from);
    s.tick({}, 20);
    s.face(to);
    s.character.yaw += turn;
    if (kind === "lead") s.tick({ z: 1 }, 8);
    if (kind === "run") s.tick({ z: 1, run: true }, 10);
    if (kind === "long") s.tick({ z: 1, run: true }, 14);
    if (kind === "long") s.tick({ z: 1, run: true, crouch: true }, 2);
    s.tick({ z: 1, run: kind === "run" || kind === "long", crouch: kind === "long", jump: true }, kind === "long" ? 12 : 20);
    for (let i = 0; i < 300 && !(s.character.grounded && i > 6) && !s.died.length; i++) s.tick({ z: 1, run: kind === "run" || kind === "long" });
    return s.died[0];
  };

  it("every hop, walk-up and run from the crown or near edge of the second pebble lands on the thorny pebble, from its back slope out to 0.8 rad on either side none sails off the pebbles, and no long jump hits a thistle", () => {
    const miss: string[] = [];
    const onPebble = (i: number) => s.character.grounded && Math.abs(s.character.feet.distanceTo(cs[i]) - RADII[i]) < 0.4;
    for (const fwd of [-0.8, -0.7, -0.6, -0.5, -0.4, 0, 0.45, 0.8])
      for (const lat of [-0.35, 0, 0.35])
        for (const to of [cs[2], pad])
          for (const kind of ["hop", "lead", "run", "long"] as Hop[]) {
            const r = hop(stance(fwd, lat), to, kind);
            const name = `${kind} from ${fwd},${lat} toward ${to === pad ? "pad" : "centre"}`;
            if (r?.startsWith("pebbles:thistle")) miss.push(`${name}: ${r}`);
            else if (kind === "long") continue;
            else if (r) miss.push(`${name}: ${r}`);
            else if (fwd < 0 ? !cs.some((_, i) => onPebble(i)) : !onPebble(2)) miss.push(`${name}: missed`);
          }
    expect(miss).toEqual([]);
  });

  it("a hop well off the line can still kill you", () => {
    const hit: string[] = [];
    for (const fwd of [0.45, 0.8])
      for (const turn of [0.7, 1])
        for (const kind of ["hop", "lead", "run", "long"] as Hop[]) {
          const r = hop(stance(fwd, 0), cs[2], kind, turn);
          if (r) hit.push(r);
        }
    expect(hit.some((r) => r.startsWith("pebbles:thistle"))).toBe(true);
    expect(hit.length).toBeGreaterThan(1);
  });

  it("keeps every glint and the Divot arrival spot 1.5 m from the thistles", () => {
    const thorns = s.runtime.hazards.filter((h) => h.at.distanceTo(cs[2]) < RADII[2] + 0.5);
    expect(thorns).toHaveLength(2);
    const keep = [...s.runtime.glints.filter((g) => g.id.startsWith("pebbles:")).map((g) => g.spot.at), s.runtime.spotOf("pebbles:divot").at];
    for (const at of keep) for (const h of thorns) expect(h.at.distanceTo(at)).toBeGreaterThan(1.5);
  });
});

const cap = (k: keyof typeof CAPS) => {
  const isle = islandFrame();
  const up = isle.at(CAPS[k].k, CAPS[k].side);
  return capTop({ at: PUFFBALL.center.clone().addScaledVector(up, PUFFBALL.radius), up }, CAPS[k]);
};
const onCap = (s: ReturnType<typeof setup>, k: keyof typeof CAPS) => s.character.grounded && s.character.feet.clone().sub(cap(k).at).projectOnPlane(cap(k).up).length() < CAPS[k].cap && s.character.feet.clone().sub(cap(k).at).dot(cap(k).up) > -0.5;

describe("Puffball's caps", () => {
  const fromArrival = (hold: boolean) => {
    const s = setup();
    const isle = islandFrame();
    s.runtime.last = "puffball";
    s.runtime.land(isle.arrive);
    s.tick({}, 20);
    let boosts = 0;
    s.moves.on((e) => e.kind === "boost" && boosts++);
    s.face(cap("near").at);
    let jumped = false;
    let onJug = 0;
    for (let i = 0; i < 60 * 10 && !s.deaths(); i++) {
      const near = cap("near").at.sub(s.character.feet).projectOnPlane(s.character.up).length() < 1.3;
      const going = hold || boosts === 0;
      s.tick({ z: going ? 1 : 0, jump: !jumped && near && s.character.grounded });
      if (near) jumped = true;
      if (onCap(s, "jug")) onJug++;
    }
    return { s, boosts, onJug };
  };

  it("a jump onto the near cap with no more input hops you cap to cap onto the jug's cap, where you stop", () => {
    const { s, boosts, onJug } = fromArrival(false);
    expect(s.deaths()).toBe(0);
    expect(boosts).toBe(2);
    expect(onCap(s, "jug")).toBe(true);
    expect(onJug).toBeGreaterThan(60 * 5);
    expect(s.character.body.velocity.length()).toBeLessThan(0.2);
    expect(s.glints.has("puffball:g0"), "the glint over the first hop").toBe(true);
    const jug = s.world.bodies.find((b) => b.name === "jug" && b.position.distanceTo(cap("jug").at) < 1)!;
    expect(jug.position.distanceTo(s.character.eye(1, new Vector3()))).toBeLessThan(2.5);
  });

  it("holding forward from the arrival carries you into the jug's cup, whose lip keeps you and the jug in", () => {
    const { s, boosts, onJug } = fromArrival(true);
    expect(s.deaths()).toBe(0);
    expect(boosts).toBe(2);
    expect(onJug).toBeGreaterThan(60 * 5);
    expect(onCap(s, "jug")).toBe(true);
    expect(s.world.bodies.some((b) => b.name === "jug" && b.position.distanceTo(cap("jug").at) < 1.2)).toBe(true);
  });
});

describe("Puffball's island", () => {
  it("a run up the shrooms bounces you onto the island's underside, and you walk round its edge to the beacon", () => {
    const s = setup();
    const isle = islandFrame();
    const c = PUFFBALL.center;
    const r = PUFFBALL.radius;
    const first = c.clone().addScaledVector(isle.at(0.42), r);
    s.runtime.land(isle.arrive);
    s.tick({}, 20);
    let jumped = false;
    for (let i = 0; i < 60 * 8 && !(jumped && s.character.grounded && s.character.feet.distanceTo(isle.center) < 3.5); i++) {
      s.face(c.clone().addScaledVector(isle.at(3), r));
      const near = first.clone().sub(s.character.feet).projectOnPlane(s.character.up).length() < 1.4;
      s.tick({ z: 1, jump: s.character.grounded && ((!jumped && near) || onCap(s, "jug")) });
      if (near) jumped = true;
    }
    expect(s.deaths()).toBe(0);
    const under = isle.center.clone().addScaledVector(isle.up, -1);
    for (let i = 0; i < 60 * 3 && !s.glints.has("puffball:g1"); i++) {
      s.face(under);
      s.tick({ z: 1 });
    }
    expect(s.glints.has("puffball:g1")).toBe(true);
    const roof = isle.center.clone().addScaledVector(isle.up, 1);
    for (let i = 0; i < 60 * 5 && !s.lit.has("puffball"); i++) {
      if (s.character.feet.clone().sub(isle.center).dot(isle.up) > 0.8) s.face(roof);
      s.tick({ z: 1 });
    }
    expect(s.lit.has("puffball")).toBe(true);
  });
});

describe("the Orrery's satellite", () => {
  it("stays clear of the other moons and is caught by a jump off the outer moon as it passes overhead", () => {
    for (let t = 0; t < 120; t += 0.25)
      for (const i of [0, 1, 2]) expect(satelliteAt(t).distanceTo(orbitAt(i, t))).toBeGreaterThan(SATELLITE.radius + 2 + 1.5);
    const s = setup();
    const top = new Vector3(0, 1, 0);
    while (s.runtime.t < SATELLITE.period * 2 - 3) s.tick();
    s.runtime.land({ at: orbitAt(3, s.runtime.t).addScaledVector(top, 2.1), up: top });
    while (s.runtime.t < SATELLITE.period * 2 - 0.6) s.tick();
    s.tick({ jump: true }, 18);
    for (let i = 0; i < 120 && !(s.character.grounded && i > 5); i++) s.tick();
    expect(s.on()).toBe("orrery-satellite");
  });
});
