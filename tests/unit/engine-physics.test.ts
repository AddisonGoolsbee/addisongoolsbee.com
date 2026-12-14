import { describe, expect, it } from "vitest";
import { BoxGeometry, Mesh, PerspectiveCamera, Quaternion, Scene, Vector3 } from "three";
import { HAND, createHand, handUse, inHand, onHandUse } from "../../src/engine/hand";
import { Body, GRAB, Grabber, TriMesh, World, box, capsule, convex, sphere, zone } from "../../src/engine/physics3d";
import { REACH } from "../../src/engine/reach";

const G = new Vector3(0, -9.81, 0);
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

function world() {
  const w = new World({ gravity: [zone.plane(G.clone())] });
  w.add({ shape: box(40, 1, 40), kind: "static", position: v(0, -0.5, 0), friction: 0.8 });
  return w;
}

const run = (w: World, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / w.fixed); i++) w.fixedStep();
};

function icosahedron(r: number) {
  const t = (1 + Math.sqrt(5)) / 2;
  return [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t],
    [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map(([x, y, z]) => v(x, y, z).setLength(r));
}

describe("fixed timestep", () => {
  it("accumulates frame time into whole steps and reports the remainder as alpha", () => {
    const w = new World();
    expect(w.step(1 / 30)).toBe(2);
    expect(w.step(1 / 120)).toBe(0);
    expect(w.alpha).toBeCloseTo(0.5, 5);
    expect(w.step(1 / 120)).toBe(1);
    expect(w.alpha).toBeCloseTo(0, 5);
  });

  it("drops the backlog after a long stall instead of spiralling", () => {
    const w = new World();
    expect(w.step(5)).toBe(4);
    expect(w.alpha).toBeLessThanOrEqual(1);
    expect(w.step(0)).toBeLessThanOrEqual(1);
  });

  it("interpolates between the last two poses", () => {
    const w = new World({ gravity: [zone.plane(G.clone())] });
    const b = w.add({ shape: sphere(0.1), position: v(0, 10, 0), linearDamping: 0 });
    w.step(1 / 60 + 1 / 120);
    const p = new Vector3();
    b.interpolate(w.alpha, p, new Quaternion());
    expect(p.y).toBeLessThan(b.previous.position.y);
    expect(p.y).toBeGreaterThan(b.position.y);
  });

  it("falls like a body under gravity", () => {
    const w = new World({ gravity: [zone.plane(G.clone())] });
    const b = w.add({ shape: sphere(0.1), position: v(0, 100, 0), linearDamping: 0 });
    run(w, 1);
    expect(b.position.y).toBeCloseTo(100 - 0.5 * 9.81, 1);
    expect(b.velocity.y).toBeCloseTo(-9.81, 3);
  });

  it("is deterministic", () => {
    const sim = () => {
      const w = world();
      const bodies = Array.from({ length: 12 }, (_, i) =>
        w.add({ shape: i % 2 ? box(0.4, 0.4, 0.4) : sphere(0.2), position: v((i % 3) * 0.3, 0.5 + i * 0.5, (i % 4) * 0.2), mass: 1 }),
      );
      run(w, 3);
      return bodies.map((b) => [b.position.x, b.position.y, b.position.z]).flat();
    };
    expect(sim()).toEqual(sim());
  });
});

describe("contacts", () => {
  it("rests a sphere on the ground and puts it to sleep", () => {
    const w = world();
    const b = w.add({ shape: sphere(0.3), position: v(0, 2, 0), mass: 1, restitution: 0 });
    run(w, 3);
    expect(b.position.y).toBeCloseTo(0.3, 1);
    expect(Math.abs(b.position.y - 0.3)).toBeLessThan(0.01);
    expect(b.sleeping).toBe(true);
  });

  it("bounces by its restitution", () => {
    const w = world();
    const b = w.add({ shape: sphere(0.1), position: v(0, 2.1, 0), mass: 1, restitution: 0.8, linearDamping: 0 });
    let peak = 0;
    let bounced = false;
    for (let i = 0; i < 240; i++) {
      w.fixedStep();
      if (b.velocity.y > 0) bounced = true;
      if (bounced) peak = Math.max(peak, b.position.y - 0.1);
      if (bounced && b.velocity.y < 0) break;
    }
    expect(peak).toBeGreaterThan(2 * 0.64 * 0.85);
    expect(peak).toBeLessThan(2 * 0.64 * 1.1);
  });

  it("stacks eight boxes without drifting", () => {
    const w = world();
    const tower = Array.from({ length: 8 }, (_, i) => w.add({ shape: box(0.5, 0.5, 0.5), position: v(0, 0.25 + i * 0.5, 0), mass: 2 }));
    run(w, 6);
    const top = tower[7].position;
    expect(Math.hypot(top.x, top.z)).toBeLessThan(0.02);
    expect(top.y).toBeGreaterThan(3.7);
    expect(tower.every((b) => b.sleeping)).toBe(true);
  });

  it("holds a box on a gentle ramp with friction and lets a slick one slide", () => {
    const result = (friction: number) => {
      const w = new World({ gravity: [zone.plane(G.clone())] });
      const tilt = new Quaternion().setFromAxisAngle(v(0, 0, 1), (20 * Math.PI) / 180);
      w.add({ shape: box(10, 1, 4), kind: "static", quaternion: tilt, friction: 1 });
      const up = v(0, 1, 0).applyQuaternion(tilt);
      const b = w.add({ shape: box(0.4, 0.4, 0.4), position: up.clone().multiplyScalar(0.7), quaternion: tilt, friction, mass: 1 });
      const start = b.position.clone();
      run(w, 2);
      return b.position.distanceTo(start);
    };
    expect(result(0.6)).toBeLessThan(0.03);
    expect(result(0.1)).toBeGreaterThan(0.5);
  });

  it("rests a convex rock and a lying capsule", () => {
    const w = world();
    const rock = convex(icosahedron(0.3));
    const r = w.add({ shape: rock.shape, position: v(0, 1, 0), mass: 2 });
    const c = w.add({
      shape: capsule(0.15, 1),
      position: v(2, 0.5, 0),
      quaternion: new Quaternion().setFromAxisAngle(v(0, 0, 1), Math.PI / 2),
      mass: 1,
    });
    run(w, 4);
    expect(r.position.y).toBeGreaterThan(0.22);
    expect(r.position.y).toBeLessThan(0.3);
    expect(c.position.y).toBeCloseTo(0.15, 1);
    expect(r.sleeping && c.sleeping).toBe(true);
  });

  it("collides spheres, capsules and hulls with each other", () => {
    const w = world();
    const lying = new Quaternion().setFromAxisAngle(v(1, 0, 0), Math.PI / 2);
    w.add({ shape: box(1, 0.6, 1), position: v(0, 0.3, 0), mass: 3 });
    w.add({ shape: box(1, 0.6, 1), position: v(3, 0.3, 0), mass: 3 });
    const ball = w.add({ shape: sphere(0.2), position: v(0, 1, 0), mass: 1 });
    const pole = w.add({ shape: capsule(0.1, 0.6), position: v(3, 1, 0), quaternion: lying, mass: 1 });
    const target = w.add({ shape: sphere(0.2), position: v(-3, 0.2, 0), mass: 1 });
    const bat = w.add({ shape: capsule(0.1, 0.8), position: v(-5, 0.3, 0), quaternion: lying, velocity: v(6, 0, 0), mass: 2 });
    run(w, 3);
    expect(ball.position.y).toBeCloseTo(0.8, 1);
    expect(pole.position.y).toBeCloseTo(0.7, 1);
    expect(target.position.x).toBeGreaterThan(-2);
    expect(bat.position.x).toBeLessThan(target.position.x);
  });

  it("keeps bodies on a heightfield", () => {
    const w = new World({ gravity: [zone.plane(G.clone())] });
    const ground = TriMesh.heightfield((x, z) => Math.sin(x * 0.5) * 0.5 + Math.cos(z * 0.4) * 0.3, { size: 20, segments: 20 });
    w.addMesh(ground);
    const ball = w.add({ shape: sphere(0.25), position: v(1, 3, 1), mass: 1 });
    const crate = w.add({ shape: box(0.5, 0.5, 0.5), position: v(-2, 3, 2), mass: 1 });
    run(w, 4);
    for (const b of [ball, crate]) {
      const hit = w.raycast(b.position.clone().add(v(0, 5, 0)), v(0, -1, 0), 20, (x) => x !== b);
      expect(hit).not.toBeNull();
      expect(b.position.y).toBeGreaterThan(hit!.point.y);
      expect(b.position.y - hit!.point.y).toBeLessThan(0.6);
    }
  });
});

describe("sleep and wake", () => {
  it("wakes a sleeping stack when a thrown ball knocks it", () => {
    const w = world();
    const stack = Array.from({ length: 3 }, (_, i) => w.add({ shape: box(0.4, 0.4, 0.4), position: v(0, 0.2 + i * 0.4, 0), mass: 1 }));
    run(w, 3);
    expect(stack.every((b) => b.sleeping)).toBe(true);
    const ball = w.add({ shape: sphere(0.12), position: v(-3, 1, 0), velocity: v(14, 1, 0), mass: 0.6 });
    const before = stack.map((b) => b.position.clone());
    run(w, 1.5);
    expect(stack.some((b, i) => b.position.distanceTo(before[i]) > 0.05)).toBe(true);
    expect(ball.position.x).toBeLessThan(3);
  });
});

describe("raycast", () => {
  it("hits each shape at the right distance with an outward normal", () => {
    const w = new World();
    w.add({ shape: sphere(0.5), kind: "static", position: v(0, 0, -5) });
    w.add({ shape: box(1, 1, 1), kind: "static", position: v(3, 0, -5) });
    w.add({ shape: capsule(0.25, 1.5), kind: "static", position: v(-3, 0, -5) });
    w.addMesh(TriMesh.heightfield(() => -2, { size: 10, segments: 2 }));
    const cases: [Vector3, Vector3, number, Vector3][] = [
      [v(0, 0, 0), v(0, 0, -1), 4.5, v(0, 0, 1)],
      [v(3, 0, 0), v(0, 0, -1), 4.5, v(0, 0, 1)],
      [v(-3, 0.5, 0), v(0, 0, -1), 4.75, v(0, 0, 1)],
      [v(-3, 3, -5), v(0, -1, 0), 2.25, v(0, 1, 0)],
      [v(1.5, 0, 0), v(0, -1, 0), 2, v(0, 1, 0)],
    ];
    for (const [o, d, dist, n] of cases) {
      const hit = w.raycast(o, d, 50);
      expect(hit?.distance).toBeCloseTo(dist, 3);
      expect(hit!.normal.dot(n)).toBeGreaterThan(0.999);
    }
  });
});

describe("grab and throw", () => {
  const owner = (w: World, at: Vector3) => w.add({ shape: sphere(0.2), kind: "kinematic", position: at.clone() });
  const hand = (eye: Vector3, dir: Vector3, body: Body) => {
    const d = GRAB.hold + body.radius;
    const right = dir.clone().cross(v(0, 1, 0)).normalize();
    const lift = right.clone().cross(dir);
    return eye.clone().addScaledVector(dir, d).addScaledVector(right, HAND.side * d).addScaledVector(lift, -HAND.drop * d);
  };

  it("pulls a body to the hand at arm's length, below and right of the aim, with a springy settle", () => {
    const w = world();
    const b = w.add({ shape: sphere(0.15), position: v(0, 0.15, -1.5), mass: 0.5 });
    const eye = v(0, 1.6, 0);
    const g = new Grabber(w, owner(w, eye));
    g.grab(b, b.position.clone(), eye);
    const dir = v(0, 0, -1);
    let overshoot = 0;
    const target = hand(eye, dir, b);
    for (let i = 0; i < 90; i++) {
      g.aim(eye, dir);
      w.fixedStep();
      if (b.position.y > target.y) overshoot = Math.max(overshoot, b.position.y - target.y);
    }
    expect(b.position.distanceTo(target)).toBeLessThan(0.05);
    expect(b.position.distanceTo(eye)).toBeLessThan(1);
    expect(b.position.x).toBeGreaterThan(0.1);
    expect(b.position.y).toBeLessThan(eye.y - 0.15);
    expect(overshoot).toBeGreaterThan(0.005);
    expect(overshoot).toBeLessThan(0.4);
  });

  it("gives every body the same spring but lets heavy ones lag", () => {
    const lag = (mass: number) => {
      const w = world();
      const b = w.add({ shape: box(0.3, 0.3, 0.3), position: v(0, 0.15, -1.5), mass });
      const eye = v(0, 1.6, 0);
      const g = new Grabber(w, owner(w, eye));
      g.grab(b, b.position.clone(), eye);
      for (let i = 0; i < 20; i++) {
        g.aim(eye, v(0, 0, -1));
        w.fixedStep();
      }
      return b.position.y;
    };
    expect(lag(0.5)).toBeCloseTo(lag(2), 1);
    expect(lag(40)).toBeLessThan(lag(2) - 0.3);
  });

  it("keeps a held thing the way up it was, held low or high, and turns it with the heading", () => {
    const w = world();
    const post = w.add({ shape: box(0.2, 0.6, 0.2), position: v(0, 0.3, -1.2), mass: 3 });
    run(w, 0.5);
    const eye = v(0, 1.6, 0);
    const g = new Grabber(w, owner(w, eye));
    g.grab(post, post.position.clone().add(v(0, -0.25, 0)), eye);
    const up = () => v(0, 1, 0).applyQuaternion(post.quaternion);
    for (let i = 0; i < 120; i++) {
      g.aim(eye, v(0, -0.3, -1).normalize());
      w.fixedStep();
    }
    expect(up().y).toBeGreaterThan(0.97);
    const side = v(1, 0, 0).applyQuaternion(post.quaternion);
    for (let i = 0; i < 120; i++) {
      g.aim(eye, v(1, 0, 0));
      w.fixedStep();
    }
    expect(up().y).toBeGreaterThan(0.97);
    expect(v(1, 0, 0).applyQuaternion(post.quaternion).dot(side)).toBeLessThan(0.2);
  });

  it("holds a thing by its middle, so one grabbed by the top still sits at the hand", () => {
    const w = world();
    const post = w.add({ shape: box(0.25, 0.5, 0.25), position: v(0, 0.25, -1.2), mass: 4 });
    const eye = v(0, 1.6, 0);
    const g = new Grabber(w, owner(w, eye));
    g.grab(post, post.position.clone().add(v(0, 0.24, 0)), eye);
    const dir = v(0, 0, -1);
    for (let i = 0; i < 120; i++) {
      g.aim(eye, dir);
      w.fixedStep();
    }
    expect(post.position.distanceTo(hand(eye, dir, post))).toBeLessThan(0.05);
  });

  it("holds a flat thing up to read: facing you, its long side up, closer than arm's length, and it follows your gaze", () => {
    const w = world();
    const board = w.add({ shape: box(0.3, 0.02, 0.42), position: v(0.4, 0.01, -1.1), mass: 0.4 });
    run(w, 0.3);
    const eye = v(0, 1.6, 0);
    const g = new Grabber(w, owner(w, eye));
    g.grab(board, board.position.clone(), eye);
    const check = (dir: Vector3) => {
      for (let i = 0; i < 150; i++) {
        g.aim(eye, dir);
        w.fixedStep();
      }
      const face = v(0, 1, 0).applyQuaternion(board.quaternion);
      const long = v(0, 0, 1).applyQuaternion(board.quaternion);
      const right = dir.clone().cross(v(0, 1, 0)).normalize();
      const lift = right.clone().cross(dir);
      expect(Math.abs(face.dot(dir))).toBeGreaterThan(0.97);
      expect(Math.abs(long.dot(lift))).toBeGreaterThan(0.97);
      expect(board.position.clone().sub(eye).dot(right)).toBeCloseTo(0, 1);
      expect(board.position.distanceTo(eye)).toBeLessThan(GRAB.hold);
    };
    check(v(0, 0, -1));
    check(v(0, -0.5, -1).normalize());
  });

  it("shares the one hand: a held prop hides the pocket item, takes clicks from it and lets go when the world is cleared", () => {
    const w = world();
    const mesh = new Mesh(new BoxGeometry(0.2, 0.2, 0.2));
    const b = w.add({ shape: box(0.2, 0.2, 0.2), position: v(0, 0.1, -1.2), mass: 1 });
    w.bind(b, mesh);
    const eye = v(0, 1.6, 0);
    const g = new Grabber(w, owner(w, eye));
    const scene = new Scene();
    const camera = new PerspectiveCamera(70, 1, 0.05, 100);
    const pocket = createHand(scene, camera);
    const item = new Mesh(new BoxGeometry(0.1, 0.1, 0.1));
    pocket.hold(item);
    let used = 0;
    const off = onHandUse(() => (used++, true));
    pocket.update(0.1);
    expect(item.parent!.visible).toBe(true);
    g.grab(b, b.position.clone(), eye);
    pocket.update(0.1);
    expect(inHand(mesh)).toBe(true);
    expect(item.parent!.visible).toBe(false);
    expect(handUse(true)).toBe(false);
    expect(used).toBe(0);
    w.clear();
    expect(g.held).toBeNull();
    expect(inHand(mesh)).toBe(false);
    expect(handUse(true)).toBe(true);
    off();
    pocket.dispose();
  });

  it("will not grab beyond reach, and lets go when you walk away", () => {
    const w = world();
    const near = w.add({ shape: sphere(0.15), position: v(0, 0.15, -1.5), mass: 0.5 });
    const far = w.add({ shape: sphere(0.15), position: v(0, 0.15, -(REACH + 1)), mass: 0.5 });
    const eye = v(0, 1.6, 0);
    const g = new Grabber(w, owner(w, eye));
    expect(g.grab(far, far.position.clone(), eye)).toBe(false);
    expect(g.held).toBeNull();
    expect(g.grab(near, near.position.clone(), eye)).toBe(true);
    w.add({ shape: box(4, 3, 0.2), kind: "static", position: v(0, 1.5, -2.2) });
    near.teleport(v(0, 0.15, -2.6));
    g.aim(v(0, 1.6, 2), v(0, 0, -1));
    expect(g.held).toBeNull();
  });

  it("sets a held thing down upright on the floor below the hand and lets go", () => {
    const w = world();
    const crate = w.add({ shape: box(0.3, 0.4, 0.3), position: v(0, 0.2, -1.2), mass: 2 });
    run(w, 0.5);
    const eye = v(0, 1.6, 0);
    const g = new Grabber(w, owner(w, eye));
    g.grab(crate, crate.position.clone().add(v(0, 0.15, 0)), eye);
    for (let i = 0; i < 60; i++) {
      g.aim(eye, v(0, 0, -1));
      w.fixedStep();
    }
    expect(crate.position.y).toBeGreaterThan(0.8);
    expect(g.place()).toBe(true);
    let peak = 0;
    for (let i = 0; i < 120 && g.held; i++) {
      g.aim(eye, v(0, 0, -1));
      w.fixedStep();
      peak = Math.max(peak, crate.velocity.length());
    }
    expect(g.held).toBeNull();
    run(w, 0.5);
    expect(crate.position.y).toBeCloseTo(0.2, 1);
    expect(v(0, 1, 0).applyQuaternion(crate.quaternion).y).toBeGreaterThan(0.98);
    expect(peak).toBeLessThan(3);
  });

  it("throws light bodies fast and a full jug heavily but still off the hand, and a throw knocks a crate", () => {
    const w = world();
    const ball = w.add({ shape: sphere(0.1), position: v(0, 1.5, -1), mass: 0.2 });
    const jug = w.add({ shape: box(0.3, 0.5, 0.3), position: v(1, 1.5, -1), mass: 19 });
    const crate = w.add({ shape: box(0.5, 0.5, 0.5), position: v(0, 0.25, -6), mass: 2 });
    run(w, 1);
    const g = new Grabber(w, owner(w, v(1, 1.6, 0)));
    const eye = v(1, 1.6, 0);
    g.grab(jug, jug.position.clone(), eye);
    run(w, 0.3);
    const heavy = g.throw(v(0, 0, -1), v(0, 1, 0))!.velocity.length();
    g.grab(ball, ball.position.clone(), v(0, 1.6, 0));
    run(w, 0.3);
    const crateStart = crate.position.clone();
    const light = g.throw(v(0, -0.15, -1).normalize(), v(0, 1, 0))!.velocity.length();
    expect(light).toBeGreaterThan(10);
    expect(heavy).toBeLessThan(4.5);
    expect(heavy).toBeGreaterThan(3);
    run(w, 1.5);
    expect(crate.position.distanceTo(crateStart)).toBeGreaterThan(0.05);
  });
});

describe("bodies", () => {
  it("carries an item id and grabbable flag for the pocket", () => {
    const b = new Body({ shape: sphere(0.1), item: "moon-rock", mass: 1 });
    expect(b.item).toBe("moon-rock");
    expect(b.grabbable).toBe(true);
    expect(new Body({ shape: sphere(1), kind: "static" }).grabbable).toBe(false);
  });
});
