// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Box3, Color, Group, InstancedMesh, Mesh, MeshBasicMaterial, type Object3D, Quaternion, Vector3 } from "three";
import { CharacterController, Moves, World, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { ON_BLOOM, createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { rotateDir } from "../../src/worlds/galaxy/kit/place";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { DISC, DISC_MID, GATE, boardPad, cupSpot, discLanding, discTee, signSpot, standSpot, underDisc } from "../../src/worlds/galaxy/planets/divot";
import { DIVOT, SPRIG } from "../../src/worlds/galaxy/layout";
import { PUTT, clock, createPuttView } from "../../src/worlds/galaxy/planets/divot-putt";
import { createArcView } from "../../src/worlds/galaxy/throw";
import { RIG, watchSeat } from "../../src/worlds/galaxy/rig";
import { palette } from "../../src/palette";
import { RADII, pebbleCenters } from "../../src/worlds/galaxy/planets/pebbles";
import { beside, facing } from "../../src/worlds/galaxy/kit/place";

function setup(steps = 1, pieces: string[] = []) {
  const world = new World({ gravity: [] });
  const scene = new Group();
  const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
  const moves = new Moves(character);
  const runtime = createRuntime({ world, scene, kit: createKit(), reduced: false, character, moves, interact: { register: () => () => undefined } as unknown as Interact, look: new Look(), planets: PLANETS.filter((p) => p.id === "divot"), lit: new Set(), glints: new Set(), pieces: new Set(pieces), grab: () => undefined, reaches: () => true, onLit: () => undefined, onGlint: () => undefined, onFly: () => undefined, onPetal: () => undefined, onNote: () => undefined, sees: () => true, onPiece: () => undefined, onDie: () => undefined });
  const ball = world.bodies.find((b) => b.name === "divot-ball")!;
  const idle: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false };
  const eye = new Vector3();
  const up = new Vector3();
  const ahead = new Vector3();
  const view = { from: null as ((eye: Vector3) => Vector3) | null };
  const camera = (out: Vector3) => {
    if (view.from) return view.from(out);
    const w = runtime.watch;
    if (!w) return out.copy(character.feet).addScaledVector(character.up, 1.3).addScaledVector(character.heading(ahead), -RIG.distance);
    world.gravityAt(w.at, up).negate().normalize();
    return watchSeat(w.at, up, ahead.copy(w.ahead).projectOnPlane(up).normalize(), out);
  };
  const tick = (i: Partial<MoveInput> = {}, n = 1) => {
    for (let k = 0; k < n; k++) {
      character.input = { ...idle, ...i };
      moves.input(character.input);
      for (let j = 0; j < steps; j++) world.fixedStep();
      runtime.frame(steps / 60, camera(eye));
    }
  };
  const status = () => runtime.status();
  runtime.last = "divot";
  runtime.land(standSpot());
  tick({}, 60);
  const strip = () => scene.getObjectByName("putt-strip") as Mesh;
  const dots = () => {
    const line = scene.getObjectByName("putt-line")!;
    const g = strip().geometry;
    const p = g.getAttribute("position");
    const n = Math.min(g.drawRange.count, g.index!.count) / 6;
    return line.visible ? Array.from({ length: n }, (_, k) => new Vector3().fromBufferAttribute(p, 4 * k).add(new Vector3().fromBufferAttribute(p, 4 * k + 1)).multiplyScalar(0.5)) : [];
  };
  const shown = () => {
    const line = scene.getObjectByName("putt-line")!;
    return line.visible && (dots().length > 0 || line.children.some((o) => o !== strip() && o.visible));
  };
  const ring = () => scene.getObjectByName("putt-line")!.children.find((o) => o !== strip())!;
  return { world, scene, character, runtime, ball, tick, status, dots, shown, strip, ring, eye, view };
}

type S = ReturnType<typeof setup>;
const B068_PHASE = 0.7;
const vec = (s: string) => new Vector3(...s.split(" ").map(Number));

function aim(s: S, to: Vector3) {
  const c = s.character;
  const d = to.clone().sub(s.ball.position).projectOnPlane(c.up).normalize();
  c.yaw = Math.atan2(c.forward.clone().cross(d).dot(c.up), c.forward.dot(d));
  s.tick({}, 30);
}

function putt(s: S, ready: () => boolean = () => true, readFirst = false, hold = 20) {
  for (let k = 0; k < 600 && !ready(); k++) s.tick();
  const standing = String(s.status().divotLine);
  s.tick({ jump: true }, hold);
  s.tick({}, 1);
  const before = { line: readFirst ? standing : String(s.status().divotLine), end: vec(String(s.status().divotLineEnd)), putts: Number(s.status().divotPutts) };
  expect(["rest", "cup0", "cup1", "cup2"]).toContain(before.line);
  s.tick({ jump: true }, 1);
  expect(Number(s.status().divotPutts)).toBe(before.putts + 1);
  expect(s.status().divotLine).toBe("");
  let rest = s.ball.position.clone();
  const up = new Vector3();
  const cups = s.status().divotCups;
  for (let k = 0; k < 60 * 14; k++) {
    if (s.status().divotCups !== cups) break;
    if (s.ball.sleeping) break;
    s.tick();
    rest = s.ball.position.clone();
  }
  s.world.gravityAt(rest, up).negate().normalize();
  return { ...before, rest: rest.addScaledVector(up, 0.04 - 0.22), cups: String(s.status().divotCups) };
}

function warm(s: S) {
  for (let k = 0, whole = 0; k < 60 * 120 && whole < GATE.period * 60; k++) {
    s.tick();
    whole = s.status().divotLine === "part" ? 0 : whole + 1;
  }
}

function twoIn(s: S) {
  aim(s, cupSpot(0).at);
  expect(putt(s).cups).toBe("100");
  s.runtime.land(standSpot());
  s.tick({}, 30);
  aim(s, cupSpot(1).at);
  aim(s, cupSpot(1).at);
  warm(s);
  expect(putt(s, () => s.status().divotLine === "cup1").cups).toBe("110");
}

const sideways = (s: S, a: number) => {
  const up = s.ball.position.clone().sub(DIVOT.center).normalize();
  const toCup = cupSpot(0).at.sub(s.ball.position).projectOnPlane(up).normalize();
  return s.ball.position.clone().add(rotateDir(toCup, up, a));
};

describe("Divot's putt line", () => {
  const wall = clock.now;
  beforeAll(() => {
    clock.now = () => 0;
  });
  afterAll(() => {
    clock.now = wall;
  });

  it("ends where a putt on open ground stops", () => {
    for (const a of [1.2, -1.6, 3.0]) {
      const s = setup();
      aim(s, sideways(s, a));
      expect(s.status().divotLine).toBe("rest");
      const r = putt(s);
      expect(r.line).toBe("rest");
      expect(r.cups).toBe("000");
      expect(r.rest.distanceTo(r.end), `aim ${a}`).toBeLessThan(0.05);
    }
  });

  it("turns gold into the first cup and the real putt drops in it", () => {
    const s = setup();
    aim(s, cupSpot(0).at);
    const r = putt(s);
    expect(r.line).toBe("cup0");
    expect(r.cups).toBe("100");
  });

  it("forgets the gold line into the first cup once it sinks, so the next putt from the tee shows the ball rolling past the filled cup", () => {
    const s = setup();
    aim(s, cupSpot(0).at);
    expect(putt(s).cups).toBe("100");
    s.tick({}, 60);
    s.runtime.land(standSpot());
    s.tick({}, 60);
    aim(s, cupSpot(0).at);
    expect(s.status().divotLine).toBe("rest");
    const r = putt(s);
    expect(r.line).toBe("rest");
    expect(r.cups).toBe("100");
    expect(r.rest.distanceTo(r.end)).toBeLessThan(0.05);
  });

  it("stops at the shut gate where the ball does, and runs into the cup while it is down", () => {
    const seen = new Set<string>();
    for (let phase = 0; phase < 1; phase += 0.1) {
      const s = setup();
      aim(s, cupSpot(1).at);
      warm(s);
      const r = putt(s, () => Math.abs((s.runtime.t % GATE.period) / GATE.period - phase) < 0.01);
      seen.add(r.line);
      if (r.line === "cup1") expect(r.cups, `phase ${phase.toFixed(1)}`).toBe("010");
      else if (r.cups === "000") expect(r.rest.distanceTo(r.end), `phase ${phase.toFixed(1)}`).toBeLessThan(0.05);
    }
    expect([...seen].sort()).toEqual(["cup1", "rest"]);
  });

  it("only shows gold at the gated cup when a putt struck any time in the next double jump still sinks", () => {
    const rows: string[] = [];
    let gold = 0;
    for (let phase = 0; phase < 1; phase += 0.05) {
      const s = setup();
      aim(s, cupSpot(1).at);
      warm(s);
      const r = putt(s, () => Math.abs((s.runtime.t % GATE.period) / GATE.period - phase) < 0.01, true);
      rows.push(`${phase.toFixed(2)} ${r.line} ${r.cups}`);
      if (r.line === "cup1") gold++;
      if (r.line === "cup1") expect(r.cups, rows.join(", ")).toBe("010");
    }
    expect(gold, rows.join(", ")).toBeGreaterThan(3);
  });

  it("is not gold just before the gate shuts, where round 14's putt stopped on the mat (B068)", () => {
    const s = setup();
    aim(s, cupSpot(1).at);
    warm(s);
    const r = putt(s, () => Math.abs((s.runtime.t % GATE.period) / GATE.period - B068_PHASE) < 0.005, true, 30);
    expect(r.line).toBe("rest");
    expect(r.cups).toBe("000");
    const mouth = r.rest.distanceTo(cupSpot(1).at);
    expect(mouth).toBeGreaterThan(1);
    expect(mouth).toBeLessThan(2);
  });

  it("never putts the ball teed on the disc from a double jump under it, however quick the second press (B067)", () => {
    const s = setup();
    aim(s, cupSpot(0).at);
    expect(putt(s).cups).toBe("100");
    s.tick({}, 60);
    s.runtime.land(standSpot());
    s.tick({}, 60);
    aim(s, cupSpot(1).at);
    warm(s);
    expect(putt(s, () => Math.abs((s.runtime.t % GATE.period) / GATE.period - 0.4) < 0.01).cups).toBe("110");
    s.tick({}, 120);
    const tee = discTee().at;
    expect(s.ball.position.distanceTo(tee)).toBeLessThan(0.05);
    for (const hold of [2, 4, 8, 14, 20, 30]) {
      s.runtime.land(underDisc());
      s.tick({}, 60);
      const putts = Number(s.status().divotPutts);
      s.tick({ jump: true }, hold);
      s.tick({}, 1);
      s.tick({ jump: true }, 2);
      for (let k = 0; k < 180 && !s.character.grounded; k++) s.tick();
      expect(Number(s.status().divotPutts), `second press ${hold} frames after the first`).toBe(putts);
      expect(s.ball.position.distanceTo(tee), `second press ${hold} frames after the first`).toBeLessThan(0.05);
    }
  });

  it("counts a double jump putt from the green beside the ball where round 14's aim play stood", () => {
    for (const [gnome, rest] of [["50.4 35.6 15.1", "49.49 36.02 16.12"], ["52.2 34.1 18.6", "50.94 35.18 18.52"]]) {
      const s = setup();
      const ball = vec(rest);
      s.ball.teleport(ball, s.ball.quaternion);
      s.tick({}, 60);
      const up = ball.clone().sub(DIVOT.center).normalize();
      const side = vec(gnome).sub(ball).projectOnPlane(up).normalize();
      const at = ball.clone().addScaledVector(side, 0.9).sub(DIVOT.center).setLength(DIVOT.radius).add(DIVOT.center);
      s.runtime.land({ at, up: at.clone().sub(DIVOT.center).normalize() });
      s.tick({}, 40);
      expect(s.status().divotLine).toBe("rest");
      const putts = Number(s.status().divotPutts);
      s.tick({ jump: true }, 13);
      s.tick({}, 3);
      s.tick({ jump: true }, 3);
      expect(Number(s.status().divotPutts), rest).toBe(putts + 1);
    }
  });

  it("counts a double jump whose first press lands on the very step the gnome touches down beside the ball", () => {
    const place = () => {
      const s = setup();
      const ball = vec("49.49 36.02 16.12");
      s.ball.teleport(ball, s.ball.quaternion);
      s.tick({}, 60);
      const up = ball.clone().sub(DIVOT.center).normalize();
      const side = vec("50.4 35.6 15.1").sub(ball).projectOnPlane(up).normalize();
      const at = ball.clone().addScaledVector(side, 0.9).sub(DIVOT.center).setLength(DIVOT.radius).add(DIVOT.center);
      const gnomeUp = at.clone().sub(DIVOT.center).normalize();
      s.runtime.land({ at, up: gnomeUp });
      s.tick({}, 40);
      s.character.teleport(at.clone().addScaledVector(gnomeUp, 1.5), gnomeUp);
      s.tick();
      return s;
    };
    const trial = place();
    let fall = 0;
    while (!trial.character.grounded && fall < 120) {
      trial.tick();
      fall++;
    }
    expect(fall).toBeGreaterThan(3);
    expect(fall).toBeLessThan(120);
    const s = place();
    s.tick({}, fall - 1);
    expect(s.character.grounded).toBe(false);
    const putts = Number(s.status().divotPutts);
    const jumps = s.character.jumps;
    s.tick({ jump: true }, 13);
    expect(s.character.jumps, "the press on the landing step jumped").toBe(jumps + 1);
    s.tick({}, 3);
    s.tick({ jump: true }, 3);
    expect(Number(s.status().divotPutts)).toBe(putts + 1);
  });

  it("rolls the ball off the gold boarding pad, so a double jump beside it putts instead of flying you to the disc", () => {
    const pad = boardPad();
    const out = pad.at.clone().sub(underDisc().at).projectOnPlane(pad.up).normalize();
    for (const offset of [0, 0.4, 0.8]) {
      const s = setup();
      const from = pad.at.clone().addScaledVector(rotateDir(out, pad.up, 1.1), offset).sub(DIVOT.center).setLength(DIVOT.radius + 0.25).add(DIVOT.center);
      s.ball.teleport(from, s.ball.quaternion);
      s.ball.wake();
      s.tick({}, 300);
      const ground = s.ball.position.clone().sub(DIVOT.center).setLength(DIVOT.radius).add(DIVOT.center);
      expect(ground.distanceTo(pad.at), `ball dropped ${offset} m from the pad`).toBeGreaterThan(ON_BLOOM + 0.2);
      const ball = s.ball.position.clone();
      const up = ball.clone().sub(DIVOT.center).normalize();
      const away = ball.clone().sub(pad.at).projectOnPlane(up).normalize();
      const at = ball.clone().addScaledVector(away, 0.9).sub(DIVOT.center).setLength(DIVOT.radius).add(DIVOT.center);
      s.runtime.land({ at, up: at.clone().sub(DIVOT.center).normalize() });
      s.tick({}, 90);
      const putts = Number(s.status().divotPutts);
      s.tick({ jump: true }, 13);
      s.tick({}, 3);
      s.tick({ jump: true }, 3);
      expect(s.runtime.flying, `ball dropped ${offset} m from the pad`).toBeNull();
      expect(Number(s.status().divotPutts), `ball dropped ${offset} m from the pad`).toBe(putts + 1);
    }
  });

  it("turns a face of the sign's picture toward you from either arrival, the moment you walk up and the line appears", () => {
    for (const from of ["pebbles", "wick"]) {
      const s = setup();
      s.runtime.land(s.runtime.spotOf(`divot:${from}`));
      s.tick({}, 20);
      expect(s.status().divotLine).toBe("");
      const c = s.character;
      for (let k = 0; k < 600 && s.status().divotLine === ""; k++) {
        const d = s.ball.position.clone().sub(c.feet).projectOnPlane(c.up).normalize();
        c.yaw = Math.atan2(c.forward.clone().cross(d).dot(c.up), c.forward.dot(d));
        s.tick({ z: 1 });
      }
      expect(s.status().divotLine, from).not.toBe("");
      const eye = c.feet.clone().addScaledVector(c.up, 1.5).addScaledVector(c.heading(new Vector3()), -2);
      const pictures: Object3D[] = [];
      s.scene.updateMatrixWorld(true);
      s.scene.traverse((o) => o.name === "divot-sign-picture" && pictures.push(o));
      const toward = pictures.filter((p) => new Vector3(0, 0, 1).applyQuaternion(p.getWorldQuaternion(new Quaternion())).dot(eye.clone().sub(p.getWorldPosition(new Vector3()))) > 0);
      expect(toward.length, from).toBe(1);
      expect(toward[0].children.length).toBe(pictures[0].children.length);
    }
  });

  it("bounces off the sign post where the ball does", () => {
    const s = setup();
    aim(s, signSpot().at);
    for (let k = 0; k < 120 && s.status().divotLine !== "rest"; k++) s.tick();
    const tee = s.ball.position.clone();
    const r = putt(s);
    expect(r.line).toBe("rest");
    expect(r.rest.distanceTo(r.end)).toBeLessThan(0.05);
    expect(r.rest.distanceTo(signSpot().at)).toBeGreaterThan(0.3);
    expect(r.rest.distanceTo(tee)).toBeLessThan(signSpot().at.distanceTo(tee));
  });

  it("never draws the line for an earlier heading, from the frame you turn", () => {
    const s = setup(2);
    const up = s.ball.position.clone().sub(DIVOT.center).normalize();
    for (const a of [0, Math.PI, 1.5, -2.2]) {
      const d = rotateDir(cupSpot(0).at.sub(s.ball.position).projectOnPlane(up).normalize(), up, a);
      const c = s.character;
      c.yaw = Math.atan2(c.forward.clone().cross(d).dot(c.up), c.forward.dot(d));
      for (let k = 0; k < 40; k++) {
        s.tick();
        const heading = c.heading(new Vector3()).projectOnPlane(up).normalize();
        const first = s.dots()[0];
        if (!first) continue;
        const off = first.clone().sub(s.ball.position).projectOnPlane(up).normalize().angleTo(heading);
        expect(off, `turned ${a.toFixed(1)} rad, frame ${k}`).toBeLessThan(0.15);
      }
    }
  });

  it("shows the line at every heading while you stand by the ball on the rim cup's mat", () => {
    const s = setup(2);
    aim(s, cupSpot(1).at);
    warm(s);
    const first = putt(s, () => (s.runtime.t % GATE.period) / GATE.period < 0.01);
    expect(first.cups).toBe("000");
    const ball = s.ball.position.clone();
    expect(ball.distanceTo(cupSpot(1).at)).toBeGreaterThan(1);
    expect(ball.distanceTo(cupSpot(1).at)).toBeLessThan(1.5);
    const up = ball.clone().sub(DIVOT.center).normalize();
    const toCup = cupSpot(1).at.sub(ball).projectOnPlane(up).normalize();
    const stand = ball.clone().addScaledVector(toCup, -0.7).sub(DIVOT.center).setLength(DIVOT.radius).add(DIVOT.center);
    s.runtime.land({ at: stand, up: stand.clone().sub(DIVOT.center).normalize() });
    s.tick({}, 30);
    const c = s.character;
    for (const deg of [0, 25, -25, 15, -15, 40, -40]) {
      const d = rotateDir(toCup, up, (deg * Math.PI) / 180);
      c.yaw = Math.atan2(c.forward.clone().cross(d).dot(c.up), c.forward.dot(d));
      let shown = 0;
      for (let k = 0; k < 240; k++) {
        s.tick();
        if (k >= 10 && s.shown()) shown++;
      }
      expect(shown, `${deg} deg`).toBeGreaterThan(225);
    }
  });

  it("draws the roll on the ground from the ball and stops it at the planet's horizon, so it never shows through the planet as an arc, from every side of the ball (B091)", () => {
    const C = DIVOT.center;
    const hiddenBy = (eye: Vector3, p: Vector3) => {
      const ray = p.clone().sub(eye);
      const k = C.clone().sub(eye).dot(ray) / ray.lengthSq();
      return k > 0 && k < 1 && eye.clone().addScaledVector(ray, k).distanceTo(C) < DIVOT.radius - 0.1;
    };
    let cut = 0;
    for (const side of [0, 90, 180, -90])
      for (const turn of [0, 90, 180, -90]) {
        const s = setup();
        const ball = s.ball.position.clone();
        const up = ball.clone().sub(C).normalize();
        const toCup = cupSpot(0).at.sub(ball).projectOnPlane(up).normalize();
        const at = ball.clone().addScaledVector(rotateDir(toCup, up, (side * Math.PI) / 180), 0.8).sub(C).setLength(DIVOT.radius).add(C);
        s.runtime.land({ at, up: at.clone().sub(C).normalize() });
        s.tick({}, 30);
        const c = s.character;
        const d = rotateDir(toCup, up, (turn * Math.PI) / 180);
        c.yaw = Math.atan2(c.forward.clone().cross(d).dot(c.up), c.forward.dot(d));
        s.tick({}, 30);
        const heading = c.heading(new Vector3());
        const across = heading.clone().cross(c.up);
        const high = c.feet.clone().addScaledVector(up, 40);
        s.view.from = (e) => e.copy(high);
        s.tick({}, 2);
        const whole = s.dots().length;
        s.view.from = null;
        s.tick({}, 2);
        const views: [string, (eye: Vector3) => Vector3][] = [
          ["watching the ball", (e) => e.copy(s.eye)],
          ["beside the line", (e) => e.copy(c.feet).addScaledVector(c.up, 2).addScaledVector(across, 5)],
          ["beside the other side", (e) => e.copy(c.feet).addScaledVector(c.up, 2).addScaledVector(across, -5)],
          ["behind the gnome", (e) => e.copy(c.feet).addScaledVector(c.up, 1.3).addScaledVector(heading, -RIG.distance)],
        ];
        for (const [name, from] of views) {
          const eye = from(new Vector3());
          s.view.from = (e) => e.copy(eye);
          s.tick({}, 2);
          const pose = `stood at ${side} deg, facing ${turn} deg, seen ${name}`;
          const dots = s.dots();
          if (name === "watching the ball") expect(dots.length, pose).toBeGreaterThan(3);
          if (dots.length) expect(dots[0].distanceTo(ball), pose).toBeLessThan(0.6);
          for (const p of dots) {
            expect(p.distanceTo(C) - DIVOT.radius, pose).toBeLessThan(0.1);
            expect(hiddenBy(eye, p), pose).toBe(false);
          }
          if (s.ring().visible) expect(hiddenBy(eye, s.ring().position), pose).toBe(false);
          if (dots.length < whole) cut++;
        }
      }
    expect(cut, "some beside-ball views see the roll run over the horizon").toBeGreaterThan(0);
  });

  it("stands a pin flag on Divot tall enough to reach well past its outline from the Pebbles arrival and the pad that flies there, and clear of every cup, tee, pad and the sign", () => {
    const s = setup();
    const landmark = s.scene.getObjectByName("divot-landmark")!;
    s.scene.updateMatrixWorld(true);
    const box = new Box3().setFromObject(landmark);
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => new Vector3(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z));
    const tip = corners.reduce((a, b) => (b.distanceTo(DIVOT.center) > a.distanceTo(DIVOT.center) ? b : a));
    expect(tip.distanceTo(DIVOT.center) - DIVOT.radius).toBeGreaterThan(3.5);
    const tc = pebbleCenters()[2];
    const pad = beside(tc, RADII[2], facing(tc, DIVOT.center, 0.6), 1.2);
    const eye = pad.at.clone().addScaledVector(pad.up, 1.5);
    const outline = Math.asin(DIVOT.radius / eye.distanceTo(DIVOT.center));
    const off = tip.clone().sub(eye).angleTo(DIVOT.center.clone().sub(eye));
    expect(off / outline).toBeGreaterThan(1.4);
    const home = pebbleCenters()[0];
    const arrive = beside(home, RADII[0], facing(home, SPRIG.center, 0.5), 1.6);
    const seen = arrive.at.clone().addScaledVector(arrive.up, 1.5);
    const reach = tip.clone().sub(seen).angleTo(DIVOT.center.clone().sub(seen)) / Math.asin(DIVOT.radius / seen.distanceTo(DIVOT.center));
    expect(reach, "the pin reaches nearly three of Divot's radii past its outline seen from the Pebbles arrival").toBeGreaterThan(2.8);
    const foot = landmark.getWorldPosition(new Vector3());
    for (const [name, at] of [["tee", standSpot().at], ["cup 1", cupSpot(0).at], ["cup 2", cupSpot(1).at], ["sign", signSpot().at], ["disc pad", boardPad().at], ["under the disc", underDisc().at], ["Pebbles arrival", s.runtime.spotOf("divot:pebbles").at], ["Wick arrival", s.runtime.spotOf("divot:wick").at]] as const) expect(foot.distanceTo(at), name).toBeGreaterThan(4);
  });

  it("fades the gnome while the line is up and lets go when you walk away", () => {
    const s = setup();
    s.tick({}, 30);
    expect(s.shown()).toBe(true);
    expect(s.runtime.ghost).toBe(true);
    s.runtime.land(cupSpot(0));
    s.tick({}, 30);
    expect(s.shown()).toBe(false);
    expect(s.runtime.ghost).toBe(false);
  });

  it("draws a dashed ground strip in its own colour, not the throw aim's cream diamond dots, and golds it only for a sinking putt", () => {
    const marks = (g: Group) => g.children.filter((o): o is Mesh => o instanceof Mesh && !(o.geometry.type === "TorusGeometry"));
    const putt = createPuttView();
    const arc = createArcView();
    const [strip] = marks(putt.group);
    const [dots] = marks(arc.group);
    expect(strip).toBeInstanceOf(Mesh);
    expect(strip).not.toBeInstanceOf(InstancedMesh);
    expect(dots).toBeInstanceOf(InstancedMesh);
    expect(strip.geometry.type).not.toBe(dots.geometry.type);
    const tint = (m: Mesh) => (m.material as MeshBasicMaterial).color.getHexString();
    expect(tint(strip)).not.toBe(tint(dots));
    const s = setup();
    s.tick({}, 30);
    expect(s.shown()).toBe(true);
    expect(tint(s.strip())).toBe(String(s.status().divotLine).startsWith("cup") ? new Color(palette.gold).getHexString() : tint(strip));
    expect(s.dots().length).toBeGreaterThan(2);
  });

  it("casts no rays from the ball while you are away from it, since every planet's step runs wherever you are", () => {
    const s = setup();
    const ray = s.world.raycast.bind(s.world);
    let fromBall = 0;
    s.world.raycast = (origin, ...rest) => {
      if (origin.distanceTo(s.ball.position) < 1e-6) fromBall++;
      return ray(origin, ...rest);
    };
    s.tick({}, 30);
    expect(fromBall).toBeGreaterThan(0);
    const far = DIVOT.center.clone().multiplyScalar(2).sub(standSpot().at);
    s.runtime.land({ at: far, up: far.clone().sub(DIVOT.center).normalize() });
    s.tick({}, 10);
    fromBall = 0;
    s.tick({}, 60);
    s.tick({ jump: true }, 20);
    s.tick({}, 60);
    expect(fromBall).toBe(0);
  });

  it("starts a replay with every flag unsunk and golds a flag only for a cup sunk this round", () => {
    const s = setup(1, ["divot"]);
    expect(s.status().divotCups).toBe("000");
    expect(s.status().divotGold).toBe(0);
    aim(s, cupSpot(0).at);
    expect(putt(s).cups).toBe("100");
    s.tick({}, 2);
    expect(s.status().divotGold).toBe(1);
  });

  it("once cups 1 and 2 are in, streams gold motes up from the boarding pad, clear of the disc, to above its top, until you stand on it", () => {
    const s = setup();
    const lift = s.scene.getObjectByName("divot-lift")!;
    expect(lift.visible).toBe(false);
    twoIn(s);
    s.tick({}, 30);
    expect(lift.visible).toBe(true);
    const axis = DISC_MID.clone();
    const motes = lift.children.map((m) => m.getWorldPosition(new Vector3()));
    const top = DIVOT.radius + DISC.under + 2 * DISC.edge;
    expect(Math.max(...motes.map((p) => p.clone().sub(DIVOT.center).dot(DISC.up)))).toBeGreaterThan(top);
    const level = (p: Vector3) => p.clone().sub(DIVOT.center).dot(DISC.up);
    for (const p of motes.filter((p) => level(p) > top - 2 * DISC.edge - 0.3 && level(p) < top + 0.3)) expect(p.clone().sub(axis).projectOnPlane(DISC.up).length(), "motes beside the disc pass clear of its rim").toBeGreaterThan(DISC.half + 0.3);
    s.runtime.land(boardPad());
    s.tick({}, 90);
    s.tick({ jump: true }, 3);
    for (let k = 0; k < 600 && !(k > 30 && s.character.grounded && !s.runtime.flying); k++) s.tick();
    expect(s.character.up.dot(DISC.up)).toBeGreaterThan(0.99);
    expect(s.character.feet.distanceTo(s.ball.position)).toBeLessThan(1.6);
    expect(lift.visible).toBe(false);
  });

  it("keeps the gold pad beside the disc shut until cups 1 and 2 are in, so you never reach the disc while the ball waits on the green", () => {
    const s = setup();
    const pad = s.runtime.blooms.find((b) => b.id === "divot-disc")!;
    s.runtime.land(boardPad());
    s.tick({}, 90);
    expect(pad.view.group.visible).toBe(false);
    expect(s.runtime.cue).toBe(null);
    s.tick({ jump: true }, 3);
    s.tick({}, 60);
    expect(s.runtime.flying).toBeFalsy();
    expect(s.character.up.dot(DISC.up)).toBeLessThan(0.99);
  });

  it("flies you from the gold pad beside the disc onto its top by the tee, and a double jump there keeps you on top", () => {
    const s = setup();
    const c = s.character;
    twoIn(s);
    s.runtime.land(boardPad());
    s.tick({}, 90);
    expect(s.runtime.cue).toBe("divot-disc");
    s.tick({ jump: true }, 3);
    for (let k = 0; k < 600 && !(k > 30 && c.grounded && !s.runtime.flying); k++) s.tick();
    expect(c.up.dot(DISC.up)).toBeGreaterThan(0.99);
    expect(c.feet.distanceTo(discLanding().at)).toBeLessThan(0.6);
    expect(c.feet.distanceTo(discTee().at)).toBeLessThan(1.5);
    s.tick({ jump: true }, 12);
    s.tick({}, 2);
    s.tick({ jump: true }, 3);
    for (let k = 0; k < 300 && !(k > 30 && c.grounded); k++) s.tick();
    expect(c.up.dot(DISC.up)).toBeGreaterThan(0.99);
    expect(c.feet.distanceTo(discLanding().at)).toBeLessThan(0.6);
  });

  it("keeps the gated cup's gold at a held aim from the tee on a device that takes 0.08 ms a solver step", () => {
    const step = World.prototype.fixedStep;
    let now = 0;
    clock.now = () => now;
    World.prototype.fixedStep = function (this: World) {
      now += 0.08;
      return step.call(this);
    };
    try {
      for (const a of [-6, -3, 0, 3]) {
        const s = setup();
        const up = s.ball.position.clone().sub(DIVOT.center).normalize();
        const toCup = cupSpot(1).at.sub(s.ball.position).projectOnPlane(up).normalize();
        aim(s, s.ball.position.clone().add(rotateDir(toCup, up, (a * Math.PI) / 180)));
        const cycle = Math.round(GATE.period * 60);
        s.tick({}, cycle + 22);
        let gold = 0;
        for (let k = 0; k < 2 * cycle; k++) {
          s.tick();
          if (s.status().divotLine === "cup1") gold++;
        }
        expect(gold / (2 * cycle), `aim ${a} deg`).toBeGreaterThan(0.28);
      }
    } finally {
      World.prototype.fixedStep = step;
      clock.now = () => 0;
    }
  });

  it("keeps each frame's line solve inside its step budget and averages a small share of it while you sweep the aim or hold it on the gated cup", () => {
    const sweep = setup();
    const start = sweep.character.yaw;
    for (let k = 0; k < 600; k++) {
      sweep.character.yaw = start + Math.sin(k / 40) * 2.5;
      sweep.tick();
    }
    const hold = setup();
    aim(hold, cupSpot(1).at);
    hold.tick({}, 600);
    for (const [name, s] of [["sweep", sweep], ["hold on the gate", hold]] as const) {
      const st = s.status();
      console.log(`putt line, ${name}: ${st.divotLineSteps} steps/frame over ${st.divotLineFrames} frames, peak ${st.divotLineStepPeak}; ${st.divotLineMs} ms/frame, peak ${st.divotLinePeak} ms`);
      expect(Number(st.divotLineFrames)).toBeGreaterThan(500);
      expect(Number(st.divotLineStepPeak)).toBeLessThanOrEqual(PUTT.steps.solve);
      expect(Number(st.divotLineSteps)).toBeLessThan(PUTT.steps.solve / 2);
    }
  });

});
