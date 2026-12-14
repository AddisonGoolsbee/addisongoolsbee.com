import { Box3, IcosahedronGeometry, Mesh, OctahedronGeometry, Vector3 } from "three";
import { box, zone } from "../../../engine/physics3d";
import { faceted, paint, withOutline } from "../../../engine/style";
import { Y, halo, orient } from "../kit/art";
import { G, beside, facing, globe, lift, mix, on, toward } from "../kit/place";
import { WARPS, warp } from "./warp";
import type { Planet, Spot } from "../kit/types";
import { GUST, RUSK, WICK } from "../layout";
import { crumbs } from "./rusk-crumb";
import { blow, breath, inhale, streamer, tuft, wave, wind, type Flag } from "./gust-wind";

export const VANE = { low: -11, high: -15, delay: 0.55, puff: 5, launch: 15 };
export const WIND = { a: 6, c: 8, d: 7, lift: 10.5, calm: 0.75 };
const OUT = new Vector3(-1, 0, 0);
const DECK = { tint: "#5d6ca8", trim: "#a8f0dd", dots: "#303f6f" };

export const deck = (x: number, z: number, h: number): Spot => ({ at: GUST.center.clone().add(new Vector3(x, h, z)), up: Y.clone() });

const area = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) => {
  const c = GUST.center;
  return new Box3(new Vector3(c.x + x0, c.y + y0, c.z + z0), new Vector3(c.x + x1, c.y + y1, c.z + z1));
};

const L = VANE.low;
const H = VANE.high;
export const COURSE = {
  start: deck(L, -13, 0),
  bridge: [-10.6, -6.6].map((z) => deck(L, z, 0)),
  tiles: [-3.6, -0.6, 2.4].map((z) => deck(L, z, 0)),
  rest: deck(L, 6.6, 0),
  vent: deck(L, 7.4, 0),
  ledge: deck(-13, 10.6, 6),
  runway: [8.4, 7.0, 5.6].map((z) => deck(H, z, 6)),
  landing: deck(H, -3.3, 1),
  bellows: deck(H, -4.1, 1.3),
  summit: deck(H, -7.2, 8),
};

export const ZONES = {
  a: area(-13, -9, -10.2, 3.6, -3, 2.6),
  lift: area(-12.2, -9.8, 6.8, 9, -0.5, 8),
  c: area(-17, -12.8, -1.6, 4.9, 0, 8),
  d: area(-16, -14, -4.9, -3.3, 1.6, 9.5),
};

export const gust: Planet = {
  id: "gust",
  name: "Gust",
  region: "hoop",
  center: GUST.center,
  size: GUST.radius,
  build(b) {
    const g = GUST.center;
    const r = GUST.radius;
    const ball = globe(b, { center: g, radius: r, tint: "seafoam", floor: "moonlit", seed: 12.2, range: 4 }).mesh;
    const still = new Vector3(0, -G, 0);
    b.zone(zone.plane(still, area(-18.5, -6.5, -16.5, 14.5, -3, 13).expandByScalar(0.15), { priority: 1, name: "gust-course" }));
    const calm = b.reduced ? WIND.calm : 1;
    const zones = [wind(b, ZONES.a, still, OUT, WIND.a * calm), wind(b, ZONES.lift, still, Y, WIND.lift), wind(b, ZONES.c, still, OUT, WIND.c * calm), wind(b, ZONES.d, still, OUT, WIND.d * calm)];

    const kit = crumbs(b, "gust-crumb", 28);
    const east = new Vector3(1, 0, 0);
    const perch = (s: Spot, w: number, d: number) => kit.solid(s, east, w, d, { ...DECK, h: 0.6 });
    perch(COURSE.start, 3, 3);
    perch(deck(L, -8.6, 0), 2, 5);
    perch(COURSE.rest, 3, 3);
    perch(COURSE.ledge, 7, 3);
    perch(COURSE.landing, 3.4, 3.4);
    perch(COURSE.summit, 3, 3);
    COURSE.tiles.forEach((s, i) => (i === 1 ? perch(s, 1.6, 1.6) : kit.crumb(s, east, 1.4, 1.4, { tint: "paper-dim", delay: VANE.delay })));
    for (const s of COURSE.runway) kit.crumb(s, east, 1.4, 1.4, { tint: "paper-dim", delay: VANE.delay });

    const bellowsAt = COURSE.bellows;
    const bellows = b.still(box(1.4, 0.3, 1.4), bellowsAt.at.clone().addScaledVector(Y, -0.15), undefined, { name: "gust-bellows" });
    const cushion = withOutline(new Mesh(paint(faceted(new IcosahedronGeometry(0.8, 1).scale(1, 0.3, 1)), "plum", 0.1), b.kit.lit));
    orient(cushion, bellowsAt, -0.2);
    b.add(cushion);
    let squash = 0;
    b.dispose(
      b.moves.on((e) => {
        if (e.kind !== "land" || b.character.ground?.body !== bellows) return;
        squash = 0.5;
        b.moves.boost(b.character.up.clone().multiplyScalar(VANE.puff), 0.1);
      }),
    );
    b.pound((point) => {
      if (point.distanceTo(bellowsAt.at) > 0.95) return;
      squash = 1;
      b.moves.boost(b.character.up.clone().multiplyScalar(VANE.launch), 0.2);
    });

    const home = facing(g, RUSK.center, 0.4);
    b.bloom({ id: "gust-home", pad: on(g, r, home), to: "rusk:gust", tint: "gold", time: 2.6 });
    b.arrival(b.spot("rusk", beside(g, r, home, -1.9)));
    const out = facing(g, WICK.center, 0.4);
    b.bloom({ id: "gust-wick", pad: on(g, r, out), to: "wick:gust", tint: "seafoam" });
    const vane = facing(g, COURSE.start.at, 0.6);
    b.bloom({ id: "gust-vane", pad: on(g, r, vane), to: "gust:vane", tint: "crystal" });
    b.spot("back", beside(g, r, vane, 1.6));
    b.spot("vane", deck(L + 0.8, -13.4, 0));
    b.bloom({ id: "gust-off", pad: deck(L - 0.9, -13.9, 0), to: "gust:back", tint: "seafoam" });
    b.spot("top", on(g, r, mix([Y, 1], [toward(g, COURSE.summit.at), 0.35])));

    warp(b, WARPS.gust);
    b.checkpoint(deck(L, -12.2, 0));
    b.checkpoint(deck(L, 6, 0));
    b.checkpoint(deck(L, 10.6, 6));
    b.checkpoint(deck(H, -2.2, 1));
    b.beacon("gust", "Gust", deck(H - 0.8, -6.6, 8), { mastery: true });
    b.bloom({ id: "gust-down", pad: deck(H + 0.8, -7.8, 8), to: "gust:top", tint: "moonlit" });

    b.glint(deck(L - 0.6, -8.6, 0.9));
    b.glint(deck(L, -2.1, 1.7));
    b.glint(deck(L, 7.9, 7.4));
    b.glint(deck(H, 1.6, 6));
    b.glint(deck(H, -4.1, 8.6));
    b.glint(lift(COURSE.summit, 2.2));

    const vent = halo("seafoam", 0.62, 0.7);
    vent.rotation.x = Math.PI / 2;
    vent.position.copy(COURSE.vent.at).addScaledVector(Y, 0.04);
    b.add(vent);
    const grate = withOutline(new Mesh(paint(faceted(new IcosahedronGeometry(0.55, 0).scale(1, 0.12, 1)), "ink", 0.05), b.kit.lit));
    orient(grate, COURSE.vent, 0.02);
    b.add(grate);

    const flags: Flag[] = [];
    const sag = (d: Vector3) => d.clone().multiplyScalar(0.25).add(new Vector3(0, -1, 0));
    const pole = (x: number, zz: number, h: number, dir: Vector3, tint: string, seed: number) => flags.push(streamer(b, deck(x, zz, h).at, Y, sag(dir), dir.clone().addScaledVector(Y, -0.15), tint, seed));
    pole(L - 1.3, -11.7, 0, OUT, "gold", 1);
    pole(L + 1.3, -11.7, 0, OUT, "gold", 2);
    pole(L - 1.3, 5.3, 0, OUT, "gold", 3);
    pole(L + 1.3, 5.3, 0, OUT, "gold", 4);
    pole(-16.3, 9.4, 6, OUT, "berry", 5);
    pole(H - 1.5, -1.8, 1, OUT, "berry", 6);
    pole(H + 1.5, -1.8, 1, OUT, "berry", 7);
    pole(H - 1.5, -4.8, 1, OUT, "plum", 8);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const rim = new Vector3(Math.cos(a), 0, Math.sin(a));
      const base = COURSE.vent.at.clone().addScaledVector(rim, 0.62);
      flags.push(streamer(b, base, Y, rim.clone().addScaledVector(Y, -0.2), Y.clone().addScaledVector(rim, 0.15), "crystal", 9 + i, 0.15));
    }
    const grass = (s: Spot, lean: Vector3, seed: number) => flags.push(tuft(b, s.at, s.up, lean, seed));
    grass(deck(L + 0.9, -13.8, 0), OUT, 1);
    grass(deck(L - 0.8, 7.3, 0), OUT, 2);
    grass(deck(-10.4, 11.6, 6), OUT, 3);
    grass(deck(H + 1.1, -4.6, 1), OUT, 4);
    const sphereFlags: Flag[] = [];
    for (let i = 0; i < 9; i++) {
      const d = mix([new Vector3(Math.cos(i * 2.4), 0.2 + (i % 3) * 0.35, Math.sin(i * 2.4)), 1]);
      sphereFlags.push(tuft(b, on(g, r, d).at, d, Y.clone().cross(d), i));
    }

    const moteGeo = new OctahedronGeometry(0.07, 0);
    const motes: Mesh[] = [];
    for (let i = 0; i < (b.reduced ? 3 : 7); i++) {
      const m = new Mesh(moteGeo, b.kit.glow("starlight"));
      b.add(m);
      motes.push(m);
    }

    let now = 0;
    b.step(({ t }) => {
      now = t;
      blow(zones, breath(t, b.reduced));
    });
    const drift = new Vector3();
    b.frame((dt, t) => {
      const k = breath(t, b.reduced);
      wave(flags, k, t, b.reduced);
      wave(sphereFlags, k * 0.6, t, b.reduced);
      const pulse = b.reduced ? 0.3 : 1;
      ball.scale.setScalar(1 + pulse * (0.03 * k - 0.025 * inhale(t, b.reduced)));
      squash = Math.max(0, squash - dt * 3);
      cushion.scale.set(1 + 0.25 * squash, 1 - 0.5 * squash, 1 + 0.25 * squash);
      motes.forEach((m, i) => {
        const u = (t * (0.4 + k * (b.reduced ? 0.3 : 0.9)) + i / motes.length) % 1;
        const a = i * 2.1 + t * 0.5 * pulse;
        m.position.copy(COURSE.vent.at).add(drift.set(Math.cos(a) * 0.45, u * 7.5, Math.sin(a) * 0.45));
        m.visible = k > 0.05;
      });
    });
    b.status(() => ({ gustBreath: Math.round(breath(now, b.reduced) * 100) / 100 }));
  },
};
