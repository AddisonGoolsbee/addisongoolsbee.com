import { Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, OctahedronGeometry, TorusGeometry, Vector3 } from "three";
import { sphere, zone, type Body } from "../../../engine/physics3d";
import { color, faceted, hash, paint, rock } from "../../../engine/style";
import { orient } from "../kit/art";
import { G, beside, facing, lift, mix, on } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { CRUMBLE, LODESTONE, TICK, WICK } from "../layout";
import { darkness } from "./lodestone-lamps";
import { stud } from "./lodestone-magnet";
import { framed, gate, offset, plate, slab, type Frame3 } from "./tick-gate";

const c = TICK.center;
const r = TICK.radius;
const Y = new Vector3(0, 1, 0);

const homeDir = facing(c, LODESTONE.center, 0.4);
const wickDir = facing(c, WICK.center, 0.4);
const axis = mix([homeDir, -1], [wickDir, -1], [Y, 0.9]);
const ex = homeDir.clone().projectOnPlane(axis).normalize();
const ey = axis.clone().cross(ex).normalize();

const at = (x: number, y: number, h: number): Spot => {
  const R = r + h;
  const d = axis.clone().addScaledVector(ex, x / R).addScaledVector(ey, y / R).normalize();
  return { at: c.clone().addScaledVector(d, R), up: d };
};
const square = (x: number, y: number, h: number) => framed(at(x, y, h), ey);

const floor = square(0.7, -0.6, 9.2);

export const TOWER = {
  axis,
  window: { stairs: 7, bridge: 3, practice: 1.5 },
  button: at(0.8, 2.4, 0),
  stairs: [square(-0.6, 2.9, 1.5), square(-2.3, 2.2, 2.9), square(-3.0, 0.4, 4.3)],
  ledge: square(-2.4, -1.9, 5.6),
  cup: square(1.6, -2.4, 2.4),
  bridge: [square(-1.6, -4.2, 5.6), square(0.7, -3.6, 5.8)],
  floor,
  crown: { at: offset(floor, 2.15, 4.8, 0), up: floor.up.clone(), q: floor.q.clone() } as Frame3,
  pad: square(3.4, -1.0, 0),
  step: square(3.6, 2.0, 1.9),
  tiny: [at(4.3, 0.7, 0), at(2.7, -3.8, 0), at(0.1, -1.7, 0)],
};

export const tick: Planet = {
  id: "tick",
  name: "Tick",
  region: "inkwell",
  center: c,
  size: r,
  dark: true,
  build(b) {
    b.zone(zone.sphere(c, r, { g: G, range: 24, name: "tick" }));
    b.still(sphere(r), c);
    const dark = darkness(b, c, r + 18);
    const g = rock(r, 14.4, 2, 0.04, 1);
    paint(g, "night", 0.12, (p) => (Math.sin(p.x * 2.3 + p.z) * Math.cos(p.y * 1.9 - p.z * 0.6) > 0.7 ? color("lagoon-deep") : null));
    const ground = new Mesh(g, dark.lamp("#ffffff", { vertexColors: true, rim: 0.55 }));
    ground.position.copy(c);
    b.add(ground);
    b.target({ id: "tick-ground", object: ground });

    b.bloom({ id: "tick-home", pad: on(c, r, homeDir), to: "lodestone:tick", tint: "crystal" });
    b.arrival(b.spot("lodestone", beside(c, r, homeDir, 1.9)));
    b.bloom({ id: "tick-wick", pad: on(c, r, wickDir), to: "wick:tick", tint: "gold" });
    b.bloom({ id: "tick-crumble", pad: on(c, r, facing(c, CRUMBLE.center, 0.3)), to: "crumble:tick", tint: "paper" });

    const shard = new OctahedronGeometry(0.2, 0).scale(0.6, 1.8, 0.6);
    const shardMat = dark.lamp("crystal", { glow: 0.05 });
    for (let i = 0; i < 14; i++) {
      const u = hash(i, 7.1, 2) * 2 - 1;
      const a = hash(3, i, 5) * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const d = new Vector3(Math.cos(a) * s, u, Math.sin(a) * s);
      if (d.dot(homeDir) > 0.8 || d.dot(wickDir) > 0.8 || d.dot(axis) > 0.25) continue;
      const m = new Mesh(shard, shardMat);
      orient(m, on(c, r, d), -0.05, i);
      m.rotation.z += 0.25 * Math.sin(i * 1.3);
      b.add(m);
    }

    const tinies: { body: Body; home: Vector3; lost: number }[] = [];
    const tinyGeo = faceted(new IcosahedronGeometry(0.3, 1));
    const ringGeo = new TorusGeometry(0.46, 0.025, 3, 14);
    (["seafoam", "gold", "plum"] as const).forEach((tint, i) => {
      const spot = TOWER.tiny[i];
      const view = new Group();
      view.add(new Mesh(tinyGeo, dark.lamp(tint, { glow: 0.3, rim: 0.4 })));
      const ring = new Mesh(ringGeo, new MeshBasicMaterial({ color: color(tint) }));
      ring.rotation.set(Math.PI / 2 + 0.4, 0.3 * i, 0);
      view.add(ring);
      const home = spot.at.clone().addScaledVector(spot.up, 0.32);
      view.position.copy(home);
      b.add(view);
      const body = b.body({ shape: sphere(0.3), position: home, mass: 0.6, friction: 0.9, restitution: 0.15, linearDamping: 0.02, angularDamping: 0.9, name: "tiny-planet", sleeping: true });
      b.world.bind(body, view);
      b.loose(body, view, "Tiny planet");
      tinies.push({ body, home, lost: 0 });
    });
    const bodies = tinies.map((t) => t.body);

    const practice = plate(b, dark, TOWER.pad, 0.6, 0.18, "seafoam");
    const practiceGate = gate(b, dark, {
      window: TOWER.window.practice,
      tint: "seafoam",
      pips: 4,
      rings: [{ at: TOWER.pad.at, up: TOWER.pad.up, radius: 1.05 }, { at: TOWER.step.at, up: TOWER.step.up, radius: 0.5 }],
      held: () => practice.pressed(bodies, b.character.feet),
    });
    practiceGate.platform(TOWER.step, [1.5, 0.4, 1.5], "tick-step");
    b.glint(lift(TOWER.step, 2.6));

    const pillarTop = TOWER.cup;
    slab(b, dark, pillarTop, [1.0, 2.5, 1.0], "dusk", "tick-pillar");
    const cup = plate(b, dark, pillarTop, 0.6, 0.3, "gold");
    const bridge = gate(b, dark, {
      window: TOWER.window.bridge,
      tint: "gold",
      pips: 6,
      rings: [{ at: pillarTop.at, up: pillarTop.up, radius: 1.0 }, ...TOWER.bridge.map((f) => ({ at: f.at, up: f.up, radius: 0.55 }))],
      held: () => cup.pressed(bodies, b.character.feet),
    });
    TOWER.bridge.forEach((f, i) => bridge.platform(f, [1.6, 0.4, 1.6], `tick-bridge-${i}`));

    const button = stud(b, dark, TOWER.button, "crystal");
    const stairs = gate(b, dark, {
      window: TOWER.window.stairs,
      tint: "crystal",
      pips: 7,
      rings: [{ at: TOWER.button.at, up: TOWER.button.up, radius: 0.8 }, ...TOWER.stairs.map((f) => ({ at: f.at, up: f.up, radius: 0.5 }))],
    });
    TOWER.stairs.forEach((f, i) => stairs.platform(f, [1.5, 0.4, 1.5], `tick-stair-${i}`));
    b.pound((p) => {
      if (p.distanceTo(button.top) > 1) return;
      button.press();
      stairs.trigger();
    });

    slab(b, dark, TOWER.ledge, [2.6, 0.5, 2.6], "lagoon-deep", "tick-ledge");
    b.glint(lift({ at: offset(TOWER.ledge, -0.8, 0, 0.8), up: TOWER.ledge.up }, 0));

    slab(b, dark, floor, [3.0, 0.5, 2.4], "lagoon-deep", "tick-floor");
    for (const x of [-1.2, 1.2]) slab(b, dark, { at: offset(floor, x, 4.4, 0), up: floor.up, q: floor.q }, [0.5, 4.4, 2.4], "dusk", "tick-wall");
    slab(b, dark, TOWER.crown, [2.4, 0.4, 2.4], "lagoon-deep", "tick-crown");
    b.glint({ at: offset(floor, 0, 2.5, 0), up: floor.up.clone() });
    b.glint(on(c, r, mix([axis, -1], [ey, 1.2])));
    b.beacon("tick", "Tick", { at: TOWER.crown.at.clone(), up: TOWER.crown.up.clone() }, { mastery: true });

    const crownLight = TOWER.crown.at.clone().addScaledVector(TOWER.crown.up, 1.6);
    b.frame(() => {
      dark.lights[0].copy(crownLight);
      const held = cup.pressed(bodies, b.character.feet);
      cup.glow(held);
      practice.glow(practice.pressed(bodies, b.character.feet));
      if (held) dark.lights[1].copy(pillarTop.at).addScaledVector(pillarTop.up, 0.8);
      else dark.lights[1].set(0, 0, 0);
      if (stairs.open) dark.lights[2].copy(button.top).addScaledVector(TOWER.button.up, 1.2);
      else dark.lights[2].set(0, 0, 0);
      if (practiceGate.open) dark.lights[3].copy(TOWER.step.at).addScaledVector(TOWER.step.up, 0.6);
      else dark.lights[3].set(0, 0, 0);
    });

    b.step(({ h }) => {
      for (const t of tinies) {
        const far = !t.body.held && t.body.position.distanceTo(c) > r + 20;
        t.lost = far ? t.lost + h : 0;
        if (t.lost > 3) {
          t.body.teleport(t.home);
          t.lost = 0;
        }
      }
    });
    b.reset(() => {
      for (const t of tinies) {
        t.body.teleport(t.home);
        t.body.sleep();
        t.lost = 0;
      }
      stairs.close();
      bridge.close();
      practiceGate.close();
    });
    b.status(() => ({ tickStairs: stairs.open, tickBridge: bridge.open, tickStep: practiceGate.open }));
  },
};
