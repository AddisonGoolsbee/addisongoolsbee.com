import { CircleGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, Vector3 } from "three";
import { sphere, type Body } from "../../../engine/physics3d";
import { faceted } from "../../../engine/style";
import { orient, shaded, type Kit } from "../kit/art";
import { beside, facing, globe, on, perpendicular, rotateDir, toward } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { DIVOT, PEBBLES, WICK } from "../layout";

const C = DIVOT.center;
const R = DIVOT.radius;
export const TEE = facing(C, WICK.center, 0.2);
const AXIS = perpendicular(TEE);
export const CUPS = [rotateDir(rotateDir(TEE, AXIS, 2.2), TEE, 0.5), rotateDir(rotateDir(TEE, AXIS, 2.7), TEE, 2.6), rotateDir(rotateDir(TEE, AXIS, 1.9), TEE, 4.4)];
export const BALL = { radius: 0.22, mass: 0.16 };
export const HIT = { spin: 5.2, pound: 8.4, reach: 1.5, lift: 0.8, sink: 0.4, slow: 3.2, roll: 0.55, lost: 3 };

export const teeSpot = (): Spot => on(C, R + BALL.radius + 0.02, TEE);
export const cupSpot = (i: number): Spot => on(C, R, CUPS[i]);

function flag(kit: Kit, done: boolean) {
  const g = new Group();
  const pole = new Mesh(new CylinderGeometry(0.03, 0.03, 1.3, 4).translate(0, 0.65, 0), kit.glow("paper-dim"));
  const cloth = new Mesh(faceted(new ConeGeometry(0.22, 0.5, 3).rotateZ(-Math.PI / 2).translate(0.25, 1.15, 0)), kit.glow(done ? "gold" : "berry"));
  g.add(pole, cloth);
  return { g, cloth };
}

export const divot: Planet = {
  id: "divot",
  name: "Divot",
  region: "open",
  center: C,
  size: R,
  build(b) {
    globe(b, { center: C, radius: R, tint: "go", floor: "seafoam", seed: 21.3 });
    const homeDir = facing(C, WICK.center, -0.6);
    b.bloom({ id: "divot-home", pad: on(C, R, homeDir), to: "wick:divot", tint: "seafoam" });
    b.arrival(b.spot("pebbles", beside(C, R, toward(C, PEBBLES.center), 1.6)));
    b.spot("wick", beside(C, R, homeDir, 1.6));
    const piece = b.piece("divot", "Divot", cupSpot(1));
    const sunk = CUPS.map(() => piece.finished);

    const tee = shaded(b.kit, new CylinderGeometry(0.3, 0.34, 0.06, 7), "gold", 0.05, false);
    orient(tee, on(C, R, TEE), 0.01);
    b.add(tee);
    const flags = CUPS.map((d, i) => {
      const cup = new Mesh(new CircleGeometry(0.34, 8).rotateX(-Math.PI / 2), b.kit.glow("ink"));
      orient(cup, on(C, R, d), 0.015);
      const f = flag(b.kit, sunk[i]);
      orient(f.g, on(C, R, d), 0, i);
      b.add(cup, f.g);
      return f;
    });

    const mesh = shaded(b.kit, new IcosahedronGeometry(BALL.radius, 1), "paper", 0.04);
    b.add(mesh);
    const ball: Body = b.body({ shape: sphere(BALL.radius), mass: BALL.mass, position: teeSpot().at, friction: 0.5, restitution: 0.3, angularDamping: 0.3, grabbable: false, name: "divot-ball" });
    b.world.bind(ball, mesh);
    let lost = 0;
    let sinking = -1;
    const home = () => {
      ball.teleport(teeSpot().at, ball.quaternion);
      ball.velocity.set(0, 0, 0);
      ball.angular.set(0, 0, 0);
      lost = 0;
      sinking = -1;
      const over = sunk.every(Boolean);
      mesh.visible = !over;
      if (over) b.world.remove(ball);
      else if (!b.world.bodies.includes(ball)) {
        b.world.add(ball);
        b.world.bind(ball, mesh);
      }
    };
    home();

    const up = new Vector3();
    const dirn = new Vector3();
    const strike = (speed: number, along: Vector3) => {
      up.copy(ball.position).sub(C).normalize();
      dirn.copy(along).projectOnPlane(up);
      if (dirn.lengthSq() < 1e-6) dirn.copy(b.character.heading(new Vector3())).projectOnPlane(up);
      dirn.normalize();
      ball.wake();
      ball.velocity.copy(dirn).multiplyScalar(speed).addScaledVector(up, HIT.lift);
      b.note(`divot:hit:${speed === HIT.pound ? "drive" : "putt"}`);
    };
    const off = b.moves.on((e) => {
      if (sinking >= 0 || sunk.every(Boolean)) return;
      if (ball.position.distanceTo(b.character.feet) > HIT.reach + (e.kind === "slam" ? 0.3 : 0)) return;
      if (e.kind === "spin") strike(HIT.spin, b.character.heading(new Vector3()));
      if (e.kind === "slam") strike(HIT.pound, ball.position.clone().sub(e.point));
    });
    b.dispose(off);

    b.step(({ h }) => {
      if (!piece.finished && sunk.every(Boolean)) {
        sunk.fill(false);
        flags.forEach((f) => (f.cloth.material = b.kit.glow("berry")));
        home();
      }
      if (sinking >= 0) {
        sinking += h;
        if (sinking > 0.5) home();
        return;
      }
      const d = ball.position.distanceTo(C);
      if (d < R + BALL.radius + 0.12) ball.velocity.multiplyScalar(1 - HIT.roll * h);
      lost = d > R + 10 ? lost + h : 0;
      if (lost > HIT.lost) home();
      CUPS.forEach((cup, i) => {
        if (sunk[i] || sinking >= 0) return;
        const at = cupSpot(i).at.addScaledVector(cup, BALL.radius);
        if (ball.position.distanceTo(at) > HIT.sink || ball.velocity.length() > HIT.slow) return;
        sunk[i] = true;
        sinking = 0;
        flags[i].cloth.material = b.kit.glow("gold");
        b.note(`divot:cup:${i}`);
        if (sunk.every(Boolean)) piece.done();
      });
    });
    b.reset(home);
    b.frame((_dt, t) => {
      flags.forEach((f, i) => {
        f.cloth.rotation.y = b.reduced ? 0 : Math.sin(t * 2 + i) * 0.25;
        f.cloth.scale.setScalar(sunk[i] ? 1.25 : 1);
      });
      if (sinking >= 0) mesh.scale.setScalar(Math.max(0.01, 1 - sinking * 2));
      else mesh.scale.setScalar(1);
    });
    b.status(() => ({ divotSunk: sunk.filter(Boolean).length, divotBall: ball.position.distanceTo(C) - R }));
  },
};
