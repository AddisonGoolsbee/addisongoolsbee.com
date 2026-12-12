import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { EDGES, absolute, across, basis, frameOf, isFrame, placeOn, relative, type EdgeId, type Frame, type Pose, type V3 } from "../../src/engine/portals";
import { HATCH, PAD, POD_SITE, SPAWN, surfaceRadius } from "../../src/worlds/moon/terrain";
import { cross, headingTowards, normalize, scale, tangent } from "../../src/worlds/moon/vec";
import { ARCADE_ANGLE, ARCHIVE, CABINET, SHAFT, aroundArchive } from "../../src/worlds/vault/layout";
import { ROOMS, SPAWN as STATION_SPAWN } from "../../src/worlds/station/layout";
import { ROOM } from "../../src/worlds/lab/room";
import { DOCK, LANDING, around, inward, planetCenter } from "../../src/worlds/arcade/room/site";
import { RADIUS, stationAngle } from "../../src/worlds/arcade/room/stations";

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
    const ids: EdgeId[] = ["stage-door", "pod", "moon-pad", "station-dock", "station-undock", "lab", "freight", "berry-launch", "berry-land", "ring", "card", "home-moon", "home-ring", "home-berry", "shaft"];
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
    close(frameOf("berry-launch", "arcade").origin, around(door, RADIUS));
    close(frameOf("berry-launch", "arcade").forward, scale(inward(door), -1));
    close(frameOf("freight", "arcade").origin, around(DOCK.angle, DOCK.face));
    close(frameOf("freight", "arcade").forward, inward(DOCK.angle));
    const land = frameOf("berry-land", "arcade");
    close(land.origin, LANDING.origin);
    const c = planetCenter();
    close(land.up, unit([land.origin[0] - c[0], land.origin[1] - c[1], land.origin[2] - c[2]]));
  });
});
