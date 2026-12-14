import { ConeGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, OctahedronGeometry, Vector3 } from "three";
import { sphere, zone } from "../../../engine/physics3d";
import { color, faceted, hash, paint, rock } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { GALAXY_SKY_PLACES, registerSky } from "../../../pocket/sky";
import { lampMaterial, orient, type LampMaterial } from "../kit/art";
import { G, RANGE, beside, facing, lift, mix, on, perpendicular, rotateDir, toward } from "../kit/place";
import type { Builder, Planet, Spot } from "../kit/types";
import { INKWELL, LODESTONE, WICK } from "../layout";

export const INK = { reach: 5, rows: [1.2, 1.95], patch: 0.85, spacing: 1.75, stones: 3 };
export const MOONLET = { radius: 1.2, hover: 5.9, range: 1.6, orbit: 2.2, period: 9 };

export function inkRoute() {
  const c = INKWELL.center;
  const r = INKWELL.radius;
  const up = new Vector3(0, 1, 0);
  const home = toward(c, WICK.center);
  const homeDir = facing(c, WICK.center, 0.4);
  const far = homeDir.clone().negate();
  const east = perpendicular(far, up);
  const north = far.clone().cross(east).normalize();
  const polar = (theta: number, phi: number) => rotateDir(homeDir, east.clone().applyAxisAngle(homeDir, phi), theta);
  const at = (theta: number, phi: number) => on(c, r, polar(theta, phi));
  const gaps = [0.55, 0.55 + 2.2];
  const moonAt = (t: number, out = new Vector3()) => {
    const a = (t / MOONLET.period) * Math.PI * 2;
    const tilt = MOONLET.orbit / r;
    const d = rotateDir(far, east.clone().multiplyScalar(Math.cos(a)).addScaledVector(north, Math.sin(a)), tilt);
    return out.copy(c).addScaledVector(d, r + MOONLET.hover + MOONLET.radius);
  };
  const track = (a: number) => {
    const tilt = MOONLET.orbit / r;
    return on(c, r, rotateDir(far, east.clone().multiplyScalar(Math.cos(a)).addScaledVector(north, Math.sin(a)), tilt));
  };
  return { c, r, up, home, homeDir, far, east, north, polar, at, gaps, moonAt, track };
}

export const inkwell: Planet = {
  id: "inkwell",
  name: "Inkwell",
  region: "inkwell",
  center: INKWELL.center,
  size: INKWELL.radius,
  dark: true,
  build(b) {
    registerSky(pocket);
    const route = inkRoute();
    const { c, r, up, home, homeDir, far, gaps } = route;
    b.zone(zone.sphere(c, r, { g: G, range: RANGE, name: "inkwell" }));
    b.still(sphere(r), c);
    const lamps: LampMaterial[] = [];
    const g = rock(r, 7.7, 3, 0.03, 1);
    paint(g, "dusk", 0.12, (p) => (Math.sin(p.x * 1.5) * Math.sin(p.z * 1.2 + 1) > 0.6 ? color("muted") : null));
    const ink = new Mesh(g, lampMaterial("#ffffff", { vertexColors: true, rim: 0.55 }));
    ink.position.copy(c);
    lamps.push(ink.material as LampMaterial);
    b.add(ink);
    b.target({ id: "inkwell-ground", object: ink });

    b.bloom({ id: "inkwell-home", pad: on(c, r, homeDir), to: "wick:inkwell", tint: "portal" });
    const arrival = beside(c, r, homeDir, 1.9);
    b.arrival(b.spot("wick", arrival));
    const onDir = facing(c, LODESTONE.center, 0.8).applyAxisAngle(up, -0.9);
    b.bloom({ id: "inkwell-on", pad: on(c, r, onDir), to: "lodestone:inkwell", tint: "crystal" });
    b.spot("lodestone", beside(c, r, onDir, 1.8));
    const nightDir = home.clone().cross(up).normalize();

    const clear = [onDir, beside(c, r, onDir, 1.8).up, homeDir, arrival.up, nightDir];
    const spike = paint(faceted(new ConeGeometry(0.09, 0.5, 4).translate(0, 0.25, 0)), "berry", 0.12);
    const thorns = lampMaterial("#ffffff", { vertexColors: true, glow: 0.02 });
    lamps.push(thorns);
    INK.rows.forEach((theta, row) => {
      const ring = Math.sin(theta) * r;
      const n = Math.round((Math.PI * 2 * ring) / INK.spacing);
      for (let k = 0; k < n; k++) {
        const phi = (k / n) * Math.PI * 2;
        const off = Math.abs(Math.atan2(Math.sin(phi - gaps[row]), Math.cos(phi - gaps[row])));
        if (off * ring < INK.spacing * 0.9) continue;
        const d = route.polar(theta, phi);
        if (clear.some((x) => x.angleTo(d) * r < 1.9)) continue;
        const s = on(c, r, d);
        const patch = new Group();
        for (let i = 0; i < 9; i++) {
          const m = new Mesh(spike, thorns);
          const a = i * 2.4 + k;
          const rr = 0.8 * Math.sqrt((i + 0.5) / 9);
          m.position.set(Math.cos(a) * rr, -0.05, Math.sin(a) * rr);
          m.rotation.set(0.2 * Math.sin(i), i, 0.2 * Math.cos(i));
          patch.add(m);
        }
        orient(patch, s);
        b.add(patch);
        const at = s.at.clone();
        b.hazard({ kind: "thistle", at, radius: 0.9, hit: (feet) => feet.distanceTo(at) < INK.patch });
      }
    });

    const stones: Mesh[] = [];
    const stoneGeo = faceted(new IcosahedronGeometry(0.24, 0));
    for (let i = 0; i < INK.stones; i++) {
      const m = new Mesh(stoneGeo, b.kit.glow(i === 1 ? "gold" : "crystal"));
      orient(m, beside(c, r, rotateDir(arrival.up, route.east, (i - 1) * 0.22), 1.4), 0.25, i);
      b.add(m);
      const body = b.body({ shape: sphere(0.25), position: m.position.clone(), mass: 1.5, friction: 0.8, restitution: 0.25, name: "glowstone", sleeping: true });
      b.world.bind(body, m);
      b.loose(body, m, "Glowstone");
      stones.push(m);
    }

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

    const moon = moonlet(b, route, lamps);
    const top: Spot = { at: new Vector3(), up: new Vector3() };
    const settle = (t: number) => {
      route.moonAt(t, top.at);
      top.up.copy(top.at).sub(c).normalize();
      top.at.addScaledVector(top.up, MOONLET.radius);
    };
    settle(0);
    b.step(({ t }) => settle(t));
    b.beacon("inkwell", "Inkwell", top);

    const night = new Group();
    const shard = new Mesh(faceted(new ConeGeometry(0.16, 0.55, 4).translate(0, 0.27, 0)), lampMaterial("portal", { glow: 0.04, base: 0.02 }));
    shard.rotation.z = 0.25;
    lamps.push(shard.material as LampMaterial);
    night.add(shard);
    b.find("sky-night", "Scrap of night", night, on(c, r, nightDir));

    b.checkpoint(route.at(2.4, gaps[1]));
    b.glint(lift(route.at(INK.rows[0], gaps[0]), 0.4));
    b.glint(lift(route.at((INK.rows[0] + INK.rows[1]) / 2, gaps[0] + 1.6), 0.4));
    b.glint(lift(route.at(INK.rows[1], gaps[1]), 0.4));
    b.glint(lift(route.track(Math.PI / 2), 0.4));

    const ringGeo = new OctahedronGeometry(0.07, 0);
    for (let i = 0; i < 10; i++) {
      const m = new Mesh(ringGeo, b.kit.glow(i % 2 ? "crystal" : "portal"));
      orient(m, route.track((i / 10) * Math.PI * 2), 0.05);
      b.add(m);
    }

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
      const near = b.character.body.position.distanceTo(c) < r + 12 ? 1 : 0;
      for (const m of lamps) {
        m.uniforms.uLamp.value.copy(lamp);
        m.uniforms.uReach.value = INK.reach;
        stones.forEach((s, i) => m.uniforms.uLamps.value[i].copy(s.position));
        m.uniforms.uLamps.value[3].copy(moon.position);
        m.uniforms.uOn.value += (near - m.uniforms.uOn.value) * Math.min(1, dt * 3);
      }
    });
  },
};

function moonlet(b: Builder, route: ReturnType<typeof inkRoute>, lamps: LampMaterial[]) {
  const start = route.moonAt(0);
  const body = b.body({ shape: sphere(MOONLET.radius), kind: "kinematic", position: start, friction: 0.9, restitution: 0.05, grabbable: false, name: "inkwell-moonlet" });
  const mat = lampMaterial("dusk", { glow: 0.12, rim: 0.8 });
  lamps.push(mat);
  const mesh = new Mesh(rock(MOONLET.radius, 4.4, 1, 0.03, 1), mat);
  b.add(mesh);
  b.world.bind(body, mesh);
  const field = b.zone(zone.sphere(start.clone(), MOONLET.radius, { g: G, range: MOONLET.range, priority: 1, name: "inkwell-moonlet" }));
  const next = new Vector3();
  b.step(({ h, t }) => {
    field.center.copy(body.position);
    body.drive(route.moonAt(t + h, next), body.quaternion, h);
  });
  return mesh;
}
