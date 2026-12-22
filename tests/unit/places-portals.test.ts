// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { PerspectiveCamera, Scene, Vector3 } from "three";
import { CharacterController, World, box, zone } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import { JUG, createJug } from "../../src/engine/props/jug";
import { absolute, frameOf, relative, type V3 } from "../../src/engine/portals";
import { JUG_SPOTS } from "../../src/worlds/station/jugs";
import { JUG_SCALE, R_NECK, Z_MOUTH } from "../../src/worlds/inside/layout";
import { PROFILE } from "../../src/worlds/inside/physics";
import { MOUTH, MOUTH_JUG, jugFrame, jugMouth } from "../../src/worlds/inside/mouth";
import { CLIMB, DESK, SPAWN } from "../../src/worlds/desk/layout";
import { CHUTE, COUNTER } from "../../src/worlds/lost/layout";

const close = (a: V3, b: V3, digits = 5) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], digits));

function station() {
  const w = new World({ gravity: [zone.plane(new Vector3(0, -9.8, 0))] });
  w.add({ shape: box(60, 1, 60), kind: "static", position: new Vector3(0, -0.5, -20) });
  const spot = JUG_SPOTS[MOUTH_JUG];
  const jug = createJug(w, new Scene(), { position: new Vector3(...spot.at), fill: spot.fill, capped: spot.capped });
  w.sync();
  const camera = new PerspectiveCamera(70, 16 / 9, 0.05, 3000);
  const look = new Look({ yaw: 0, pitch: 0, pitchRange: [-1.3, 1.3] });
  return { w, jug, camera, look };
}

const run = (w: World, c: CharacterController, look: Look, camera: PerspectiveCamera, seconds: number, each: () => void, forward = 0, gate?: (i: CharacterController["input"]) => void) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    c.input.z = forward;
    gate?.(c.input);
    c.yaw = look.yaw;
    c.pitch = look.pitch;
    w.step(1 / 60);
    w.sync();
    c.place(camera, look.pitch, 1, 1 / 60, { fov: 70, reduced: true });
    each();
  }
};

beforeEach(() => sessionStorage.clear());

describe("the jug edge", () => {
  it("opens on the mouth of the uncapped station jug and on the lip of the giant neck", () => {
    const spot = JUG_SPOTS[MOUTH_JUG];
    expect(spot.capped).toBe(false);
    const s = frameOf("jug", "station");
    close(s.origin, [spot.at[0], spot.at[1] + JUG.mouth.y, spot.at[2]]);
    close(s.up, [0, 1, 0]);
    const { jug } = station();
    const live = jugFrame(jug);
    close(live.origin, s.origin, 3);
    close(live.up, s.up, 3);
    close(live.forward, s.forward, 3);
    const i = frameOf("jug", "inside");
    const lip = PROFILE.find(([r, z]) => r === R_NECK && z === Z_MOUTH);
    expect(lip).toBeTruthy();
    close(i.origin, [0, 0, Z_MOUTH]);
    close(i.up, [0, 0, 1]);
    expect(JUG_SCALE).toBeCloseTo(R_NECK / JUG.mouth.radius);
  });

  const beside = (w: World, jug: ReturnType<typeof station>["jug"]) => {
    const mouth = new Vector3(...jugFrame(jug).origin);
    const c = new CharacterController(w, { position: mouth.clone().setY(0).add(new Vector3(0.48, 0, 0)) });
    return { mouth, c };
  };

  it("leans you into the mouth when you look straight down it and push forward, without knocking the jug, then hands off inside the neck", () => {
    const { w, jug, camera, look } = station();
    const { mouth, c } = beside(w, jug);
    const m = jugMouth({ jugs: [jug], world: w, controller: c, look, camera, arrival: null });
    const aim = () => {
      const d = mouth.clone().sub(c.eye(1)).normalize();
      look.set(Math.atan2(-d.x, -d.z), Math.asin(d.y));
    };
    let handed = null as ReturnType<typeof m.after>;
    const gate = (i: CharacterController["input"]) => m.gate(i);
    run(w, c, look, camera, 0.3, () => {
      aim();
      m.update(1 / 60);
      handed ??= m.after();
    }, 0, gate);
    expect(handed).toBeNull();
    const before = jug.body.position.clone();
    run(w, c, look, camera, MOUTH.push + MOUTH.dive + 0.2, () => {
      if (!handed) aim();
      m.update(1 / 60);
      handed ??= m.after();
    }, 1, gate);
    expect(jug.body.position.distanceTo(before)).toBeLessThan(0.02);
    expect(handed?.edge).toBe("jug");
    expect(sessionStorage.getItem("station:jug")).toBe("0");
    const inside = absolute(frameOf("jug", "inside"), handed!);
    expect(inside.position[2]).toBeLessThan(Z_MOUTH);
    expect(inside.position[2]).toBeGreaterThan(Z_MOUTH - 6);
    expect(Math.hypot(inside.position[0], inside.position[1])).toBeLessThan(R_NECK);
    expect(inside.look[2]).toBeLessThan(-0.99);
    expect(inside.velocity[2]).toBeLessThan(0);
  });

  it("lets you walk into a capped jug like any other thing", () => {
    const { w, jug, camera, look } = station();
    jug.capped = true;
    const { mouth, c } = beside(w, jug);
    const m = jugMouth({ jugs: [jug], world: w, controller: c, look, camera, arrival: null });
    let handed = null as ReturnType<typeof m.after>;
    const start = c.feet.clone();
    run(w, c, look, camera, 1.2, () => {
      const d = mouth.clone().sub(c.eye(1)).normalize();
      look.set(Math.atan2(-d.x, -d.z), Math.asin(d.y));
      m.update(1 / 60);
      handed ??= m.after();
    }, 1, (i) => m.gate(i));
    expect(handed).toBeNull();
    expect(c.feet.distanceTo(start)).toBeGreaterThan(0.1);
  });

  it("brings you back out of the mouth and stands you on the floor beside the jug, looking at it", () => {
    const { w, jug, camera, look } = station();
    sessionStorage.setItem("station:jug", String(MOUTH_JUG));
    const out = relative(frameOf("jug", "inside"), { position: [0, -1.9, Z_MOUTH + 0.4], look: [0, 0, 1], velocity: [0, -1, 3] });
    const handoff = { edge: "jug" as const, ...out };
    const c = new CharacterController(w, { position: new Vector3(0, 0, 0) });
    const m = jugMouth({ jugs: [jug, jug, jug], world: w, controller: c, look, camera, arrival: handoff });
    expect(sessionStorage.getItem("station:jug")).toBeNull();
    const base = jug.body.position;
    const side = Math.hypot(c.feet.x - base.x, c.feet.z - base.z);
    expect(side).toBeGreaterThan(0.4);
    expect(side).toBeLessThan(0.7);
    expect(c.feet.z - base.z).toBeGreaterThan(0.3);
    expect(c.feet.y).toBeCloseTo(0, 1);
    c.place(camera, look.pitch, 1, 1 / 60, { fov: 70, reduced: true });
    m.update(0);
    const mouth = new Vector3(...jugFrame(jug).origin);
    expect(camera.position.distanceTo(mouth)).toBeLessThan(0.05);
    run(w, c, look, camera, MOUTH.rise + 0.1, () => m.update(1 / 60));
    expect(camera.position.distanceTo(c.eye(1))).toBeLessThan(0.05);
    expect(camera.getWorldDirection(new Vector3()).dot(mouth.clone().sub(camera.position).normalize())).toBeGreaterThan(0.95);
    expect(camera.near).toBe(0.05);
  });
});

describe("the mouse hole and claim tag edges", () => {
  it("lets you climb onto the desk over its front edge, in front of the spawn", () => {
    const d = frameOf("mouse-hole", "desk");
    close(d.origin, [SPAWN.x, DESK.top, DESK.d / 2]);
    close(d.forward, [0, 0, -1]);
    expect(CLIMB.from).toBeLessThan(DESK.top - 1);
    expect(CLIMB.from).toBeGreaterThan(DESK.top - DESK.thick);
    expect(CLIMB.out).toBeGreaterThan(0.3);
  });

  it("drops you out of the JUST IN chute, facing away from the counter toward the end", () => {
    const l = frameOf("claim-tag", "lost");
    close(l.origin, [CHUTE.x, CHUTE.drop, CHUTE.z]);
    close(l.forward, [0, 0, -1]);
    expect(Math.hypot(CHUTE.x - COUNTER.x, CHUTE.z - COUNTER.z)).toBeGreaterThan(3);
  });
});
