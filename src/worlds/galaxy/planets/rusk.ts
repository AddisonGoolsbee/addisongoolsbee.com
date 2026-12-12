import { IcosahedronGeometry, Mesh, type Vector3 } from "three";
import { facing, globe, lift, rotateDir } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { GUST, HOOP, RUSK } from "../layout";
import { crumbs } from "./rusk-crumb";

export const CRUST = { top: 0.7, cell: 1.5, rise: 1, step: 1.9, high: 5.5 };
export const RUSK_DELAY = { teach: 0.9, path: 0.65 };
export const HONEY = 0.6;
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
  let phi = 11 * ground;
  for (let k = 0; k < 5; k++) {
    const h = 0.5 + k * CRUST.rise;
    if (k) phi += CRUST.step / (r + CRUST.top + h);
    stairs.push({ phi, h });
  }
  const high = r + CRUST.top + CRUST.high;
  const top = phi + (CRUST.cell / 2 + 0.4 + CRUST.cell * 1.5) / high;
  const summit = (i: number, j = 0) => point(top + (i * CRUST.cell) / high, CRUST.high, j * CRUST.cell);
  return { home, onward, axis, dirAt, along, point, cell, ground, stairs, top, summit };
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
    globe(b, { center: c, radius: r, tint: "#f6a91c", floor: "gold", seed: 11.1, hold: 8, range: 12.5 });
    let stuck = 0;
    b.dispose(b.world.onStep((h) => (stuck = b.character.feet.distanceTo(c) < r + 0.3 ? stuck + h : 0)));
    b.hazard({ kind: "honey", at: c.clone(), radius: r + 0.3, hit: () => stuck > HONEY });
    const route = ruskRoute();
    const { cell, along, ground, stairs, top, summit } = route;
    const kit = crumbs(b, "rusk-crumb", 20);
    const plate = (s: Spot, phi: number) => kit.solid(s, along(phi), CRUST.cell - 0.02, CRUST.cell - 0.02, BISCUIT);
    const crumb = (s: Spot, phi: number, delay: number) => kit.crumb(s, along(phi), CRUST.cell - 0.02, CRUST.cell - 0.02, { tint: CRUMBLY, delay });

    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) plate(cell(i, j), i * ground);
    for (let i = 5; i <= 7; i++) for (let j = -1; j <= 1; j++) plate(cell(i, j), i * ground);
    for (let j = -1; j <= 1; j++) plate(cell(-3, j), -3 * ground);
    for (let i = 2; i <= 4; i++) crumb(cell(i), i * ground, RUSK_DELAY.teach);
    crumb(cell(6, 2), 6 * ground, RUSK_DELAY.teach);
    for (const i of [8, 9]) crumb(cell(i), i * ground, RUSK_DELAY.path);
    for (const s of stairs) crumb(route.point(s.phi, s.h), s.phi, RUSK_DELAY.path);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) plate(summit(i, j), top);

    b.bloom({ id: "rusk-home", pad: cell(0), to: "hoop:rusk", tint: "berry" });
    b.arrival(b.spot("hoop", cell(-1, 1)));
    b.checkpoint(cell(6));
    b.glint(cell(3));
    b.glint(cell(6, 2));
    b.glint(lift(cell(10), 2.4));
    const side = stairs[3];
    b.glint(lift(route.point(side.phi, side.h, 1.5), 1));
    b.glint(lift(summit(-1, 0), 2));
    b.beacon("rusk", "Rusk", summit(0, -1));
    b.bloom({ id: "rusk-on", pad: summit(1, 1), to: "gust:rusk", tint: "seafoam" });
    b.spot("gust", summit(1, 0));

    const bubbles: { mesh: Mesh; up: Vector3; phase: number }[] = [];
    const bead = new IcosahedronGeometry(0.16, 0);
    [2, 3, 4, 8, 9, 10, 12].forEach((i, k) => {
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
  },
};
