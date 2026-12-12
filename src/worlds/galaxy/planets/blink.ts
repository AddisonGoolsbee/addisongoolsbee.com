import { Mesh, Quaternion, Vector3 } from "three";
import { hash } from "../../../engine/style";
import { planet, sphere, type GravityField } from "../../../engine/physics3d";
import { ball } from "../kit/art";
import { dir, on, perpendicular } from "../kit/place";
import type { Planet } from "../kit/types";
import { SPRIG } from "../layout";

export const BLINK = { radius: 1.2, orbit: 11, watch: 30, speed: 0.12, unseen: 0.25, hop: Math.PI / 2, settle: 0.6, pull: 16 };
const NORMAL = dir(0.9, 0.25, 0.35);
const U = perpendicular(NORMAL);
const V = NORMAL.clone().cross(U).normalize();

export const blinkAt = (phase: number, out = new Vector3()) => out.copy(SPRIG.center).addScaledVector(U, Math.cos(phase) * BLINK.orbit).addScaledVector(V, Math.sin(phase) * BLINK.orbit);

const LIVE = blinkAt(0);

export const blink: Planet = {
  id: "blink",
  name: "Blink",
  region: "hidden",
  center: LIVE,
  size: BLINK.radius,
  build(b) {
    let phase = 0;
    let unseen = 0;
    let hops = 0;
    let stood = 0;
    const center = blinkAt(phase, LIVE);
    const body = b.body({ shape: sphere(BLINK.radius), kind: "kinematic", position: center.clone(), friction: 0.9, restitution: 0.05, grabbable: false, name: "blink" });
    const mesh: Mesh = ball(b.kit, new Vector3(), BLINK.radius, "paper", "moon", 51.5, 1);
    b.add(mesh);
    b.world.bind(body, mesh);
    const field = b.field(planet(center.clone(), BLINK.radius + 1, BLINK.pull, BLINK.radius + 3, "blink")) as Extract<GravityField, { kind: "point" }>;
    const up = new Vector3(0, 1, 0);
    const arrival = on(center, BLINK.radius, up.clone());
    b.arrival(arrival);
    const goal = on(center, BLINK.radius, up.clone());
    const piece = b.piece("blink", "Blink", goal);
    const q = new Quaternion();
    const next = new Vector3();
    const place = () => {
      field.center.copy(center);
      const away = center.clone().sub(SPRIG.center).normalize();
      arrival.at.copy(center).addScaledVector(away, BLINK.radius);
      arrival.up.copy(away);
      goal.at.copy(arrival.at);
      goal.up.copy(away);
    };
    place();
    b.step(({ h }) => {
      const on = b.character.grounded && b.character.ground?.body === body;
      stood = on ? stood + h : 0;
      if (stood > BLINK.settle) piece.done();
      unseen = !on && b.character.feet.distanceTo(center) < BLINK.watch && !b.sees(center) ? unseen + h : 0;
      if (unseen > BLINK.unseen) {
        hops++;
        phase += BLINK.hop + hash(hops, 3, 7) * Math.PI;
        unseen = 0;
        blinkAt(phase, center);
        body.teleport(center, q);
        b.note("blink:hop");
      } else {
        phase += BLINK.speed * h;
        blinkAt(phase, next);
        body.drive(next, q, h);
        center.copy(next);
      }
      place();
    });
    b.status(() => ({ blinkHops: hops, blinkPhase: Number(phase.toFixed(2)) }));
  },
};
