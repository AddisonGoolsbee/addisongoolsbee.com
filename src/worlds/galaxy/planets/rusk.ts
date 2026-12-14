import { BoxGeometry, ConeGeometry, IcosahedronGeometry, Matrix4, Mesh, Quaternion, Vector3 } from "three";
import { box, zone } from "../../../engine/physics3d";
import { color, faceted, paint, withOutline } from "../../../engine/style";
import { G, facing, globe, lift, rotateDir } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { GUST, HOOP, RUSK } from "../layout";
import { crumbs } from "./rusk-crumb";

export const CRUST = { top: 0.7, cell: 1.5, rise: 0.9, step: 1.9, stairs: 4 };
export const RUSK_DELAY = { teach: 0.9, path: 0.65 };
export const HONEY = { sink: 2, speed: 0.3, jump: 0.62, skin: 0.25 };
export const GLAZE = { lift: 3.4, thick: 0.6, width: 2.6, range: 1.6, segments: 3, span: 1.55 };
const BISCUIT = { tint: "#d9a05b", trim: "#f2cf8f", dots: "#8a5326", h: 0.9 };
const CRUMBLY = "#f0d7a4";

export function ruskRoute() {
  const c = RUSK.center;
  const r = RUSK.radius;
  const home = facing(c, HOOP.center, 0.4);
  const onward = facing(c, GUST.center, 0.4);
  const axis = onward.clone().cross(home).normalize();
  const dirAt = (phi: number) => rotateDir(home, axis, phi);
  const along = (phi: number) => axis.clone().cross(dirAt(phi)).normalize();
  const point = (phi: number, h: number, side = 0): Spot => {
    const rho = r + CRUST.top + h;
    const d = dirAt(phi);
    const u = side ? rotateDir(d, along(phi), side / rho) : d;
    return { at: c.clone().addScaledVector(u, rho), up: u };
  };
  const ground = CRUST.cell / (r + CRUST.top);
  const cell = (i: number, j = 0) => point(i * ground, 0, j * CRUST.cell);
  const stairs: { phi: number; h: number }[] = [];
  let phi = 14 * ground;
  for (let k = 0; k < CRUST.stairs; k++) {
    const h = 0.5 + k * CRUST.rise;
    if (k) phi += CRUST.step / (r + CRUST.top + h);
    stairs.push({ phi, h });
  }
  const high = 0.5 + CRUST.stairs * CRUST.rise;
  const rho = r + CRUST.top + high;
  const top = phi + (CRUST.cell / 2 + 0.4 + CRUST.cell) / rho;
  const ledge = (i: number, j = 0) => point(top + (i * CRUST.cell) / rho, high, j * CRUST.cell);
  const end = top + GLAZE.span;
  const summit = (i: number, j = 0) => point(end + (i * CRUST.cell) / rho, high, j * CRUST.cell);
  const under = rho + GLAZE.lift;
  const glaze = Array.from({ length: GLAZE.segments }, (_, k) => {
    const a = dirAt(top + (k / GLAZE.segments) * GLAZE.span).multiplyScalar(under).add(c);
    const b = dirAt(top + ((k + 1) / GLAZE.segments) * GLAZE.span).multiplyScalar(under).add(c);
    const x = b.clone().sub(a);
    const length = x.length() + 0.5;
    x.normalize();
    const y = a.clone().add(b).multiplyScalar(0.5).sub(c).normalize();
    const z = x.clone().cross(y);
    const center = a.clone().add(b).multiplyScalar(0.5).addScaledVector(y, GLAZE.thick / 2);
    return { center, length, quaternion: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)), up: y };
  });
  const underside = (phi: number): Spot => {
    const d = dirAt(phi);
    return { at: c.clone().addScaledVector(d, under), up: d.clone().negate() };
  };
  return { home, onward, axis, dirAt, along, point, cell, ground, stairs, high, top, ledge, end, summit, glaze, underside };
}

export const rusk: Planet = {
  id: "rusk",
  name: "Rusk",
  region: "hoop",
  center: RUSK.center,
  size: RUSK.radius,
  build(b) {
    const c = RUSK.center;
    const r = RUSK.radius;
    globe(b, { center: c, radius: r, tint: "#f6a91c", floor: "gold", seed: 11.1, range: 11 });
    const o = b.character.o;
    const base = { speed: o.speed, jump: o.jump };
    let sunk = 0;
    let stuck = false;
    const unstick = () => {
      stuck = false;
      o.speed = base.speed;
      o.jump = base.jump;
    };
    b.dispose(
      b.world.onStep((h) => {
        const ch = b.character;
        const deep = ch.grounded && ch.feet.distanceTo(c) < r + HONEY.skin;
        sunk = deep ? sunk + h : 0;
        if (deep === stuck) return;
        if (!deep) return unstick();
        stuck = true;
        o.speed = base.speed * HONEY.speed;
        o.jump = base.jump * HONEY.jump;
      }),
    );
    b.dispose(unstick);
    b.reset(() => {
      sunk = 0;
      unstick();
    });
    b.hazard({ kind: "honey", at: c.clone(), radius: r + 0.3, hit: () => sunk > HONEY.sink, looks: () => "deep, sticky honey" });

    const route = ruskRoute();
    const { cell, along, ground, stairs, top, ledge, summit, end } = route;
    const kit = crumbs(b, "rusk-crumb", 22);
    const plate = (s: Spot, phi: number) => kit.solid(s, along(phi), CRUST.cell - 0.02, CRUST.cell - 0.02, BISCUIT);
    const crumb = (s: Spot, phi: number, delay: number) => kit.crumb(s, along(phi), CRUST.cell - 0.02, CRUST.cell - 0.02, { tint: CRUMBLY, delay });

    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) plate(cell(i, j), i * ground);
    for (let i = 3; i <= 5; i++) for (let j = -1; j <= 1; j++) plate(cell(i, j), i * ground);
    for (const i of [7, 9, 11]) crumb(cell(i), i * ground, RUSK_DELAY.path);
    for (let i = 12; i <= 13; i++) for (let j = -1; j <= 1; j++) plate(cell(i, j), i * ground);
    for (const s of stairs) crumb(route.point(s.phi, s.h), s.phi, RUSK_DELAY.teach);
    for (let i = -1; i <= 0; i++) for (let j = -1; j <= 1; j++) plate(ledge(i, j), top);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) plate(summit(i, j), end);

    const glazeTint = color("gold");
    for (const g of route.glaze) {
      b.zone(zone.box(g.center, new Vector3(g.length / 2, GLAZE.thick / 2, GLAZE.width / 2), { g: G, range: GLAZE.range, round: GLAZE.thick / 2, quaternion: g.quaternion, priority: 2, name: "rusk-glaze" }));
      b.still(box(g.length, GLAZE.thick, GLAZE.width), g.center, g.quaternion, { name: "rusk-glaze" });
      const bar = withOutline(new Mesh(paint(faceted(new BoxGeometry(g.length, GLAZE.thick, GLAZE.width, 4, 1, 2)), BISCUIT.tint, 0.07, (p) => (p.y < -GLAZE.thick / 2 + 0.01 || Math.abs(p.z) > GLAZE.width / 2 - 0.01 ? glazeTint : null)), b.kit.lit));
      bar.position.copy(g.center);
      bar.quaternion.copy(g.quaternion);
      b.add(bar);
      for (let k = 0; k < 4; k++) {
        const drip = new Mesh(faceted(new ConeGeometry(0.08, 0.35 + (k % 2) * 0.2, 4)), b.kit.glow("#ffd77a"));
        drip.position.set((k / 3 - 0.5) * g.length * 0.8, -GLAZE.thick / 2 - 0.2, (k % 2 ? 1 : -1) * GLAZE.width * 0.42).applyQuaternion(g.quaternion).add(g.center);
        drip.quaternion.copy(g.quaternion).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI));
        b.add(drip);
      }
    }

    b.bloom({ id: "rusk-home", pad: cell(0), to: "hoop:rusk", tint: "berry" });
    b.arrival(b.spot("hoop", cell(-1, 1)));
    b.checkpoint(cell(4, 1));
    b.glint(lift(cell(2), 1.2));
    b.glint(lift(cell(9), 1.6));
    b.glint(lift(ledge(-1, 1), 0.2));
    b.checkpoint(ledge(-1, -1));
    b.glint(route.underside(top + GLAZE.span / 2));
    b.glint(route.underside(top + GLAZE.span * 0.85));
    b.beacon("rusk", "Rusk", summit(0, -1));
    b.bloom({ id: "rusk-on", pad: summit(1, 1), to: "gust:rusk", tint: "seafoam" });
    b.spot("gust", summit(1, 0));

    const bubbles: { mesh: Mesh; up: Vector3; phase: number }[] = [];
    const bead = new IcosahedronGeometry(0.16, 0);
    [2, 6, 8, 10, 15, 18, 22].forEach((i, k) => {
      const up = cell(i, k % 2 ? 1.2 : -1.2).up;
      const mesh = new Mesh(bead, b.kit.glow("#ffd77a"));
      b.add(mesh);
      bubbles.push({ mesh, up, phase: k * 0.37 });
    });
    b.frame((_dt, t) => {
      const calm = b.reduced ? 0.25 : 1;
      for (const s of bubbles) {
        const k = (t * 0.35 * calm + s.phase) % 1;
        s.mesh.position.copy(c).addScaledVector(s.up, r + 0.05 + 0.25 * k);
        s.mesh.scale.setScalar(0.4 + k);
      }
    });
    b.status(() => ({ ruskStuck: stuck, ruskSunk: Math.round(sunk * 10) / 10 }));
  },
};
