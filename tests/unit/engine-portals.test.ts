// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { EDGES, absolute, across, basis, frameOf, isFrame, placeOn, relative, type EdgeId, type Frame, type Pose, type V3 } from "../../src/engine/portals";
import { CARD_DIR, CARD_DISTANCE, HATCH, HENGE, PAD, POD_SITE, RADIUS, SPAWN, surfaceRadius } from "../../src/worlds/moon/terrain";
import { addScaled, cross, headingTowards, normalize, scale, tangent } from "../../src/worlds/moon/vec";
import { ARCADE_ANGLE, ARCHIVE, CABINET, SHAFT, aroundArchive } from "../../src/worlds/vault/layout";
import { ROOMS, SPAWN as STATION_SPAWN } from "../../src/worlds/station/layout";
import { ROOM } from "../../src/worlds/lab/room";
import { BERRY, MOON, RING, WICK } from "../../src/worlds/galaxy/layout";
import { CARD, GALAXY_FRAMES, PERIGEE, fromMoon, fromStation, turnMoon } from "../../src/worlds/galaxy/sky";
import { MOON_SCALE, POD_ALT, POD_DIR, POD_MOON_FRAME } from "../../src/worlds/station/moonBelow";
import { buildExterior } from "../../src/worlds/station/exterior";
import { EXITS, arrivalLegs, hops } from "../../src/worlds/galaxy/exits";
import type { Leg } from "../../src/worlds/galaxy/ride";
import { UNDOCK_AT } from "../../src/worlds/station/collar";
import { frameQuaternion } from "../../src/engine/physics3d";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { along } from "../../src/worlds/galaxy/ride";
import { beside, on as onSphere } from "../../src/worlds/galaxy/kit/place";
import { buildShoal } from "../../src/worlds/moon/scene/shoal";
import { DOCK, LANDING, around, inward, planetCenter } from "../../src/worlds/arcade/room/site";
import { RADIUS as ARCADE_RADIUS, stationAngle } from "../../src/worlds/arcade/room/stations";
import { CHARACTER } from "../../src/engine/physics3d/controller";
import { BEACON, COMET, LENS, RAILS, RIDE_UP, WELL, cometDir } from "../../src/worlds/lighthouse/routes";
import { FLOOR } from "../../src/worlds/ringline/rock";
import { HEADLAMP, JUNCTION, LAMP_AT, SIGHT, SPUR } from "../../src/worlds/ringline/routes";
import { LIGHT, lightDir, toLighthouse } from "../../src/worlds/drive-in/routes";

const close = (a: V3, b: V3, eps = 1e-6) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], -Math.log10(eps)));
const unit = (v: V3): V3 => normalize(v);

function random(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
}

function randomFrame(r: () => number): Frame {
  const up = unit([r(), r(), r()]);
  return { origin: [r() * 40, r() * 40, r() * 40], up, forward: unit(tangent([r(), r(), r()], up)) };
}

function randomPose(r: () => number): Pose {
  return { position: [r() * 30, r() * 30, r() * 30], look: unit([r(), r(), r()]), velocity: [r() * 9, r() * 9, r() * 9] };
}

const samePose = (a: Pose, b: Pose) => {
  close(a.position, b.position);
  close(a.look, b.look);
  close(a.velocity, b.velocity);
};

describe("frame conversion", () => {
  it("relative then absolute returns the same pose", () => {
    const r = random(7);
    for (let i = 0; i < 200; i++) {
      const f = randomFrame(r);
      const p = randomPose(r);
      samePose(absolute(f, relative(f, p)), p);
    }
  });

  it("crossing an edge and back returns the same pose", () => {
    const p: Pose = { position: [18.4, 12.9, -21.6], look: unit([0.2, -0.9, 0.1]), velocity: [0.3, -4, 0.5] };
    samePose(across("shaft", "vault", across("shaft", "moon", p)), p);
  });

  it("keeps the pose relative to the portal on both sides of the shaft", () => {
    const moon = frameOf("shaft", "moon");
    const down = scale(moon.up, -1);
    const p: Pose = { position: [moon.origin[0] + down[0] * 3, moon.origin[1] + down[1] * 3, moon.origin[2] + down[2] * 3], look: moon.forward, velocity: scale(down, 5) };
    const v = across("shaft", "moon", p);
    close(v.position, [0, SHAFT.hatch - 3, 0]);
    close(v.look, frameOf("shaft", "vault").forward);
    close(v.velocity, [0, -5, 0]);
    const rel = relative(moon, p);
    close(rel.offset, [0, -3, 0]);
    expect(rel.yaw).toBeCloseTo(0);
    expect(rel.pitch).toBeCloseTo(0);
  });

  it("measures yaw counterclockwise about up and pitch above the horizon", () => {
    const f: Frame = { origin: [0, 0, 0], up: [0, 1, 0], forward: [0, 0, -1] };
    expect(relative(f, { position: [0, 0, 0], look: [-1, 0, 0], velocity: [0, 0, 0] }).yaw).toBeCloseTo(Math.PI / 2);
    expect(relative(f, { position: [0, 0, 0], look: unit([0, 1, -1]), velocity: [0, 0, 0] }).pitch).toBeCloseTo(Math.PI / 4);
    close(relative(f, { position: [1, 2, 3], look: [0, 0, -1], velocity: [0, 0, 0] }).offset, [1, 2, 3]);
  });

  it("places an object so its local axes are the frame's right, up and back", () => {
    const f = frameOf("shaft", "moon");
    const o = placeOn(new THREE.Object3D(), f);
    o.updateMatrixWorld();
    const { right, up, forward } = basis(f);
    const p = new THREE.Vector3(1, 2, -3).applyMatrix4(o.matrixWorld);
    close([p.x, p.y, p.z], [0, 1, 2].map((i) => f.origin[i] + right[i] + 2 * up[i] + 3 * forward[i]) as V3, 1e-5);
  });
});

describe("edge table", () => {
  it("names every edge in the target map with a slot on both sides", () => {
    const ids: EdgeId[] = ["stage-door", "pod", "moon-pad", "station-dock", "station-undock", "lab", "freight", "berry-launch", "berry-land", "ring", "card", "home-moon", "home-ring", "home-hall", "home-berry", "shaft", "jug", "mouse-hole", "claim-tag", "beacon", "headlamp", "last-stop", "comet", "hall", "hall-door", "hall-well", "neighbor-door", "neighbor-move"];
    expect(Object.keys(EDGES).sort()).toEqual([...ids].sort());
    for (const id of ids) {
      const e = EDGES[id];
      expect(Object.keys(e.frames).sort()).toEqual([e.from, e.to].sort());
    }
  });

  it("refuses to convert through a side that has no frame", () => {
    expect(() => frameOf("home-moon", "home")).toThrow(/home-moon.*home/);
  });

  it("gives every filled frame a unit up and a forward across it", () => {
    for (const e of Object.values(EDGES))
      for (const s of Object.values(e.frames)) {
        if (!isFrame(s)) continue;
        expect(Math.hypot(...s.up)).toBeCloseTo(1, 5);
        expect(Math.hypot(...s.forward)).toBeCloseTo(1, 5);
        expect(s.up.reduce((sum, x, i) => sum + x * s.forward[i], 0)).toBeCloseTo(0, 5);
      }
  });
});

describe("frames match the world code", () => {
  it("moon hatch is the hatch group the moon builds, turned so its rungs face away from the hinge", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(new Proxy({}, { get: () => () => ({ addColorStop() {} }) }) as unknown as RenderingContext);
    const { buildHatch } = await import("../../src/worlds/moon/scene/props");
    const { group, hingeDir } = buildHatch();
    vi.restoreAllMocks();
    const f = frameOf("shaft", "moon");
    close(f.origin, group.position.toArray() as V3, 1e-5);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(group.quaternion);
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(group.quaternion);
    close(f.up, up.toArray() as V3, 1e-5);
    close(f.forward, forward.toArray() as V3, 1e-5);
    close(basis(f).right, scale(normalize(hingeDir), -1), 1e-5);
  });

  it("moon pod frame hangs 150 m over POD_SITE with the landing spot on its left", () => {
    const up = normalize(POD_SITE);
    const f = frameOf("pod", "moon");
    close(POD_SITE, [0.239712769, 0.877582562, 0.415194696], 1e-8);
    close(f.origin, scale(up, surfaceRadius(up) + 150), 1e-5);
    close(f.up, up, 1e-5);
    close(f.forward, cross(normalize(tangent(headingTowards(POD_SITE, SPAWN), up)), up), 1e-5);
  });

  it("moon pad is the planted pad", () => {
    const up = normalize(PAD);
    const f = frameOf("moon-pad", "moon");
    close(f.origin, scale(up, surfaceRadius(up)), 1e-5);
    close(f.up, up, 1e-5);
    close(f.forward, normalize(tangent(headingTowards(PAD, SPAWN), up)), 1e-5);
    close(frameOf("shaft", "moon").up, normalize(HATCH), 1e-5);
  });

  it("vault shaft sits at the hatch and the freight frame at the cabinet face", () => {
    close(frameOf("shaft", "vault").origin, [0, SHAFT.hatch, 0]);
    const cab = aroundArchive(ARCADE_ANGLE, ARCHIVE.r);
    const inward: V3 = [Math.sin(cab.facing), 0, Math.cos(cab.facing)];
    const f = frameOf("freight", "vault");
    close(f.origin, [cab.x + inward[0] * CABINET.front, 0, cab.z + inward[2] * CABINET.front], 1e-5);
    close(f.forward, scale(inward, -1), 1e-5);
  });

  it("station frames sit at the airlock's outer wall and in the pod alcove", () => {
    const [airlock] = ROOMS.airlock;
    close(frameOf("station-dock", "station").origin, [0, 0, airlock.max[2]]);
    expect(STATION_SPAWN.pos[2]).toBeLessThan(airlock.max[2]);
    const alcove = ROOMS.deck[2];
    close(frameOf("pod", "station").origin, [(alcove.min[0] + alcove.max[0]) / 2, 0, (alcove.min[2] + alcove.max[2]) / 2]);
  });

  it("lab frame sits in the back wall", () => {
    expect(frameOf("lab", "lab").origin[2]).toBe(ROOM.halfZ);
  });

  it("arcade frames sit at the LAUNCH door, the FREIGHT cabinet face and the foot of the stairs", () => {
    const door = stationAngle(0, 5);
    close(frameOf("berry-launch", "arcade").origin, around(door, ARCADE_RADIUS));
    close(frameOf("berry-launch", "arcade").forward, scale(inward(door), -1));
    close(frameOf("freight", "arcade").origin, around(DOCK.angle, DOCK.face));
    close(frameOf("freight", "arcade").forward, inward(DOCK.angle));
    const land = frameOf("berry-land", "arcade");
    close(land.origin, LANDING.origin);
    const c = planetCenter();
    close(land.up, unit([land.origin[0] - c[0], land.origin[1] - c[1], land.origin[2] - c[2]]));
    });

  it("galaxy frames are the galaxy code's moon pad, Perigee airlock, berry and ring faces and card", () => {
    for (const [edge, f] of Object.entries(GALAXY_FRAMES)) {
      const g = frameOf(edge as EdgeId, "galaxy");
      close(g.origin, f.origin, 1e-6);
      close(g.up, f.up, 1e-6);
      close(g.forward, f.forward, 1e-6);
      expect(g.scale ?? 1).toBeCloseTo((f as { scale?: number }).scale ?? 1, 9);
    }
  });
});

describe("the moon in the galaxy", () => {
  const vec = (p: THREE.Vector3): V3 => [p.x, p.y, p.z];
  const toWick = normalize([WICK.center.x - MOON.center.x, WICK.center.y - MOON.center.y, WICK.center.z - MOON.center.z]);

  it("is the moon world at its own radius, turned so the launch pad faces Wick", () => {
    expect(MOON.radius).toBe(RADIUS);
    close(vec(turnMoon(normalize(PAD))), toWick, 1e-9);
    const moon = frameOf("moon-pad", "moon");
    const galaxy = frameOf("moon-pad", "galaxy");
    close(vec(fromMoon(moon.origin)), galaxy.origin, 1e-6);
    close(vec(turnMoon(moon.up)), galaxy.up, 1e-6);
    close(vec(turnMoon(moon.forward)), galaxy.forward, 1e-6);
  });

  it("carries a pose across the pad by the same turn, both ways", () => {
    const r = random(11);
    for (let i = 0; i < 50; i++) {
      const p = randomPose(r);
      const g = across("moon-pad", "moon", p);
      close(g.position, vec(fromMoon(p.position)), 1e-5);
      close(g.look, vec(turnMoon(p.look)), 1e-6);
      close(g.velocity, vec(turnMoon(p.velocity)), 1e-6);
      samePose(across("moon-pad", "galaxy", g), p);
    }
  });

  it("agrees with the station's pod frame and the moon's backdrop on where Perigee hangs and how big it is", () => {
    const pod = frameOf("pod", "station");
    const n = normalize(POD_DIR);
    expect(Math.hypot(...POD_MOON_FRAME.origin)).toBeCloseTo(surfaceRadius(n) + POD_ALT, 6);
    expect(fromStation(pod.origin).distanceTo(fromMoon(POD_MOON_FRAME.origin))).toBeLessThan(0.01);
    expect(PERIGEE.scale).toBe(1 / MOON_SCALE);
    const metre = fromStation(pod.origin).distanceTo(fromStation(pod.origin.map((x, i) => x + pod.up[i] * MOON_SCALE) as V3));
    expect(metre).toBeCloseTo(1, 6);
    expect(fromStation(pod.origin.map((x, i) => x + pod.up[i]) as V3).sub(fromStation(pod.origin)).normalize().distanceTo(turnMoon(POD_MOON_FRAME.up))).toBeLessThan(1e-6);
    const moonSide = buildShoal().perigee;
    expect(fromMoon(moonSide.position.toArray() as V3).distanceTo(PERIGEE.position)).toBeLessThan(0.01);
    expect(moonSide.scale.x).toBeCloseTo(PERIGEE.scale);
    const r = random(5);
    for (const edge of ["station-dock", "station-undock"] as const)
      for (let i = 0; i < 20; i++) {
        const rel = relative(frameOf(edge, "station"), randomPose(r));
        const station = absolute(frameOf(edge, "station"), rel);
        const galaxy = absolute(frameOf(edge, "galaxy"), rel);
        expect(new THREE.Vector3(...galaxy.position).distanceTo(fromStation(station.position))).toBeLessThan(1e-5);
        close(relative(frameOf(edge, "galaxy"), galaxy).offset, rel.offset, 1e-9);
        close(galaxy.velocity, fromStation(station.velocity).sub(fromStation([0, 0, 0])).toArray() as V3, 1e-6);
      }
  });

  it("puts the pod's moon side where the galaxy chain puts it, a tenth scale", () => {
    const r = random(9);
    for (let i = 0; i < 50; i++) {
      const p = randomPose(r);
      const chained = across("moon-pad", "galaxy", across("station-undock", "station", p));
      const direct = across("pod", "station", p);
      expect(new THREE.Vector3(...direct.position).distanceTo(new THREE.Vector3(...chained.position))).toBeLessThan(1e-4);
      close(direct.look, chained.look, 1e-6);
      close(direct.velocity, chained.velocity, 1e-5);
    }
  });

  it("puts the bio card at the moon's CARD_DIR and the berry and ring frames on the faces looking at Wick", () => {
    close(vec(CARD.position), vec(fromMoon(scale(CARD_DIR, CARD_DISTANCE))), 1e-6);
    const card = frameOf("card", "galaxy");
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(CARD.quaternion);
    close(vec(back), normalize(vec(MOON.center.clone().sub(CARD.position))), 1e-6);
    close(card.forward, vec(back.negate()), 1e-6);
    for (const [edge, body] of [["berry-land", BERRY], ["berry-launch", BERRY], ["ring", RING]] as const) {
      const f = frameOf(edge, "galaxy");
      const up = normalize(vec(WICK.center.clone().sub(body.center)));
      close(f.up, up, 1e-6);
      close(f.origin, vec(body.center.clone().addScaledVector(new THREE.Vector3(...up), body.radius)), 1e-6);
    }
  });
});

describe("places B light rides", () => {
  it("light rides put the body on the beam axis at the default character height", () => {
    expect(RIDE_UP).toBeCloseTo(CHARACTER.step + (CHARACTER.height - CHARACTER.step) / 2, 6);
  });

  it("beacon leaves the moon at the cut above the henge sign and the lighthouse well below the jetty", () => {
    const up = normalize(HENGE);
    const moon = frameOf("beacon", "moon");
    close(moon.up, up, 1e-6);
    const base = scale(up, surfaceRadius(up));
    const offset = addScaled(base, up, BEACON.cut - RIDE_UP).map((x, i) => moon.origin[i] - x) as V3;
    expect(Math.hypot(...offset)).toBeCloseTo(BEACON.side, 6);
    expect(BEACON.side).toBeLessThan(BEACON.radius);
    close(frameOf("beacon", "lighthouse").origin, [WELL.x, -WELL.cut - RIDE_UP, WELL.z]);
  });

  it("headlamp frames sit on the parked lamp beam and behind the station eyepiece", () => {
    const start = 2.65 / FLOOR;
    const up: V3 = [Math.cos(start), 0, Math.sin(start)];
    const fwd: V3 = [-Math.sin(start), 0, Math.cos(start)];
    const ring = frameOf("headlamp", "ringline");
    close(ring.origin, [0, 1, 2].map((i) => up[i] * (FLOOR + LAMP_AT.y - RIDE_UP) + fwd[i] * (LAMP_AT.z + HEADLAMP.cut)) as V3, 1e-6);
    close(ring.up, up, 1e-6);
    close(ring.forward, scale(fwd, -1), 1e-6);
    const station = frameOf("headlamp", "station");
    const flat = new THREE.Vector3(SIGHT.dir.x, 0, SIGHT.dir.z).normalize();
    close(station.forward, flat.toArray() as V3, 1e-6);
    expect(Math.hypot(station.origin[0] - 2.6, station.origin[2] + 35.6)).toBeLessThan(1.5);
  });

  it("last stop runs from the spur end to the lighthouse rails", () => {
    const up: V3 = [Math.cos(JUNCTION), 0, Math.sin(JUNCTION)];
    const fwd: V3 = [-Math.sin(JUNCTION), 0, Math.cos(JUNCTION)];
    const ring = frameOf("last-stop", "ringline");
    close(ring.origin, [0, 1, 2].map((i) => up[i] * FLOOR + fwd[i] * SPUR) as V3, 1e-6);
    close(ring.forward, fwd, 1e-6);
    close(frameOf("last-stop", "lighthouse").origin, [RAILS.x, RAILS.y, RAILS.cut]);
  });

  it("comet frames are the same point of one beam seen from both ends", () => {
    const lh = frameOf("comet", "lighthouse");
    const body = new THREE.Vector3(...lh.origin).add(new THREE.Vector3(0, RIDE_UP, 0));
    close(body.toArray() as V3, LENS.clone().addScaledVector(cometDir(), COMET.cut).toArray() as V3, 1e-6);
    const di = frameOf("comet", "drive-in");
    const there = new THREE.Vector3(...di.origin).add(new THREE.Vector3(0, RIDE_UP, 0));
    close(there.clone().applyMatrix4(toLighthouse()).toArray() as V3, LENS.clone().addScaledVector(cometDir(), COMET.far - COMET.cut).toArray() as V3, 1e-6);
    close(there.toArray() as V3, LIGHT.pool.clone().add(new THREE.Vector3(0, RIDE_UP, 0)).addScaledVector(lightDir(), COMET.cut).toArray() as V3, 1e-6);
    const fwd = new THREE.Vector3(...di.forward).transformDirection(toLighthouse());
    close(fwd.toArray() as V3, lh.forward, 1e-6);
  });
});

describe("the flights between Wick and Perigee's airlock", () => {
  const exterior = buildExterior();
  exterior.updateMatrixWorld(true);
  const hull = new THREE.Box3().setFromObject(exterior).expandByScalar(1);
  const toStation = new THREE.Matrix4().compose(PERIGEE.position, PERIGEE.quaternion, new THREE.Vector3(1, 1, 1).multiplyScalar(PERIGEE.scale)).invert();
  const ride = CHARACTER.step + (CHARACTER.height - CHARACTER.step) / 2;
  const perigee = EXITS.find((e) => e.edge === "station-dock")!;
  const up = new THREE.Vector3(...frameOf("station-dock", "galaxy").up);
  const steps = (legs: Leg[], each: (feet: THREE.Vector3, k: number, t: number) => void) =>
    legs.forEach((leg, k) => {
      for (let t = 0; t <= leg.time; t += 1 / 120) each(along(leg, t / leg.time).addScaledVector(up, -ride).applyMatrix4(toStation), k, t);
    });
  const where = (p: THREE.Vector3, k: number, t: number) => `leg ${k} at ${t.toFixed(2)} s: ${p.toArray().map((n) => n.toFixed(1))}`;

  it("flies the dock route outside the exterior at a tenth scale every step, and in along the dock axis", () => {
    const pad = onSphere(WICK.center, WICK.radius, perigee.dir);
    let from = pad.at.clone().addScaledVector(pad.up, ride);
    let v0 = pad.up.clone().multiplyScalar(PLAYER.jump);
    const still = new THREE.Quaternion();
    const legs = hops(perigee, ride).map((hop) => {
      const leg: Leg = { from, v0, to: hop.to, v1: hop.v, time: hop.time, turn: [still, still], pitch: [0, 0] };
      from = hop.to;
      v0 = hop.v;
      return leg;
    });
    steps(legs, (p, k, t) => {
      expect(hull.containsPoint(p), where(p, k, t)).toBe(false);
      if (k < legs.length - 1) return;
      expect(Math.hypot(p.x, p.y), where(p, k, t)).toBeLessThan(0.5);
      expect(p.z).toBeGreaterThan(hull.max.z);
    });
  });

  it("flies the undock route out through the collar, over the hull and round to face Wick", () => {
    const frame = frameOf("station-undock", "galaxy");
    const h = { edge: "station-undock" as const, ...relative(frameOf("station-undock", "station"), { position: [0, 0, UNDOCK_AT], look: [0, 0, 1], velocity: [0, 0, 4] }) };
    const start = absolute(frame, h);
    const body = new THREE.Vector3(...start.position).addScaledVector(up, ride);
    const looking = frameQuaternion(up, new THREE.Vector3(...absolute(frame, { ...h, pitch: 0 }).look));
    const landing = beside(WICK.center, WICK.radius, perigee.dir, 1.9);
    const legs = arrivalLegs(h.edge, ride, body, new THREE.Vector3(...start.velocity), looking, 0, landing, (approach) => landing.at.clone().sub(approach).divideScalar(1.8));
    expect(legs.length).toBe(6);
    let lastZ = -Infinity;
    let out = false;
    steps(legs, (p, k, t) => {
      out ||= p.z > hull.max.z;
      if (!out) {
        expect(Math.abs(p.x) < 1.4 && p.y > -0.1 && p.y < 2.4 && p.z >= lastZ, where(p, k, t)).toBe(true);
        lastZ = p.z;
      } else expect(hull.containsPoint(p), where(p, k, t)).toBe(false);
    });
    expect(out).toBe(true);
    for (const leg of legs) {
      const travel = along(leg, 1).sub(along(leg, 0.97)).normalize();
      const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(leg.turn[1]);
      expect(ahead.dot(travel.projectOnPlane(new THREE.Vector3(0, 1, 0).applyQuaternion(leg.turn[1])).normalize())).toBeGreaterThan(0.8);
    }
  });
});
