// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { World, zone } from "../../src/engine/physics3d";
import { DECK, FLOOR, buildAsteroid, buildStations, buildTrack, dirAt } from "../../src/worlds/ringline/rock";
import { buildTrain } from "../../src/worlds/ringline/train";
import { DRUM, STAGE, drumFrame, mountHidden, stageSegments, trackFrame } from "../../src/worlds/ringline/hidden";
import { sim } from "./hidden-harness";

const START = 2.65 / FLOOR;
const LAT = (10 * Math.PI) / 180;

const ring = (feet: Vector3, up: Vector3, speed: { v: number } = { v: 0 }) => {
  const world = new World({ gravity: [zone.sphere(new Vector3(), FLOOR, { g: 8, range: 59 })] });
  buildAsteroid(world);
  const track = buildTrack(world);
  buildStations(world, track);
  const train = buildTrain(world, new Group(), START);
  let theta = START;
  train.drive(theta, 0, world.fixed);
  const s = sim({
    world,
    gravity: [],
    feet,
    up,
    mount: mountHidden,
    before: (_w, h) => {
      theta += (speed.v * h) / FLOOR;
      train.drive(theta, 0, h);
    },
  });
  s.run(1);
  return { s, train, theta: () => theta };
};

beforeEach(() => localStorage.clear());

const lonOf = (p: Vector3) => Math.atan2(p.z, p.x);

describe("the coal stage", () => {
  const segs = stageSegments();

  it("is a step off the coach roof as the train runs past it", () => {
    const speed = { v: 0 };
    const coachLon = START - 5.2 / FLOOR;
    const up = dirAt(coachLon, LAT);
    const { s, train } = ring(up.clone().multiplyScalar(11.07), up, speed);
    const roof = () => train.coach.position.clone().add(dirAt(lonOf(train.coach.position), 0).multiplyScalar(2.1));
    s.walkTo(roof(), { seconds: 2, within: 1.2 });
    s.hop(roof(), { seconds: 3 });
    expect(s.feet().length()).toBeGreaterThan(FLOOR + 1.9);
    s.walkTo(roof(), { seconds: 2, within: 0.2 });
    speed.v = 3.5;
    expect(s.until(20, () => lonOf(s.feet()) > STAGE.lon - 0.32 && lonOf(s.feet()) < STAGE.lon)).toBe(true);
    expect(s.feet().length()).toBeGreaterThan(FLOOR + 1.9);
    s.hop(segs[1].f.at(0, 0, 0), { seconds: 3 });
    s.run(1);
    expect(s.reached("ringline-stage")).toBe(true);
  });

  it("is out of reach from the track bed and the rock below", () => {
    for (const [x, y] of [
      [0.4, -0.35],
      [STAGE.x0 + 0.6, -3],
    ]) {
      const t = trackFrame(STAGE.lon);
      const feet = t.at(x, y, 0);
      const { s } = ring(feet.clone().setLength(feet.length() + 0.2), feet.clone().normalize());
      for (let i = 0; i < 3; i++) s.hop(segs[1].f.at(0, 0, 0), { seconds: 3, run: true });
      expect(s.reached("ringline-stage")).toBe(false);
      expect(s.feet().length()).toBeLessThan(FLOOR + STAGE.height - 0.5);
    }
  });
});

describe("the glass drum", () => {
  const { drum } = drumFrame();
  const outside = (azimuth: number) => drum.at(3 * Math.cos(azimuth), 0.05, 3 * Math.sin(azimuth));
  const inside = (azimuth: number) => drum.at(0.9 * Math.cos(azimuth), 0, 0.9 * Math.sin(azimuth));
  const period = (2 * Math.PI) / DRUM.omega;

  it("is a short walk from the first platform to its rim", () => {
    const up = dirAt(DRUM.lon, LAT);
    const { s } = ring(up.clone().multiplyScalar(DECK + 0.02), up);
    expect(s.walkTo(outside(0), { seconds: 8, within: 0.3 })).toBe(true);
    s.run(0.5);
    expect(s.character.grounded).toBe(true);
    expect(s.reached("ringline-drum")).toBe(false);
  });

  it("lets you in when both doors line up", () => {
    const { s } = ring(outside(0), drum.up);
    expect(s.character.grounded).toBe(true);
    s.until(period, () => s.time >= period - 0.4);
    s.walkTo(inside(0), { seconds: 2, within: 0.2 });
    s.run(0.5);
    expect(s.reached("ringline-drum")).toBe(true);
  });

  it("lets you in on the far side half a lap later", () => {
    const { s } = ring(outside(Math.PI), drum.up);
    s.until(period, () => s.time >= period / 2 - 0.4);
    s.walkTo(inside(Math.PI), { seconds: 2, within: 0.2 });
    s.run(0.5);
    expect(s.reached("ringline-drum")).toBe(true);
  });

  it("shuts you out at any other moment", () => {
    for (const [azimuth, at] of [
      [0, period / 4],
      [Math.PI / 2, period / 4 - 0.3],
      [Math.PI, period * 0.8],
    ]) {
      const { s } = ring(outside(azimuth), drum.up);
      s.until(period, () => s.time >= at);
      s.walkTo(inside(azimuth), { seconds: 1.5, within: 0.2, run: true });
      s.hop(inside(azimuth), { seconds: 2, run: true });
      expect(s.reached("ringline-drum")).toBe(false);
    }
  });
});
