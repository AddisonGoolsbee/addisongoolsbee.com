import { CircleGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, Vector3 } from "three";
import { convex, type Body } from "../../../engine/physics3d";
import { color } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { registerGalaxy } from "../../../pocket/galaxy";
import { Y, halo, orient, shaded, type Kit } from "../kit/art";
import { beside, facing, globe, lift, on, perpendicular, rotateDir } from "../kit/place";
import type { Planet } from "../kit/types";
import { MOTE, SPRIG } from "../layout";

const C = MOTE.center;
const R = MOTE.radius;
export const HOME = facing(C, SPRIG.center, 0.3);
const SIDE = perpendicular(HOME);
const ACROSS = HOME.clone().cross(SIDE).normalize();
export const NEST = HOME.clone().negate();
export const CAGE = rotateDir(HOME, SIDE, (100 * Math.PI) / 180);
export const BURR = { radius: 0.55, speed: 4.4, turn: 1.9, wake: 4.2, windup: 0.8, bored: 9, far: 6, stun: 1.4, bounce: 3, kill: 0.3, cage: 1.45, hits: 2 };

export type BurrState = "sleep" | "wake" | "chase" | "stun" | "spent";

const ORBIT = R + BURR.radius;

export function createBurr(cracked = 0, broken = false) {
  const n = NEST.clone();
  const t = perpendicular(n);
  const position = C.clone().addScaledVector(n, ORBIT);
  const axis = new Vector3();
  const want = new Vector3();
  let state: BurrState = "sleep";
  let timer = 0;
  let far = 0;
  let hits = cracked;
  let shattered = broken;
  let rolled = 0;

  const enter = (s: BurrState) => {
    state = s;
    timer = 0;
  };

  const steer = (to: Vector3, h: number, rate: number) => {
    want.copy(to).sub(C).normalize().addScaledVector(n, -to.clone().sub(C).normalize().dot(n));
    if (want.lengthSq() < 1e-8) return;
    want.normalize();
    const a = Math.atan2(t.clone().cross(want).dot(n), t.dot(want));
    t.applyAxisAngle(n, Math.max(-rate * h, Math.min(rate * h, a)));
  };

  const roll = (metres: number) => {
    axis.copy(n).cross(t).normalize();
    const a = metres / ORBIT;
    n.applyAxisAngle(axis, a).normalize();
    t.applyAxisAngle(axis, a).projectOnPlane(n).normalize();
    rolled += metres;
  };

  const cageGap = () => n.angleTo(CAGE) * R - BURR.cage - BURR.radius;

  const step = (h: number, feet: Vector3, here: boolean) => {
    timer += h;
    if (state === "sleep") {
      if (here && feet.distanceTo(position) < BURR.wake) enter("wake");
    } else if (state === "wake") {
      steer(feet, h, 6);
      if (timer >= BURR.windup) enter("chase");
    } else if (state === "chase") {
      steer(feet, h, BURR.turn);
      roll(BURR.speed * h);
      far = !here || feet.distanceTo(position) > BURR.far ? far + h : 0;
      if (far > BURR.bored) enter("sleep");
    } else if (state === "stun") {
      roll(-BURR.bounce * Math.max(0, 1 - timer / 0.5) * h);
      if (timer >= BURR.stun) enter(shattered ? "spent" : "chase");
    }
    let struck = false;
    if (!shattered && state === "chase" && cageGap() < 0) {
      hits++;
      shattered = hits >= BURR.hits;
      struck = true;
      enter("stun");
    }
    far = state === "chase" ? far : 0;
    position.copy(C).addScaledVector(n, ORBIT);
    return struck;
  };

  const touches = (feet: Vector3, up: Vector3) => {
    if (state === "sleep" || state === "spent") return false;
    const along = position.clone().sub(feet).dot(up);
    const k = Math.min(1.6, Math.max(0.2, along));
    return position.distanceTo(feet.clone().addScaledVector(up, k)) < BURR.radius + BURR.kill;
  };

  const reset = () => {
    n.copy(NEST);
    t.copy(perpendicular(n));
    position.copy(C).addScaledVector(n, ORBIT);
    far = 0;
    enter("sleep");
  };

  return {
    position,
    step,
    touches,
    reset,
    get up() {
      return n;
    },
    get heading() {
      return t;
    },
    get state() {
      return state;
    },
    get hits() {
      return hits;
    },
    get shattered() {
      return shattered;
    },
    get rolled() {
      return rolled;
    },
  };
}

function spareWick(kit: Kit) {
  const g = new Group();
  g.add(shaded(kit, new CylinderGeometry(0.05, 0.06, 0.5, 5).translate(0, 0.25, 0), "cream", 0.05, false));
  g.add(shaded(kit, new OctahedronGeometry(0.09, 0).translate(0, 0.55, 0), "gold", 0.05, false));
  return g;
}

function burrMesh(kit: Kit) {
  const g = new Group();
  const core = shaded(kit, new IcosahedronGeometry(BURR.radius * 0.72, 0), "plum-deep", 0.12);
  const spikes = new Group();
  const cone = new ConeGeometry(0.11, 0.42, 4).translate(0, BURR.radius * 0.62 + 0.18, 0);
  const points = new IcosahedronGeometry(1, 0).getAttribute("position");
  const seen: Vector3[] = [];
  for (let i = 0; i < points.count; i++) {
    const d = new Vector3().fromBufferAttribute(points, i).normalize();
    if (seen.some((s) => s.distanceTo(d) < 1e-3)) continue;
    seen.push(d);
    const s = shaded(kit, cone.clone(), i % 3 ? "berry" : "gold", 0.08, false);
    s.quaternion.setFromUnitVectors(Y, d);
    spikes.add(s);
  }
  cone.dispose();
  const roller = new Group();
  roller.add(core, spikes);
  g.add(roller);
  return { group: g, roller, spikes };
}

function shardMesh(kit: Kit) {
  return new Mesh(new OctahedronGeometry(0.22, 0).scale(0.6, 1.4, 0.6), kit.glow("crystal"));
}

export const mote: Planet = {
  id: "mote",
  name: "Mote",
  region: "hidden",
  center: C,
  size: R,
  build(b) {
    registerGalaxy(pocket);
    globe(b, { center: C, radius: R, tint: "cream", floor: "gold", seed: 21.3, range: 7 });
    b.bloom({ id: "mote-home", pad: on(C, R, HOME), to: "sprig:mote", tint: "seafoam" });
    b.arrival(b.spot("sprig", beside(C, R, HOME, 1.7)));
    b.checkpoint(on(C, R, rotateDir(HOME, ACROSS, 0.45)));
    b.glint(on(C, R, rotateDir(HOME, ACROSS, -0.85)));
    b.glint(on(C, R, rotateDir(NEST, SIDE, -0.62)));
    b.glint(on(C, R, rotateDir(HOME, SIDE, -1.75)));

    const beaten = b.lit("mote");
    b.beacon("mote", "Mote", on(C, R, CAGE));
    b.find("galaxy-wick", "Spare wick", spareWick(b.kit), on(C, R, rotateDir(NEST, ACROSS, 0.1)));

    const nest = new Mesh(new CircleGeometry(1.1, 9).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: color("gold-deep"), transparent: true, opacity: 0.55, depthWrite: false }));
    orient(nest, on(C, R, NEST), 0.02);
    b.add(nest);
    for (let i = 0; i < 7; i++) {
      const d = rotateDir(rotateDir(NEST, SIDE, 1.15 / R), NEST, (i / 7) * Math.PI * 2);
      const rock = shaded(b.kit, new IcosahedronGeometry(0.16 + (i % 3) * 0.05, 0), "paper-dim", 0.1);
      orient(rock, on(C, R, d), 0.05);
      b.add(rock);
    }

    const burr = createBurr(beaten ? BURR.hits : 0, beaten);
    const view = burrMesh(b.kit);
    b.add(view.group);

    const cageAt = lift(on(C, R, CAGE), 0.45);
    const shell = new IcosahedronGeometry(BURR.cage, 0).scale(1, 1.05, 1);
    const glass = new MeshBasicMaterial({ color: color("crystal"), transparent: true, opacity: 0.32, depthWrite: false });
    const cage = new Mesh(shell, glass);
    orient(cage, cageAt);
    cage.visible = !burr.shattered;
    b.add(cage);
    const points = Array.from({ length: shell.getAttribute("position").count }, (_, i) => new Vector3().fromBufferAttribute(shell.getAttribute("position"), i));
    let cageBody: Body | null = null;
    if (!burr.shattered) {
      const hull = convex(points);
      cageBody = b.still(hull.shape, cageAt.at.clone().add(hull.center.clone().applyQuaternion(cage.quaternion)), cage.quaternion.clone());
    }
    const shards = Array.from({ length: 10 }, () => {
      const m = shardMesh(b.kit);
      m.visible = false;
      b.add(m);
      return { m, v: new Vector3(), life: 0 };
    });
    const burst = () => {
      shards.forEach((s, i) => {
        const d = rotateDir(CAGE, rotateDir(SIDE, CAGE, i * 0.63), 0.5 + (i % 3) * 0.25);
        s.m.position.copy(cageAt.at);
        s.v.copy(d).multiplyScalar(3 + (i % 4)).addScaledVector(CAGE, 2);
        s.life = 1;
        s.m.visible = true;
      });
    };

    b.step(({ h }) => {
      const feet = b.character.feet;
      const struck = burr.step(h, feet, feet.distanceTo(C) < R + 2.5);
      if (!struck) return;
      b.note(`mote:cage:${burr.hits}`);
      glass.color.set(color(burr.shattered ? "crystal" : "paper"));
      glass.opacity = burr.shattered ? 0 : 0.5;
      if (burr.shattered && cageBody) {
        b.world.remove(cageBody);
        cageBody = null;
        cage.visible = false;
        burst();
      }
    });
    b.reset(() => burr.reset());
    b.hazard({ id: "mote:burr", kind: "burr", at: burr.position, radius: BURR.radius, hit: (feet) => burr.touches(feet, b.character.up), active: () => burr.state !== "sleep" && burr.state !== "spent", looks: () => (burr.state === "chase" ? "rolling after you" : burr.state === "stun" ? "reeling" : burr.state === "spent" ? "cracked and still" : "curled up in its hollow") });
    b.status(() => ({ moteBurr: burr.state, moteCage: burr.shattered ? 0 : BURR.hits - burr.hits }));

    const ring = halo("gold", R + 0.9, 0.35);
    orient(ring, on(C, 0, HOME));
    b.add(ring);
    let curl = 1;
    const side = new Vector3();
    const basis = new Matrix4();
    b.frame((dt, t) => {
      ring.rotation.z += dt * (b.reduced ? 0.05 : 0.4);
      const awake = burr.state !== "sleep" && burr.state !== "spent";
      curl += ((awake ? 1 : 0.55) - curl) * Math.min(1, dt * 6);
      side.copy(burr.up).cross(burr.heading).normalize();
      basis.makeBasis(side, burr.up, burr.heading);
      view.group.position.copy(burr.position);
      view.group.quaternion.setFromRotationMatrix(basis);
      view.spikes.scale.setScalar(curl);
      view.roller.rotation.x = b.reduced ? 0 : burr.rolled / BURR.radius;
      if (burr.state === "stun" && !b.reduced) view.group.position.addScaledVector(burr.up, Math.abs(Math.sin(t * 18)) * 0.08);
      for (const s of shards) {
        if (s.life <= 0) continue;
        s.life -= dt;
        s.m.position.addScaledVector(s.v, dt);
        s.m.rotation.x += dt * 6;
        s.m.scale.setScalar(Math.max(0.01, s.life));
        s.m.visible = s.life > 0;
      }
    });
  },
};
