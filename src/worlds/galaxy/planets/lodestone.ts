import { Mesh, OctahedronGeometry, Vector3 } from "three";
import { planet, sphere } from "../../../engine/physics3d";
import { color, hash, paint, rock } from "../../../engine/style";
import { orient } from "../kit/art";
import { HOLD, PULL, beside, facing, lift, mix, on, rotateDir } from "../kit/place";
import { WARPS, warp } from "./warp";
import type { Planet } from "../kit/types";
import { INKWELL, LODESTONE, SPOKE, TICK } from "../layout";
import { darkness } from "./lodestone-lamps";
import { flip, stone, stud, type Stone } from "./lodestone-magnet";

const c = LODESTONE.center;
const r = LODESTONE.radius;
const Y = new Vector3(0, 1, 0);

export const BEAT = { period: 5, on: 3, warn: 0.6 };

const homeDir = facing(c, INKWELL.center, 0.4);
const onDir = facing(c, TICK.center, 0.4);
const tower = mix([homeDir, -1], [onDir, -1], [Y, 0.9]);
const toHome = homeDir.clone().projectOnPlane(tower).normalize();
const side = tower.clone().cross(toHome).normalize();
const aDir = mix([tower, 1], [toHome, 1.4], [side, 0.3]);

const bGap = 3.8;
const aboveB = 2.6;
const bCenter = r + bGap + 1.2;
const anvilCenter = bCenter + 1.2 + aboveB + 1.5;

export const LODE = {
  tower,
  a: { center: c.clone().addScaledVector(aDir, r + 1.6 + 1), up: aDir, radius: 1, pull: 24, hold: 1.2, reach: 3.6 },
  b: { center: c.clone().addScaledVector(tower, bCenter), up: tower, radius: 1.2, pull: 26, hold: 1.2, reach: 4.2 },
  anvil: { center: c.clone().addScaledVector(tower, anvilCenter), up: tower, radius: 1.5, pull: 24, hold: 1.2, reach: 4.1 },
  off: rotateDir(tower, side, 0.95),
  between: c.clone().addScaledVector(tower, bCenter + 1.2 + aboveB / 2),
  ground: on(c, r, mix([tower, 1], [toHome, 0.5], [side, -0.25])),
};

export const lodestone: Planet = {
  id: "lodestone",
  name: "Lodestone",
  region: "inkwell",
  center: c,
  size: r,
  dark: true,
  build(b) {
    b.field(planet(c, r + HOLD, PULL, r + 20, "lodestone"));
    b.still(sphere(r), c);
    const dark = darkness(b, c, r + 14);
    const g = rock(r, 13.3, 2, 0.05, 1);
    paint(g, "dusk", 0.14, (p) => {
      const vein = Math.sin(p.x * 1.6 + p.y * 0.7) * Math.sin(p.z * 1.9 - p.y * 0.5);
      return vein > 0.72 ? color("gold-deep") : vein < -0.6 ? color("muted") : null;
    });
    const ground = new Mesh(g, dark.lamp("#ffffff", { vertexColors: true, rim: 0.55 }));
    ground.position.copy(c);
    b.add(ground);
    b.target({ id: "lodestone-ground", object: ground });

    b.bloom({ id: "lodestone-home", pad: on(c, r, homeDir), to: "inkwell:lodestone", tint: "portal" });
    b.arrival(b.spot("inkwell", beside(c, r, homeDir, 1.9)));
    b.bloom({ id: "lodestone-on", pad: on(c, r, onDir), to: "tick:lodestone", tint: "crystal" });
    b.bloom({ id: "lodestone-spoke", pad: on(c, r, facing(c, SPOKE.center, 0.4)), to: "spoke:lodestone", tint: "moon" });
    b.spot("tick", beside(c, r, onDir, 1.8));

    const crystal = new OctahedronGeometry(0.22, 0).scale(0.7, 1.6, 0.7);
    const crystalMat = dark.lamp("portal", { glow: 0.06 });
    for (let i = 0; i < 16; i++) {
      const u = hash(i, 4.4, 1) * 2 - 1;
      const a = hash(2, i, 9) * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const d = new Vector3(Math.cos(a) * s, u, Math.sin(a) * s);
      if (d.dot(homeDir) > 0.75 || d.dot(onDir) > 0.75 || d.dot(tower) > 0.6 || d.dot(aDir) > 0.8) continue;
      const m = new Mesh(crystal, crystalMat);
      orient(m, on(c, r, d), -0.05, i);
      m.rotation.x += 0.3 * Math.sin(i);
      m.scale.setScalar(0.7 + hash(i, 1, 1) * 0.8);
      b.add(m);
    }

    const pebbleGeo = rock(0.2, 3.3, 0, 0.3, 0.8);
    const pebbleMat = dark.lamp("muted", { glow: 0.05, rim: 0.4 });
    const aFoot = on(c, r, aDir);
    const pebbles = [-1, 0, 1].map((k) => {
      const d = mix([aDir, 1], [side, 0.12 * k], [toHome, 0.1 * (k === 0 ? -1 : 0.6)]);
      const m = new Mesh(pebbleGeo, pebbleMat);
      orient(m, on(c, r, d), 0.2, k);
      b.add(m);
      const body = b.body({ shape: sphere(0.2), position: m.position.clone(), mass: 1.5, friction: 0.9, restitution: 0.1, angularDamping: 0.6, name: "lodestone-pebble", sleeping: true });
      b.world.bind(body, m);
      b.loose(body, m, "Iron pebble");
      return body;
    });

    const a = stone(b, dark, { ...LODE.a, tint: "crystal", seed: 2.1, light: 0, filings: aFoot }, pebbles);
    const bStone = stone(b, dark, { ...LODE.b, tint: "gold", seed: 4.7, light: 1, filings: on(c, r, tower) });
    const anvil = stone(b, dark, { ...LODE.anvil, tint: "berry", seed: 6.2, light: 2 });
    const called: Stone[] = [bStone, anvil];
    flip(b, [a, bStone, anvil]);
    const call = (s: Stone) => {
      const next = !s.on;
      for (const o of called) o.set(o === s && next);
    };
    const studs = [
      { s: stud(b, dark, LODE.ground, "gold"), stone: bStone },
      { s: stud(b, dark, on(bStone.center, bStone.radius, tower), "berry"), stone: anvil },
      { s: stud(b, dark, on(anvil.center, anvil.radius, LODE.off), "berry"), stone: anvil },
    ];
    b.pound((p) => {
      for (const st of studs) {
        if (p.distanceTo(st.s.top) > 0.95) continue;
        st.s.press();
        call(st.stone);
        return;
      }
    });

    b.step(({ t }) => {
      const phase = t % BEAT.period;
      a.set(phase < BEAT.on);
      a.warn = phase > BEAT.on - BEAT.warn && phase < BEAT.on;
    });
    b.reset(() => {
      for (const o of called) o.set(false);
    });
    b.status(() => ({ lodestoneA: a.on, lodestoneB: bStone.on, lodestoneAnvil: anvil.on }));

    warp(b, WARPS.lodestone);
    b.glint(on(a.center, a.radius, aDir));
    b.glint(on(bStone.center, bStone.radius, rotateDir(tower, toHome, 1.7)));
    b.glint({ at: LODE.between.clone(), up: tower.clone() });
    b.glint(on(anvil.center, anvil.radius, rotateDir(tower.clone().negate(), side, 1.1)));
    b.glint(on(c, r, mix([Y, -1], [tower, 0.35])));
    b.beacon("lodestone", "Lodestone", lift(on(anvil.center, anvil.radius, tower), -0.02));
  },
};
