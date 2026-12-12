import { AdditiveBlending, Mesh, MeshBasicMaterial, Quaternion, TorusGeometry, Vector3 } from "three";
import { planet, sphere, type GravityField } from "../../../engine/physics3d";
import { ball, Y } from "../kit/art";
import { beside, facing, globe, lift, on } from "../kit/place";
import { color } from "../../../engine/style";
import type { Planet, Spot } from "../kit/types";
import { ORRERY, PUFFBALL, WICK } from "../layout";

export const ORBITS = [
  { radius: 6, y: 0, speed: 0.35, phase: 0, size: 1.6, tint: "seafoam", floor: "go" },
  { radius: 10, y: 2.5, speed: -0.24, phase: 2.2, size: 1.6, tint: "moon", floor: "paper-dim" },
  { radius: 14, y: 5, speed: 0.17, phase: 4.1, size: 1.55, tint: "crystal", floor: "lagoon" },
  { radius: 18, y: 8, speed: -0.21, phase: 1.3, size: 1.7, tint: "gold", floor: "gold-deep" },
];

export const orbitAt = (i: number, t: number, out = new Vector3()) => {
  const o = ORBITS[i];
  const a = o.phase + o.speed * t;
  return out.set(Math.cos(a) * o.radius, o.y, Math.sin(a) * o.radius).add(ORRERY.center);
};

export const orrery: Planet = {
  id: "orrery",
  name: "The Orrery",
  region: "sprig",
  center: ORRERY.center,
  size: 20,
  build(b) {
    const c = ORRERY.center;
    globe(b, { center: c, radius: 2, tint: "berry", floor: "gold", seed: 8.1, hold: 1.2, range: 7 });
    const back = facing(c, PUFFBALL.center, 0.6);
    b.bloom({ id: "orrery-home", pad: on(c, 2, back), to: "puffball:orrery", tint: "plum" });
    b.arrival(b.spot("puffball", beside(c, 2, back, 1.3)));
    for (const o of ORBITS) {
      const ring = new Mesh(new TorusGeometry(o.radius, 0.03, 3, 64), new MeshBasicMaterial({ color: color("starlight"), transparent: true, opacity: 0.18, blending: AdditiveBlending, depthWrite: false }));
      ring.rotation.x = Math.PI / 2;
      ring.position.copy(c).setY(c.y + o.y);
      b.add(ring);
    }

    const q = new Quaternion();
    const movers = ORBITS.map((o, i) => {
      const center = orbitAt(i, 0);
      const body = b.body({ shape: sphere(o.size), kind: "kinematic", position: center, friction: 0.9, restitution: 0.05, grabbable: false, name: `orbiter-${i}` });
      const mesh = ball(b.kit, new Vector3(), o.size, o.tint, o.floor, 20 + i, 1);
      b.add(mesh);
      b.world.bind(body, mesh);
      const field = b.field(planet(center.clone(), o.size + 0.8, 14, o.size + 3.6, "orrery")) as Extract<GravityField, { kind: "point" }>;
      const spots: { spot: Spot; d: Vector3; aim?: Vector3 }[] = [];
      const pin = (d: Vector3, h = 0, aim?: Vector3) => {
        const up = d.clone().normalize();
        const spot = lift(on(center, o.size, up), h);
        spots.push({ spot, d: up.multiplyScalar(o.size + h), aim });
        return spot;
      };
      return { body, field, center, pin, spots };
    });

    b.glint(movers[0].pin(Y));
    b.glint(movers[1].pin(new Vector3(0, -1, 0)));
    b.glint(movers[2].pin(Y));
    b.checkpoint(movers[1].pin(Y));
    b.checkpoint(movers[2].pin(new Vector3(1, 0.4, 0)));
    b.beacon("orrery", "The Orrery", movers[3].pin(Y), { mastery: true });
    b.glint(movers[3].pin(new Vector3(0, -1, 0), 0));
    b.bloom({ id: "orrery-wick", pad: movers[3].pin(new Vector3(1, -0.2, 0.4), 0, WICK.center), to: "wick:sprig", tint: "gold" });

    const next = new Vector3();
    const place = (t: number, i: number) => {
      const m = movers[i];
      orbitAt(i, t, m.center);
      m.field.center.copy(m.center);
      for (const s of m.spots) {
        if (s.aim) {
          s.spot.up.copy(facing(m.center, s.aim, 0.35));
          s.d.copy(s.spot.up).multiplyScalar(ORBITS[i].size);
        }
        s.spot.at.copy(m.center).add(s.d);
      }
    };
    b.step(({ h, t }) => {
      movers.forEach((m, i) => {
        orbitAt(i, t, next);
        m.body.drive(next, q, h);
        place(t, i);
      });
    });
    movers.forEach((m, i) => {
      place(0, i);
      m.body.teleport(m.center, q);
    });
  },
};
