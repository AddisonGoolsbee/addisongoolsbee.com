// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { CharacterController, Moves, World, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { PLAYER } from "../../src/worlds/galaxy/game";
import type { Planet, Spot } from "../../src/worlds/galaxy/kit/types";
import { crumble, FLOOR, HOME, MID, SEED, tileFaces, tileKind } from "../../src/worlds/galaxy/planets/crumble";
import { GATES, PIP, ROOF, STATION, carPose, ledgeSpot, pipCenter, railDir, spoke } from "../../src/worlds/galaxy/planets/spoke";
import { CAUSEWAY, MOATS, PLANKS, dial, inMoat, plankMid, polarDir, solidAt, sunDir } from "../../src/worlds/galaxy/planets/dial";
import { ARENA, BOLT, CLOUDS, EYE, STORM, boltState, islandPose, squall } from "../../src/worlds/galaxy/planets/squall";
import { AWAY, CHUTE, NORTH, SPIKES, SPIRE, THAW, TOP, chuteDir, chuteHeight, cometAt, homeOpen, stepAt, thaw } from "../../src/worlds/galaxy/planets/thaw";
import { CRUMBLE, SPOKE, DIAL, SQUALL } from "../../src/worlds/galaxy/layout";
import { on, rotateDir } from "../../src/worlds/galaxy/kit/place";
import { wick } from "../../src/worlds/galaxy/planets/wick";

function setup(planets: Planet[]) {
  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
  const moves = new Moves(character);
  const interact = { register: () => () => undefined } as unknown as Interact;
  const deaths: string[] = [];
  const runtime = createRuntime({
    world,
    scene: new Group(),
    kit: createKit(),
    reduced: false,
    character,
    moves,
    interact,
    look: new Look(),
    planets,
    lit: new Set(),
    glints: new Set(),
    grab: () => undefined,
    reaches: () => true,
    onLit: () => undefined,
    onGlint: () => undefined,
    onFly: () => undefined,
    onPetal: () => undefined,
    onNote: () => undefined,
    pieces: new Set(),
    sees: () => true,
    onPiece: () => undefined,
    onDie: (r) => deaths.push(r),
  });
  return { world, character, moves, runtime, deaths };
}

type S = ReturnType<typeof setup>;
const idle: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false };

const tick = (s: S, input: Partial<MoveInput> = {}) => {
  const i = { ...idle, ...input };
  s.character.input = { ...i };
  s.moves.input(i);
  s.world.fixedStep();
};

const run = (s: S, seconds: number, input: (n: number) => Partial<MoveInput> = () => ({})) => {
  for (let n = 0; n < Math.round(seconds * 60); n++) tick(s, input(n));
};

const until = (s: S, seconds: number, done: () => boolean, input: (n: number) => Partial<MoveInput> = () => ({})) => {
  for (let n = 0; n < Math.round(seconds * 60); n++) {
    if (done()) return true;
    tick(s, input(n));
  }
  return done();
};

const face = (s: S, d: Vector3) => {
  const c = s.character;
  const f = d.clone().projectOnPlane(c.up);
  if (f.lengthSq() < 1e-8) return;
  f.normalize();
  c.yaw = Math.atan2(c.forward.clone().cross(f).dot(c.up), c.forward.dot(f));
};

const flat = (s: S, to: Vector3) => to.clone().sub(s.character.feet).projectOnPlane(s.character.up);
const stand = (s: S, spot: Spot) => {
  s.runtime.land(spot);
  run(s, 0.3);
};
const done = (s: S, id: string) => s.runtime.pieces.find((p) => p.id === id)?.finished;

describe("Crumble", () => {
  const C = CRUMBLE.center;
  const R = CRUMBLE.radius;

  it("lays out a gold landing, a brittle ring, a gold island and a gold cap", () => {
    const kinds = tileFaces().map((f) => tileKind(f[0].clone().add(f[1]).add(f[2]).normalize()));
    expect(kinds.filter((k) => k === "brittle").length).toBeGreaterThan(14);
    expect(kinds.filter((k) => k === "fixed").length).toBeGreaterThan(12);
    expect(tileKind(MID)).toBe("fixed");
    expect(tileKind(HOME)).toBe("fixed");
  });

  it("drops a crumbly tile you stand on and carries you down to the core floor", () => {
    const s = setup([crumble]);
    const d = MID.clone().add(HOME).normalize();
    expect(tileKind(d)).toBe("crumble");
    stand(s, on(C, R, d));
    run(s, 3);
    expect(s.deaths).toEqual([]);
    expect(s.character.grounded).toBe(true);
    expect(s.character.feet.distanceTo(C)).toBeLessThan(FLOOR + 0.3);
    expect(s.runtime.status().crumbleDown).toBeGreaterThan(0);
  });

  it("holds you on the grate over the seed from above", () => {
    const s = setup([crumble]);
    stand(s, on(C, R, HOME));
    run(s, 2, (n) => ({ jump: n % 40 < 3 }));
    expect(s.character.feet.distanceTo(C)).toBeGreaterThan(R - 0.2);
    expect(done(s, "crumble")).toBe(false);
  });

  it("gives the seed on the islet and bounces you out through the grate onto the cap", () => {
    const s = setup([crumble]);
    stand(s, on(C, FLOOR, SEED));
    expect(done(s, "crumble")).toBe(true);
    const vent = on(C, FLOOR, HOME);
    let top = 0;
    const away = MID.clone().negate();
    until(s, 1.5, () => flat(s, vent.at).length() < 0.3, () => {
      face(s, flat(s, vent.at));
      return { z: 1 };
    });
    run(s, 4, (n) => {
      top = Math.max(top, s.character.feet.distanceTo(C));
      face(s, away);
      return { jump: n < 5, z: n > 40 ? 1 : 0 };
    });
    expect(top).toBeGreaterThan(R + 0.5);
    expect(s.deaths).toEqual([]);
    expect(s.character.grounded).toBe(true);
    expect(s.character.feet.distanceTo(C)).toBeGreaterThan(R - 0.2);
  });
});

describe("Spoke", () => {
  const C = SPOKE.center;
  const R = SPOKE.radius;
  const onRoof = (s: S, i: number, t: number) => {
    const p = carPose(i, t);
    const up = p.at.clone().sub(C).normalize();
    s.runtime.land({ at: p.at.clone().addScaledVector(up, ROOF / 2 - 0.65 + 0.4), up });
  };
  it("knocks a standing rider off at a bar and lets a crouched one through an arch", () => {
    const hurdle = GATES[0];
    const arch = GATES[1];
    const start = (STATION.angle + hurdle.at - 0.5 - (STATION.angle - 0.6)) * ((R + ROOF / 2 + 0.25) / 4);
    const stood = setup([spoke]);
    stood.runtime.land(stood.runtime.spotOf("spoke"));
    for (let n = 0; n < Math.round(start * 60); n++) tick(stood);
    onRoof(stood, 0, stood.runtime.t);
    run(stood, 3);
    expect(stood.character.ground?.body?.name ?? "").not.toMatch(/spoke-car-0/);
    const ducked = setup([spoke]);
    const t0 = (STATION.angle + arch.at - 0.5 - (STATION.angle - 0.6)) * ((R + ROOF / 2 + 0.25) / 4);
    for (let n = 0; n < Math.round(t0 * 60); n++) tick(ducked);
    onRoof(ducked, 0, ducked.runtime.t);
    run(ducked, 3, () => ({ crouch: true }));
    expect(ducked.character.ground?.body?.name).toBe("spoke-car-0");
  });

  it("keeps a rider who hops a bar riding the same car", () => {
    const hurdle = GATES[0];
    const s = setup([spoke]);
    s.runtime.land(s.runtime.spotOf("spoke"));
    const t0 = (hurdle.at - 0.5 + 0.6) * ((R + ROOF / 2 + 0.25) / 4);
    for (let n = 0; n < Math.round(t0 * 60); n++) tick(s);
    onRoof(s, 0, s.runtime.t);
    run(s, 0.3);
    const bar = railDir(STATION.angle + hurdle.at);
    let hopped = false;
    run(s, 3, () => {
      const at = s.character.feet.sub(C).normalize();
      const ahead = at.angleTo(bar) * (R + ROOF);
      const jump = !hopped && ahead < 0.95;
      if (jump) hopped = true;
      return { jump };
    });
    expect(hopped).toBe(true);
    expect(s.deaths).toEqual([]);
    expect(s.character.ground?.body?.name).toBe("spoke-car-0");
    expect(s.character.feet.sub(C).normalize().angleTo(railDir(STATION.angle))).toBeGreaterThan(hurdle.at + 0.3);
  });

  it("keeps the ledge out of reach from a roof but in reach from the top of Pip", () => {
    const ledge = ledgeSpot();
    expect(ledge.at.distanceTo(C) - R).toBeGreaterThan(ROOF + 4.45 + 0.8);
    const pip = pipCenter();
    expect(pip.distanceTo(C) - PIP.radius - R - ROOF - 1.07).toBeGreaterThan(PIP.range);
    const s = setup([spoke]);
    const top = pip.clone().sub(C).normalize();
    stand(s, on(pip, PIP.radius, top));
    expect(s.world.zoneAt(s.character.body.position)?.name).toBe("spoke-pip");
    const ok = until(s, 4, () => done(s, "spoke") === true, () => {
      face(s, flat(s, ledge.at));
      return { z: 1, jump: s.character.grounded && flat(s, ledge.at).length() < 3.2 };
    });
    expect(ok).toBe(true);
  });

  it("hands a rider who jumps under Pip to Pip's pull", () => {
    const s = setup([spoke]);
    const up = pipCenter().sub(C).normalize();
    expect(s.world.zoneAt(C.clone().addScaledVector(up, R + ROOF + 1.07))?.name).toBe("spoke");
    expect(s.world.zoneAt(C.clone().addScaledVector(up, R + ROOF + 3.3))?.name).toBe("spoke-pip");
  });
});

describe("Dial", () => {
  it("lets the night build the causeway from the outer edge inward", () => {
    const causeway = PLANKS.filter((p) => CAUSEWAY.some((c) => c === p.from));
    expect(causeway.length).toBe(CAUSEWAY.length - 1);
    const first = causeway.map((p) => {
      for (let t = 0; t < 40; t += 0.05) if (solidAt(p, sunDir(t, false))) return t;
      return Infinity;
    });
    for (let i = 1; i < first.length; i++) expect(first[i]).toBeGreaterThan(first[i - 1]);
    expect(first[first.length - 1] - first[0]).toBeGreaterThan(1.5);
  });

  it("opens the pole lilies only by day and the trench planks only by night", () => {
    for (let t = 0; t < 40; t += 0.5) {
      const sun = sunDir(t, false);
      for (const p of PLANKS) if (solidAt(p, sun)) expect(plankMid(p).dot(sun) > 0).toBe(p.polarity === "day");
    }
    expect(MOATS.every((m) => inMoat(polarDir(m.polar, 77)))).toBe(true);
  });

  it("kills anyone over a trench without a plank", () => {
    const s = setup([dial]);
    const d = polarDir(MOATS[1].polar, 140);
    s.character.teleport(DIAL.center.clone().addScaledVector(d, DIAL.radius + 2), d);
    run(s, 2 / 60);
    expect(s.runtime.dying).toBe(true);
  });
});

describe("Squall", () => {
  it("lifts every island to just under a jump of the eye's pull", () => {
    let best = Infinity;
    for (let t = 0; t < 60; t += 0.05)
      for (let i = 0; i < STORM.islands; i++) {
        const p = islandPose(i, t);
        if (p.lift > 0.99) best = Math.min(best, EYE.distanceTo(p.at) - STORM.thick / 2 - STORM.eye);
      }
    expect(best - 1.07).toBeGreaterThan(STORM.range);
    expect(best - 1.07 - 2.2).toBeLessThan(STORM.range);
  });

  it("strikes each cloud in turn with a warning first", () => {
    const seen = CLOUDS.map(() => new Set<string>());
    for (let t = 0; t < BOLT.cycle * 2; t += 0.05) CLOUDS.forEach((c, i) => seen[i].add(boltState(c.phase, t)));
    for (const s of seen) expect([...s].sort()).toEqual(["calm", "charge", "strike"]);
  });

  it("takes three pounds on the back of the beast to win the seed", () => {
    const s = setup([squall]);
    stand(s, on(EYE, STORM.eye, ARENA.check));
    expect(s.runtime.status().squallGlower).not.toBe("gone");
    const beast = s.world.bodies.find((b) => b.name === "squall-glower")!;
    for (let hit = 0; hit < 3; hit++) {
      run(s, 1.4);
      const up = beast.position.clone().sub(EYE).normalize();
      const back = new Vector3(0, 0, 1).applyQuaternion(beast.quaternion);
      s.runtime.land({ at: beast.position.clone().addScaledVector(up, 0.68).addScaledVector(back, 0.6), up });
      run(s, 0.1);
      run(s, 0.3, (n) => ({ jump: n < 3 }));
      run(s, 1.2, (n) => ({ crouch: n < 3 }));
      expect(s.runtime.status().squallHits).toBe(hit + 1);
    }
    run(s, 3);
    expect(s.runtime.status().squallGlower).toBe("gone");
  });

  it("brings you back to the eye once you have reached it", () => {
    const s = setup([squall]);
    expect(s.runtime.spotOf("squall").at.distanceTo(EYE)).toBeGreaterThan(10);
    stand(s, on(EYE, STORM.eye, ARENA.check));
    run(s, 0.3);
    const down = SQUALL.center.clone().sub(EYE).normalize().negate();
    s.runtime.land({ at: SQUALL.center.clone().addScaledVector(down, SQUALL.radius + 0.05), up: down });
    run(s, 4);
    expect(s.deaths.length).toBe(1);
    expect(s.character.feet.distanceTo(EYE)).toBeLessThan(STORM.eye + 0.5);
  });
});

describe("Thaw", () => {
  const span = (CHUTE.to - CHUTE.from) / CHUTE.segments;
  const cometVel = (s: S) => s.world.bodies.find((x) => x.name === "thaw-core")!.pointVelocity(s.character.body.position, new Vector3());
  const hopNow = (s: S, th: number) => {
    const c = s.character;
    const v = c.body.velocity.clone().sub(cometVel(s)).projectOnPlane(c.up).length();
    const g = CHUTE.gaps.map((i) => CHUTE.from + i * span).find((x) => x + CHUTE.gap * span > th);
    return c.grounded && g !== undefined && v > 1 && g - th < 0.08 * Math.max(1, (v / 5.5) ** 2);
  };
  const slide = (s: S, brake: boolean, hold = 1) => {
    run(s, 0.1);
    const start = chuteDir(CHUTE.from + 0.08);
    s.runtime.land({ at: cometAt(s.runtime.t).addScaledVector(start, THAW.shell + chuteHeight(CHUTE.from + 0.08) + 0.05), up: start });
    let fastest = 0;
    const lateral = AWAY.clone().cross(chuteDir(0)).normalize();
    let held = -20;
    until(s, 16, () => done(s, "thaw") === true || s.deaths.length > 0, () => {
      const c = s.character;
      fastest = Math.max(fastest, s.runtime.status().thawSpeed as number);
      const rel = c.feet.sub(cometAt(s.runtime.t));
      const theta = Math.atan2(rel.dot(AWAY), rel.dot(chuteDir(0)));
      const along = chuteDir((theta < -1 ? theta + 2 * Math.PI : theta) + 0.3).sub(chuteDir(theta < -1 ? theta + 2 * Math.PI : theta)).normalize();
      if (theta < -1 && theta > -Math.PI / 2 - 0.2) {
        const pillar = cometAt(s.runtime.t).addScaledVector(AWAY.clone().negate(), THAW.shell);
        face(s, flat(s, pillar));
        return { z: 1, jump: c.grounded && flat(s, pillar).length() < 1.2 };
      }
      face(s, along);
      const off = rel.dot(lateral);
      const gap = theta > CHUTE.from && hopNow(s, theta);
      if (gap && held < -10) held = hold;
      held--;
      return { z: brake ? -1 : 1, x: Math.max(-1, Math.min(1, -off * 0.8)), jump: held >= 0 };
    });
    return { fastest, deaths: [...s.deaths] };
  };

  const cross = (gap: number, speed: number, hold: number) => {
    const s = setup([thaw]);
    run(s, 0.1);
    const g0 = CHUTE.from + gap * span;
    const th0 = g0 - 0.09;
    const at = cometAt(s.runtime.t).addScaledVector(chuteDir(th0), THAW.shell + chuteHeight(th0) + 0.05);
    s.runtime.land({ at, up: chuteDir(th0) });
    const base = s.world.bodies.find((x) => x.name === "thaw-core")!.pointVelocity(at, new Vector3());
    s.character.body.velocity.copy(base).addScaledVector(chuteDir(th0 + Math.PI / 2).projectOnPlane(s.character.up).normalize(), speed);
    let held = -20;
    let out = "";
    until(s, 5, () => out !== "", () => {
      const c = s.character;
      const rel = c.feet.sub(cometAt(s.runtime.t));
      let th = Math.atan2(rel.dot(AWAY), rel.dot(NORTH));
      if (th < -1) th += 2 * Math.PI;
      const on = (c.ground?.body?.name ?? "").startsWith("thaw-chute");
      if (done(s, "thaw")) out = "shrine";
      else if (s.deaths.length) out = "died";
      else if (c.grounded && on && th > g0 + CHUTE.gap * span + 0.05) out = "clear";
      else if (th < CHUTE.to && rel.length() < THAW.shell + chuteHeight(th) - 1.5) out = "fell";
      face(s, chuteDir(th + Math.PI / 2));
      if (hold > 0 && hopNow(s, th) && held < -10) held = hold;
      held--;
      return { z: 1, jump: held >= 0 };
    });
    return out;
  };

  const ride = (speed: number, hold: number, hops: number) => {
    const last = CHUTE.from + (CHUTE.gaps[CHUTE.gaps.length - 1] + CHUTE.gap) * span;
    const s = setup([thaw]);
    run(s, 0.1);
    const th0 = CHUTE.from + CHUTE.gaps[0] * span - 0.09;
    const at = cometAt(s.runtime.t).addScaledVector(chuteDir(th0), THAW.shell + chuteHeight(th0) + 0.05);
    s.runtime.land({ at, up: chuteDir(th0) });
    const base = s.world.bodies.find((x) => x.name === "thaw-core")!.pointVelocity(at, new Vector3());
    s.character.body.velocity.copy(base).addScaledVector(chuteDir(th0 + Math.PI / 2).projectOnPlane(s.character.up).normalize(), speed);
    let held = -20;
    let left = hops;
    let out = "";
    until(s, 8, () => out !== "", () => {
      const c = s.character;
      const rel = c.feet.sub(cometAt(s.runtime.t));
      let th = Math.atan2(rel.dot(AWAY), rel.dot(NORTH));
      if (th < -1) th += 2 * Math.PI;
      const on = (c.ground?.body?.name ?? "").startsWith("thaw-chute");
      if (done(s, "thaw")) out = "shrine";
      else if (s.deaths.length) out = "died";
      else if (hops < CHUTE.gaps.length && left === 0 && c.grounded && on && th > last + 0.01) out = "crossed";
      else if (th < CHUTE.to && rel.length() < THAW.shell + chuteHeight(th) - 1.5) out = "fell";
      face(s, chuteDir(th + Math.PI / 2));
      if (left > 0 && on && hopNow(s, th) && held < -10) {
        held = hold;
        left--;
      }
      held--;
      return { z: 1, x: Math.max(-1, Math.min(1, -rel.dot(AWAY.clone().cross(NORTH).normalize()) * 0.8)), jump: held >= 0 };
    });
    return out;
  };

  it("drops a rider who slides into a gap without hopping, even at top speed", () => {
    for (const gap of CHUTE.gaps) for (const speed of [5, CHUTE.top]) expect(cross(gap, speed, 0), `gap ${gap} at ${speed}`).toBe("fell");
  });

  it("clears every gap with a hop at low and top speed", () => {
    for (const gap of CHUTE.gaps) for (const speed of [5, CHUTE.top]) for (const hold of [8, 28]) expect(["clear", "shrine"], `gap ${gap} at ${speed} held ${hold}`).toContain(cross(gap, speed, hold));
  });

  it("drops a top-speed rider who hops the first gap but not the second", () => {
    for (const hold of [8, 16, 28]) expect(["fell", "died"], `held ${hold}`).toContain(ride(CHUTE.top, hold, 1));
  });

  it("rides both gaps with two hops onto the shrine at low and top speed", () => {
    for (const speed of [5, CHUTE.top]) for (const hold of [8, 28]) expect(ride(speed, hold, 2), `${speed} held ${hold}`).toBe("shrine");
  });

  it("climbs the spire steps with plain jumps", () => {
    const s = setup([thaw]);
    run(s, 0.1);
    s.runtime.land(s.runtime.spotOf("thaw"));
    const top = (k: number) => cometAt(s.runtime.t).add(stepAt(k)).addScaledVector(stepAt(k).normalize(), 0.2);
    let held = 0;
    for (let k = 1; k <= SPIRE.steps + 1; k++) {
      held = -10;
      const goal = () => (k > SPIRE.steps ? cometAt(s.runtime.t).addScaledVector(TOP, THAW.shell + SPIRE.height) : top(k));
      const ok = until(s, 6, () => s.character.grounded && flat(s, goal()).length() < 0.5 && s.character.feet.distanceTo(goal()) < 0.8, () => {
        face(s, flat(s, goal()));
        const d = flat(s, goal()).length();
        const below = goal().distanceTo(cometAt(s.runtime.t)) - s.character.feet.distanceTo(cometAt(s.runtime.t)) > 0.3;
        if (s.character.grounded && d < 2.6 && below && held < -2) held = 30;
        held--;
        return { z: d > 0.3 ? 1 : 0, jump: held > 0 };
      });
      expect(ok, `step ${k}`).toBe(true);
    }
    expect(s.deaths).toEqual([]);
  });

  it("sends you down the chute, over the icicles and onto the shrine", () => {
    const s = setup([thaw]);
    const r = slide(s, false);
    expect(r.deaths).toEqual([]);
    expect(r.fastest).toBeGreaterThan(8);
    expect(done(s, "thaw")).toBe(true);
  });

  it("flings a fast rider onto the shrine however long the gap hops are held", () => {
    for (const hold of [6, 14, 20]) {
      const s = setup([thaw]);
      const r = slide(s, false, hold);
      expect(r.deaths, `hold ${hold}`).toEqual([]);
      expect(done(s, "thaw"), `hold ${hold}`).toBe(true);
    }
  });

  it("drops a rider who brakes into the icicles", () => {
    const s = setup([thaw]);
    const r = slide(s, true);
    expect(done(s, "thaw")).toBe(false);
    expect(r.deaths.length + (s.character.feet.distanceTo(cometAt(s.runtime.t)) < THAW.shell + 1 ? 1 : 0)).toBeGreaterThan(0);
  });

  const inside = (s: S) => s.character.feet.sub(cometAt(s.runtime.t)).normalize().angleTo(AWAY.clone().negate()) < SPIKES.inner;

  it("is too wide to long jump on foot", () => {
    const s = setup([thaw]);
    run(s, 0.1);
    const start = rotateDir(AWAY.clone().negate(), NORTH, SPIKES.outer + 0.45);
    s.runtime.land({ at: cometAt(s.runtime.t).addScaledVector(start, THAW.shell + 0.05), up: start });
    const goal = () => cometAt(s.runtime.t).addScaledVector(AWAY, -THAW.shell);
    const edge = () => s.character.feet.sub(cometAt(s.runtime.t)).normalize().angleTo(AWAY.clone().negate()) < SPIKES.outer + 0.05;
    until(s, 3, () => edge() || s.deaths.length > 0, () => (face(s, flat(s, goal())), { z: 1, run: true }));
    expect(s.deaths).toEqual([]);
    run(s, 2, (n) => (face(s, flat(s, goal())), { z: 1, run: true, crouch: n < 4, jump: n === 2 }));
    expect(s.deaths.length).toBeGreaterThan(0);
  });

  it("cannot be skipped by jumping off the spire", () => {
    const s = setup([thaw]);
    run(s, 0.1);
    s.runtime.land({ at: cometAt(s.runtime.t).addScaledVector(TOP, THAW.shell + SPIRE.height + 0.05), up: TOP.clone() });
    const goal = () => cometAt(s.runtime.t).addScaledVector(AWAY, -THAW.shell);
    run(s, 0.3, () => (face(s, flat(s, goal())), { z: 1, run: true }));
    run(s, 4, (n) => (face(s, flat(s, goal())), { z: 1, run: true, jump: n < 8 }));
    expect(s.deaths.length > 0 || !inside(s)).toBe(true);
  });

  it("opens the home bloom while Wick is overhead and flies it there", () => {
    const open = Array.from({ length: THAW.period }, (_, t) => homeOpen(t));
    expect(open.filter(Boolean).length).toBeGreaterThan(40);
    expect(open.filter((x) => !x).length).toBeGreaterThan(40);
    for (const t of [3, 30, THAW.period - 30]) {
      expect(homeOpen(t)).toBe(true);
      const s = setup([wick, thaw]);
      run(s, t);
      const home = s.runtime.blooms.find((b) => b.id === "thaw-home")!;
      expect(home.hidden!()).toBe(false);
      s.runtime.land(home.pad);
      run(s, 0.4);
      s.runtime.fly(home, s.character.body.position.clone());
      run(s, (s.runtime.flying?.time ?? 0) + 1);
      expect(s.runtime.current, `t ${t}`).toBe("wick");
      expect(s.character.grounded).toBe(true);
      expect(s.character.feet.distanceTo(s.runtime.spotOf("wick").at), `t ${t}`).toBeLessThan(2);
    }
  });
});

