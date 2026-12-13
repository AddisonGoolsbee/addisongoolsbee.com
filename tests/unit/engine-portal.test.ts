import { describe, expect, it } from "vitest";
import { Matrix4, PerspectiveCamera, Quaternion, Scene, Vector3, Vector4 } from "three";
import { CHARACTER, CharacterController, Grabber, World, box, sphere, uniform } from "../../src/engine/physics3d";
import { clipPlane, createPortals, crossing, frame, link, oblique, scaleShape } from "../../src/engine/portal";

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const Y = v(0, 1, 0);

const steps = (w: World, n: number, each?: () => void) => {
  for (let i = 0; i < n; i++) {
    each?.();
    w.fixedStep();
  }
};

function doorway(scale = 1, gravity = true) {
  const world = new World({ gravity: gravity ? [uniform(v(0, -9.81, 0))] : [] });
  world.add({ shape: box(6, 1, 12), kind: "static", position: v(0, -0.5, 4) });
  world.add({ shape: box(12 * scale, scale, 6 * scale), kind: "static", position: v(50 - 5 * scale, -0.5 * scale, 0) });
  const portals = createPortals({ scene: new Scene(), world, cell: "a" });
  const a = frame(v(0, 0, 0), v(0, 0, -1));
  const b = frame(v(50, 0, 0), v(1, 0, 0), Y, scale);
  const [ab, ba] = portals.pair("door", { at: a, cell: "a" }, { at: b, cell: "b" }, [1.2, 2.2]);
  return { world, portals, ab, ba };
}

describe("portal math", () => {
  it("maps the front of one opening onto the back of the other", () => {
    const a = frame(v(0, 0, 0), v(0, 0, -1));
    const b = frame(v(10, 0, 0), v(1, 0, 0));
    const t = link(a, b);
    expect(v(0, 1, 0.5).applyMatrix4(t).distanceTo(v(10.5, 1, 0))).toBeLessThan(1e-9);
    expect(v(0, 1, -0.5).applyMatrix4(t).distanceTo(v(9.5, 1, 0))).toBeLessThan(1e-9);
    expect(v(0.3, 1, 0).applyMatrix4(t).z).toBeCloseTo(-0.3, 6);
  });

  it("carries scale and inverts exactly", () => {
    const a = frame(v(1, 2, 3), v(0, 0, -1));
    const b = frame(v(-4, 0, 7), v(0, 0, 1), Y, 3);
    const t = link(a, b);
    const back = link(b, a);
    const p = v(0.2, 1.4, 2.5);
    expect(p.clone().applyMatrix4(t).applyMatrix4(back).distanceTo(p)).toBeLessThan(1e-9);
    expect(Math.cbrt(t.determinant())).toBeCloseTo(3, 9);
  });

  it("counts a crossing only front to back and inside the opening", () => {
    const a = frame(v(0, 0, 0), v(0, 0, -1));
    const inv = a.clone().invert();
    expect(crossing(inv, 1.2, 2.2, v(0, 1, 0.1), v(0, 1, -0.1))).toBeCloseTo(0.5, 6);
    expect(crossing(inv, 1.2, 2.2, v(0, 1, -0.1), v(0, 1, 0.1))).toBe(-1);
    expect(crossing(inv, 1.2, 2.2, v(0.7, 1, 0.1), v(0.7, 1, -0.1))).toBe(-1);
    expect(crossing(inv, 1.2, 2.2, v(0, 2.3, 0.1), v(0, 2.3, -0.1))).toBe(-1);
  });

  it("puts the far opening on the oblique near plane", () => {
    const cam = new PerspectiveCamera(70, 1.5, 0.05, 500);
    cam.position.set(0.3, 1.6, 4);
    cam.lookAt(0, 1, 0);
    cam.updateMatrixWorld();
    const at = frame(v(0, 0, 1), v(0, 0, 1));
    const plane = clipPlane(cam.matrixWorldInverse, at, new Vector4());
    expect(plane.w).toBeLessThan(0);
    const proj = oblique(cam.projectionMatrix.clone(), plane);
    const ndc = (p: Vector3) => p.clone().applyMatrix4(cam.matrixWorldInverse).applyMatrix4(proj);
    expect(ndc(v(0.2, 1.1, 1)).z).toBeCloseTo(-1, 5);
    expect(ndc(v(0.1, 1.2, 1.05)).z).toBeLessThan(-1);
    expect(Math.abs(ndc(v(0, 1, -3)).z)).toBeLessThan(1);
  });

  it("scales every shape", () => {
    expect(scaleShape(sphere(0.5), 2)).toEqual({ type: "sphere", radius: 1 });
    const h = scaleShape(box(1, 2, 3), 0.5);
    expect(h.type === "hull" && h.hull.radius).toBeCloseTo(Math.hypot(0.5, 1, 1.5) / 2, 6);
  });
});

describe("portal travel", () => {
  it("passes a loose body with no jump in position or velocity", () => {
    const { world, portals, ab } = doorway(1, false);
    const ball = world.add({ shape: sphere(0.2), position: v(0, 1, 2), velocity: v(0.4, 0, -5), linearDamping: 0, angularDamping: 0 });
    portals.track(ball, null, "a");
    const path = (t: number) => v(0.4 * t, 1, 2 - 5 * t);
    let crossed = -1;
    portals.onCross((c) => {
      if (c.body === ball) crossed = world.fixed * n;
    });
    let n = 0;
    steps(world, 50, () => n++);
    expect(crossed).toBeGreaterThan(0);
    expect(portals.where(ball)).toBe("b");
    const expected = path(50 * world.fixed).applyMatrix4(ab.link);
    expect(ball.position.distanceTo(expected)).toBeLessThan(1e-6);
    expect(ball.velocity.toArray().map((x) => +x.toFixed(6))).toEqual([-5, 0, -0.4]);
    expect(ball.previous.position.distanceTo(path(49 * world.fixed).applyMatrix4(ab.link))).toBeLessThan(1e-6);
  });

  it("walks the player through with a continuous eye and view", () => {
    const { world, portals, ab } = doorway();
    const c = new CharacterController(world, { position: v(0, 0, 3) });
    portals.follow(c, null, null, "a");
    steps(world, 30);
    const eyes: Vector3[] = [];
    const views: Quaternion[] = [];
    steps(world, 90, () => {
      c.input = { x: 0, z: 1, run: false, jump: false };
      const back = portals.current === "b" ? ab.back : new Matrix4();
      eyes.push(c.eye(1).applyMatrix4(back));
      const q = c.view(0);
      if (portals.current === "b") q.premultiply(ab.rotation.clone().invert());
      views.push(q);
    });
    expect(portals.current).toBe("b");
    for (let i = 1; i < eyes.length; i++) expect(eyes[i].distanceTo(eyes[i - 1])).toBeLessThan(0.1);
    for (let i = 1; i < views.length; i++) expect(views[i].angleTo(views[i - 1])).toBeLessThan(1e-3);
    expect(c.heading().x).toBeCloseTo(-1, 3);
    expect(c.body.velocity.x).toBeLessThan(-3);
    expect(c.grounded).toBe(true);
  });

  it("turns the look instead of the body frame for a turn about up", () => {
    const { world, portals } = doorway();
    const c = new CharacterController(world, { position: v(0, 0, 3) });
    const look = { yaw: 0, pitch: 0.1, set(y: number, p: number) { look.yaw = y; look.pitch = p; } };
    portals.follow(c, null, look, "a");
    steps(world, 120, () => {
      c.input = { x: 0, z: 1, run: false, jump: false };
      c.yaw = look.yaw;
    });
    expect(portals.current).toBe("b");
    expect(c.forward.toArray().map((x) => +x.toFixed(6))).toEqual([0, 0, -1]);
    expect(look.yaw).toBeCloseTo(Math.PI / 2, 6);
    expect(look.pitch).toBe(0.1);
    expect(c.heading().x).toBeCloseTo(-1, 3);
  });

  it("grows the player through a scaled opening without a pop", () => {
    const { world, portals, ab } = doorway(2);
    const c = new CharacterController(world, { position: v(0, 0, 2) });
    portals.follow(c, null, null, "a");
    steps(world, 30);
    const eye0 = c.eye(1).y;
    const eyes: Vector3[] = [];
    steps(world, 60, () => {
      c.input = { x: 0, z: 1, run: false, jump: false };
      const back = portals.current === "b" ? ab.back : new Matrix4();
      eyes.push(c.eye(1).applyMatrix4(back));
    });
    expect(portals.current).toBe("b");
    for (let i = 1; i < eyes.length; i++) expect(eyes[i].distanceTo(eyes[i - 1])).toBeLessThan(0.1);
    steps(world, 60);
    expect(c.eye(1).y / eye0).toBeCloseTo(2, 1);
    expect(c.o.radius).toBeCloseTo(0.6, 6);
    expect(c.o.standoff).toBeCloseTo(CHARACTER.standoff * 2, 6);
    expect(c.o.head).toBeCloseTo(CHARACTER.head * 2, 6);
  });

  it("ignores a crossing from the back of a one way opening", () => {
    const world = new World({ gravity: [] });
    const portals = createPortals({ scene: new Scene(), world, cell: "tube" });
    portals.add({ id: "skip", at: frame(v(0, 0, 4), v(0, 0, 1)), to: frame(v(0, 0, 36), v(0, 0, -1)), size: [1.6, 2.4], from: "tube", into: "tube" });
    const ball = world.add({ shape: sphere(0.1), position: v(0, 1, 6), velocity: v(0, 0, -6), linearDamping: 0 });
    portals.track(ball, null, "tube");
    steps(world, 30);
    expect(ball.position.z).toBeCloseTo(3, 6);
    ball.velocity.set(0, 0, 6);
    steps(world, 20);
    expect(ball.position.z).toBeCloseTo(37, 6);
  });

  it("brings a held body along with the player", () => {
    const { world, portals } = doorway();
    const c = new CharacterController(world, { position: v(0, 0, 3) });
    const grab = new Grabber(world, c.body);
    const jug = world.add({ shape: sphere(0.15), position: v(0.3, 1.2, 2.3), mass: 2 });
    portals.follow(c, grab, null, "a");
    portals.track(jug, null, "a");
    steps(world, 20);
    expect(grab.grab(jug, jug.position.clone(), c.eye(1))).toBe(true);
    steps(world, 90, () => {
      c.input = { x: 0, z: 1, run: false, jump: false };
      grab.aim(c.eye(1), c.heading().addScaledVector(c.up, -0.3).normalize());
    });
    expect(portals.current).toBe("b");
    expect(portals.where(jug)).toBe("b");
    expect(grab.held).toBe(jug);
    expect(jug.position.distanceTo(c.eye(1))).toBeLessThan(1.5);
  });
});
