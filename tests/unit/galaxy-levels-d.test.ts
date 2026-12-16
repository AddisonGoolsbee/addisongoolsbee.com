// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { CharacterController, Moves, World, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import type { Spot } from "../../src/worlds/galaxy/kit/types";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { BEAT, PIER, SPECK, pierAt, pierOn } from "../../src/worlds/galaxy/planets/yonder";
import { BELL_CENTER, HOME_AZ, SPIRE, domeSpot, ringAt, wallSpot } from "../../src/worlds/galaxy/planets/lull";
import { BALL, DISC, DISC_MID, GATE, TEE, cupSpot, discTee, gateShut } from "../../src/worlds/galaxy/planets/divot";
import { CAGE, NEST } from "../../src/worlds/galaxy/planets/mote";
import { DIVOT, HUSH, LULL, MOTE, YONDER } from "../../src/worlds/galaxy/layout";
import { MOONLET, moonCenter, moonDir } from "../../src/worlds/galaxy/planets/hush";
import { on } from "../../src/worlds/galaxy/kit/place";

function setup() {
  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
  const moves = new Moves(character);
  const interact = { register: () => () => undefined } as unknown as Interact;
  const lit = new Set<string>();
  const glints = new Set<string>();
  const deaths: string[] = [];
  const notes: string[] = [];
  const pieces = new Set<string>();
  const runtime = createRuntime({
    world,
    scene: new Group(),
    kit: createKit(),
    reduced: false,
    character,
    moves,
    interact,
    look: new Look(),
    planets: PLANETS,
    lit,
    glints,
    grab: () => undefined,
    reaches: () => true,
    onLit: () => undefined,
    onGlint: () => undefined,
    onFly: () => undefined,
    onPetal: () => undefined,
    onNote: (e) => notes.push(e),
    pieces,
    sees: () => true,
    onPiece: () => undefined,
    onDie: (r) => deaths.push(r),
  });
  return { world, character, moves, runtime, lit, glints, deaths, notes, pieces };
}

type S = ReturnType<typeof setup>;
const idle: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false };

const tick = (s: S, input: Partial<MoveInput> = {}) => {
  s.character.input = { ...idle, ...input };
  s.moves.input(s.character.input);
  s.world.fixedStep();
};

const run = (s: S, seconds: number, input: Partial<MoveInput> | ((i: number) => Partial<MoveInput>) = {}, until?: () => boolean) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    tick(s, typeof input === "function" ? input(i) : input);
    if (until?.()) return true;
  }
  return false;
};

const stand = (s: S, planet: string, spot: Spot) => {
  s.runtime.last = planet;
  s.runtime.land(spot);
  run(s, 0.4);
};

function face(s: S, to: Vector3) {
  const c = s.character;
  const d = to.clone().sub(c.body.position).projectOnPlane(c.up);
  if (d.lengthSq() < 1e-6) return;
  d.normalize();
  c.yaw = Math.atan2(c.forward.clone().cross(d).dot(c.up), c.forward.dot(d));
}

const status = (s: S) => s.runtime.status();

describe("Yonder", () => {
  const waitWindow = (s: S) => run(s, BEAT.period + 0.2, {}, () => s.runtime.t % BEAT.period < 0.05);

  it("sprints across the blinking pier and off its end onto the speck", () => {
    const s = setup();
    stand(s, "yonder", pierAt(-62));
    expect(s.runtime.current).toBe("yonder");
    expect(waitWindow(s)).toBe(true);
    const far = new Vector3(-200, PIER.top + 1, PIER.z);
    let landed = false;
    run(s, 4, () => {
      face(s, far);
      return { z: 1, run: true };
    }, () => (landed = s.runtime.pieces.find((p) => p.id === "yonder")!.finished));
    expect(s.deaths).toEqual([]);
    expect(landed).toBe(true);
    expect(s.character.feet.distanceTo(SPECK.center)).toBeLessThan(SPECK.radius + 0.3);
  });

  it("drops you into space if you walk off the end", () => {
    const s = setup();
    stand(s, "yonder", pierAt(PIER.tip + 2));
    expect(waitWindow(s)).toBe(true);
    const far = new Vector3(-200, PIER.top + 1, PIER.z);
    run(s, 4, () => {
      face(s, far);
      return { z: 1 };
    }, () => s.runtime.dying);
    expect(s.deaths).toEqual(["space"]);
  });

  it("lets go of you when the far pier goes dark", () => {
    const s = setup();
    stand(s, "yonder", pierAt(PIER.tip + 3));
    expect(pierOn(s.runtime.t)).toBe(true);
    expect(run(s, BEAT.period, {}, () => s.runtime.dying)).toBe(true);
    expect(pierOn(s.runtime.t)).toBe(false);
  });

  it("keeps the near pier and planet top under you", () => {
    const s = setup();
    stand(s, "yonder", on(YONDER.center, YONDER.radius, new Vector3(0, 1, 0)));
    run(s, BEAT.period);
    expect(s.runtime.dying).toBe(false);
    stand(s, "yonder", pierAt(PIER.seam + 0.4));
    run(s, BEAT.period);
    expect(s.runtime.dying).toBe(false);
  });
});

describe("Lull", () => {
  it("pulls a jump at the spire's foot onto its wall", () => {
    const s = setup();
    const foot = on(LULL.center, LULL.radius, new Vector3(Math.cos(HOME_AZ) * 0.45, 1, Math.sin(HOME_AZ) * 0.45).normalize());
    stand(s, "lull", foot);
    const spire = LULL.center.clone().add(new Vector3(0, LULL.radius + 3, 0));
    const onWall = run(s, 2.5, (i) => {
      face(s, spire);
      return { z: i > 10 && i < 40 ? 1 : 0, jump: i > 20 && i < 40 };
    }, () => s.character.grounded && Math.abs(s.character.up.y) < 0.1);
    expect(onWall).toBe(true);
  });

  it("kills you when a ring slides through you outside its gap", () => {
    const s = setup();
    stand(s, "lull", wallSpot(7, HOME_AZ));
    expect(s.character.grounded && s.deaths.length === 0).toBe(true);
    const hit = run(s, 26, {}, () => s.runtime.dying);
    expect(hit).toBe(true);
    expect(s.deaths[0]).toBe("lull:ring");
  });

  it("climbs the wall to the dome, hopping each ring", () => {
    const s = setup();
    stand(s, "lull", wallSpot(SPIRE.foot + 0.6, HOME_AZ + 0.6));
    const top = LULL.center.clone().add(new Vector3(0, LULL.radius + SPIRE.height + 3, 0));
    let onDome = false;
    let hop = 0;
    run(s, 10, () => {
      face(s, top);
      const feet = s.character.feet.y - (LULL.center.y + LULL.radius);
      const above = [0, 1, 2].map((i) => ringAt(i, s.runtime.t)).filter((r) => r.live && r.h > feet).map((r) => r.h - feet);
      if (above.some((d) => d < 1.6) && s.character.grounded && hop <= 0) hop = 24;
      hop--;
      const wait = !s.character.grounded && above.some((d) => d > 1.6 && d < 4);
      return { z: wait ? 0 : 1, jump: hop > 0 };
    }, () => (onDome = s.character.grounded && s.character.up.y > 0.9 && s.character.feet.y > LULL.center.y + LULL.radius + SPIRE.height));
    expect(s.deaths).toEqual([]);
    expect(onDome).toBe(true);
  });

  it("needs a high jump from anywhere near the dome top to reach the bell, which lights the beacon", () => {
    const plain = setup();
    stand(plain, "lull", domeSpot(0.05, 0));
    run(plain, 2, (i) => ({ jump: i < 10 || (i > 26 && i < 30) }));
    expect(plain.character.feet.distanceTo(BELL_CENTER)).toBeGreaterThan(3);
    const s = setup();
    stand(s, "lull", domeSpot(0.05, 0));
    run(s, 0.1, { crouch: true });
    run(s, 3, (i) => ({ crouch: i < 10, jump: i < 12 }));
    expect(s.character.feet.distanceTo(BELL_CENTER)).toBeLessThan(1.8);
    expect(s.character.grounded).toBe(true);
    const off = setup();
    stand(off, "lull", domeSpot(0.35, 2));
    run(off, 0.1, { crouch: true });
    run(off, 3, (i) => ({ crouch: i < 10, jump: i < 12 }));
    expect(off.character.feet.distanceTo(BELL_CENTER)).toBeLessThan(1.8);
    const top = BELL_CENTER.clone().add(new Vector3(0, 3, 0));
    run(s, 4, () => {
      face(s, top);
      return { z: 1 };
    }, () => s.lit.has("lull"));
    expect(s.lit.has("lull")).toBe(true);
  });
});

describe("Divot", () => {
  it("rolls a putt from the disc's tee over the rim and into the cup underneath", () => {
    const shoot = (speed: number) => {
      const t = setup();
      const bb = t.world.bodies.find((b) => b.name === "divot-ball")!;
      const tee = discTee();
      bb.teleport(tee.at, bb.quaternion);
      bb.velocity.set(0, 0, 0);
      run(t, 0.3);
      const side = DISC_MID.clone().sub(tee.at).projectOnPlane(DISC.up).normalize();
      bb.velocity.copy(side).multiplyScalar(speed).addScaledVector(DISC.up, 0.8);
      let low = Infinity;
      const cup = DISC_MID.clone().addScaledVector(DISC.up, -DISC.edge - BALL.radius).addScaledVector(side, DISC.cup);
      run(t, 5, {}, () => {
        low = Math.min(low, bb.position.distanceTo(cup));
        return false;
      });
      return low;
    };
    expect(shoot(5.2)).toBeLessThan(0.4);
  });

  it("lets a putt through the gate to the second cup only while the gate is down", () => {
    const putt = (shut: boolean) => {
      const t = setup();
      const bb = t.world.bodies.find((b) => b.name === "divot-ball")!;
      expect(run(t, GATE.period + 0.2, {}, () => (gateShut(t.runtime.t) === 1) === shut && (t.runtime.t % GATE.period) / GATE.period < (shut ? 0.6 : 0.05))).toBe(true);
      const cup = cupSpot(1);
      const mouth = on(DIVOT.center, DIVOT.radius, TEE).at.sub(cup.at).projectOnPlane(cup.up).normalize();
      bb.teleport(cup.at.clone().addScaledVector(mouth, 1.8).addScaledVector(cup.up, BALL.radius + 0.02), bb.quaternion);
      bb.velocity.copy(mouth).multiplyScalar(-2.6);
      run(t, 1.5);
      return t.runtime.status().divotSunk;
    };
    expect(putt(false)).toBe(1);
    expect(putt(true)).toBe(0);
  });
});

describe("the Hush", () => {
  it("catches a jump timed under its passing moon", () => {
    const s = setup();
    const lead = 0.45;
    stand(s, "hush", on(HUSH.center, HUSH.radius, moonDir(s.runtime.t + 0.4 + lead)));
    run(s, 0.4);
    run(s, 0.3, { jump: true });
    const onMoon = run(s, 3, {}, () => s.character.grounded && s.character.feet.distanceTo(moonCenter(s.runtime.t)) < MOONLET.radius + 0.3);
    expect(onMoon).toBe(true);
    run(s, 1);
    expect(s.character.feet.distanceTo(moonCenter(s.runtime.t))).toBeLessThan(MOONLET.radius + 0.3);
  });

  it("lets a standing player pass under the moon", () => {
    const s = setup();
    stand(s, "hush", on(HUSH.center, HUSH.radius, moonDir(s.runtime.t + 0.8)));
    run(s, 2);
    expect(s.character.grounded).toBe(true);
    expect(s.character.feet.distanceTo(HUSH.center)).toBeLessThan(HUSH.radius + 0.2);
  });
});

describe("Mote", () => {
  it("wakes the burr near its hollow and lures it into the cage twice to free the beacon", () => {
    const s = setup();
    stand(s, "mote", on(MOTE.center, MOTE.radius, NEST.clone().add(CAGE.clone().multiplyScalar(0.9)).normalize()));
    expect(run(s, 2, {}, () => status(s).moteBurr === "chase")).toBe(true);
    const beyond = on(MOTE.center, MOTE.radius, CAGE.clone().add(CAGE.clone().sub(NEST).multiplyScalar(0.35)).normalize());
    const aside = on(MOTE.center, MOTE.radius, CAGE.clone().add(CAGE.clone().cross(NEST).normalize().multiplyScalar(0.55)).normalize());
    for (const to of [aside, beyond])
      run(s, 3, () => {
        face(s, to.at);
        return { z: 1, run: true };
      }, () => s.character.feet.distanceTo(to.at) < 0.6);
    expect(run(s, 12, {}, () => status(s).moteCage === 0)).toBe(true);
    expect(s.deaths).toEqual([]);
    expect(s.notes).toEqual(["mote:cage:1", "mote:cage:2"]);
    const lamp = s.runtime.beacons.find((b) => b.id === "mote")!;
    run(s, 4, () => {
      face(s, lamp.spot.at);
      return { z: 1 };
    }, () => s.lit.has("mote"));
    expect(s.lit.has("mote")).toBe(true);
  });

  it("kills you when the burr catches you", () => {
    const s = setup();
    stand(s, "mote", on(MOTE.center, MOTE.radius, NEST.clone().add(CAGE.clone().multiplyScalar(-0.6)).normalize()));
    expect(run(s, 8, {}, () => s.runtime.dying)).toBe(true);
    expect(s.deaths).toEqual(["mote:burr"]);
    run(s, 0.6);
    expect(status(s).moteBurr).toBe("sleep");
  });
});
