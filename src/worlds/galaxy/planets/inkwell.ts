import { ConeGeometry, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, Vector3 } from "three";
import { planet, sphere } from "../../../engine/physics3d";
import { color, faceted, hash, paint, rock } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { GALAXY_SKY_PLACES, registerSky } from "../../../pocket/sky";
import { lampMaterial, orient, type LampMaterial } from "../kit/art";
import { HOLD, PULL, RANGE, beside, facing, mix, on, toward } from "../kit/place";
import type { Planet } from "../kit/types";
import { INKWELL, LODESTONE, WICK } from "../layout";

export const inkwell: Planet = {
  id: "inkwell",
  name: "Inkwell",
  region: "inkwell",
  center: INKWELL.center,
  size: INKWELL.radius,
  dark: true,
  build(b) {
    registerSky(pocket);
    const c = INKWELL.center;
    const r = INKWELL.radius;
    b.field(planet(c, r + HOLD, PULL, r + RANGE, "inkwell"));
    b.still(sphere(r), c);
    const lamps: LampMaterial[] = [];
    const g = rock(r, 7.7, 2, 0.04, 1);
    paint(g, "dusk", 0.12, (p) => (Math.sin(p.x * 2.1) * Math.sin(p.z * 1.7 + 1) > 0.6 ? color("muted") : null));
    const ink = new Mesh(g, lampMaterial("#ffffff", { vertexColors: true, rim: 0.55 }));
    ink.position.copy(c);
    lamps.push(ink.material as LampMaterial);
    b.add(ink);
    b.target({ id: "inkwell-ground", object: ink });

    const home = toward(c, WICK.center);
    const up = new Vector3(0, 1, 0);
    const homeDir = facing(c, WICK.center, 0.4);
    b.bloom({ id: "inkwell-home", pad: on(c, r, homeDir), to: "wick:inkwell", tint: "portal" });
    b.arrival(b.spot("wick", beside(c, r, homeDir, 1.9)));
    const onDir = facing(c, LODESTONE.center, 0.8).applyAxisAngle(up, -0.9);
    b.bloom({ id: "inkwell-on", pad: on(c, r, onDir), to: "lodestone:inkwell", tint: "crystal" });
    b.spot("lodestone", beside(c, r, onDir, 1.8));

    for (let i = 0; i < 9; i++) {
      const u = hash(i, 8, 1) * 2 - 1;
      const a = hash(1, i, 8) * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const d = new Vector3(Math.cos(a) * s, u, Math.sin(a) * s);
      if (d.dot(home) > 0.7) continue;
      const m = new Mesh(rock(0.25 + hash(i, 3, 3) * 0.3, i + 2.2, 0, 0.3, 0.7), lampMaterial(i % 3 ? "muted" : "crystal", { glow: i % 3 ? 0 : 0.05 }));
      lamps.push(m.material as LampMaterial);
      orient(m, on(c, r, d), 0.2, i);
      b.add(m);
      const body = b.body({ shape: sphere(0.3), position: m.position.clone(), mass: 2 + (i % 3), friction: 0.8, restitution: 0.2, name: "pebble", sleeping: true });
      b.world.bind(body, m);
      b.loose(body, m, "Pebble");
    }

    const spike = paint(faceted(new ConeGeometry(0.09, 0.5, 4).translate(0, 0.25, 0)), "berry", 0.12);
    const thorns = lampMaterial("#ffffff", { vertexColors: true, glow: 0.02 });
    lamps.push(thorns);
    const far = home.clone().negate();
    const lampDir = mix([far, 1], [up, -0.35]);
    const startDir = beside(c, r, homeDir, 1.9).up;
    const across = startDir.clone().cross(lampDir).normalize();
    const middle = startDir.clone().add(lampDir).normalize();
    const clear = [onDir, beside(c, r, onDir, 1.8).up, homeDir, startDir];
    const hedge = [-2, -1, 0, 1].map((k) => middle.clone().applyAxisAngle(middle.clone().cross(across).normalize(), (k * 1.7) / r)).filter((d) => clear.every((x) => x.angleTo(d) * r > 2));
    const scattered = Array.from({ length: 7 }, (_, k) => mix([far, 1], [new Vector3(Math.sin(k * 2.1), Math.cos(k * 1.3), Math.sin(k * 0.7 + 1)), 0.75])).filter((d) => d.angleTo(lampDir) * r > 1.8 && hedge.every((h) => h.angleTo(d) * r > 1.6));
    for (const d of [...hedge, ...scattered]) {
      const s = on(c, r, d);
      const patch = new Group();
      for (let i = 0; i < 9; i++) {
        const m = new Mesh(spike, thorns);
        const a = i * 2.4;
        const rr = 0.8 * Math.sqrt((i + 0.5) / 9);
        m.position.set(Math.cos(a) * rr, -0.05, Math.sin(a) * rr);
        m.rotation.set(0.2 * Math.sin(i), i, 0.2 * Math.cos(i));
        patch.add(m);
      }
      orient(patch, s);
      b.add(patch);
      const at = s.at.clone();
      b.hazard({ kind: "thistle", at, radius: 0.9, hit: (feet) => feet.distanceTo(at) < 0.85 });
    }

    const night = new Group();
    const shard = new Mesh(faceted(new ConeGeometry(0.16, 0.55, 4).translate(0, 0.27, 0)), lampMaterial("portal", { glow: 0.04, base: 0.02 }));
    shard.rotation.z = 0.25;
    lamps.push(shard.material as LampMaterial);
    night.add(shard);
    b.find("sky-night", "Scrap of night", night, on(c, r, home.clone().cross(up).normalize()));
    b.beacon("inkwell", "Inkwell", on(c, r, lampDir));
    for (let i = 0; i < 4; i++) b.glint(on(c, r, mix([far, 1], [new Vector3(Math.cos(i * 1.6), 0.3, Math.sin(i * 1.6)), 1.3])));

    const lanterns = new Group();
    for (let i = 0; i < 8; i++) {
      const m = new Mesh(new OctahedronGeometry(0.16, 0), new MeshBasicMaterial({ color: color(i % 2 ? "gold" : "portal") }));
      const a = (i / 8) * Math.PI * 2;
      m.position.set(Math.cos(a) * (r + 2.2), Math.sin(a * 2) * 0.8, Math.sin(a) * (r + 2.2));
      lanterns.add(m);
    }
    lanterns.position.copy(c);
    b.add(lanterns);
    const refresh = () => {
      lanterns.visible = pocket.found("sky-lantern");
      for (const m of lamps) m.uniforms.uBase.value = lanterns.visible ? 0.32 : 0.05;
    };
    refresh();
    b.dispose(pocket.on("change", refresh));
    b.place(GALAXY_SKY_PLACES.inkwell);

    const lamp = new Vector3();
    b.frame((dt) => {
      lanterns.rotation.y += dt * 0.25 * (b.reduced ? 0 : 1);
      b.character.eye(b.world.alpha, lamp).addScaledVector(b.character.up, 0.4);
      const near = b.character.body.position.distanceTo(c) < r + 9 ? 1 : 0;
      for (const m of lamps) {
        m.uniforms.uLamp.value.copy(lamp);
        m.uniforms.uOn.value += (near - m.uniforms.uOn.value) * Math.min(1, dt * 3);
      }
    });
  },
};
