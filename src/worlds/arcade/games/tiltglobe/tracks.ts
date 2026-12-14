import { beam, Builder, build, cage, flat, gutter, rods, type Prof, type Track } from "./track";

const D = Math.PI / 180;
const CORNER = -90 * D;

function pebble(): Track {
  const b = new Builder([-2.6, 3.4, 2.6], [0, 0, -1]);
  b.use(gutter(1.4)).cup(2.4, 0.2);
  b.line(2.0, 0.25).arc(CORNER, 1.8, 0.25);
  b.cup();
  b.use(flat(1.3)).line(1.0, 0.15).arc(CORNER, 1.6, 0.3).line(1.0, 0.2);
  b.saw(3.0, 1.2);
  b.use(gutter(1.4)).arc(CORNER, 1.4, 0.25);
  b.cup();
  b.line(0.8, 0.1).drop(1.3, 0.6);
  b.use(gutter(1.6)).cup(2.6, 0.25);
  b.use(flat(1.3)).arc(CORNER, 1.5, 0.3).use(gutter(1.4)).line(1.2, 0.2);
  b.arc(-270 * D, 1.6, 1.1).gate();
  b.use(flat(1.3)).arc(-270 * D, 1.6, 1.1);
  b.use(gutter(1.4)).cup(2.2, 0.22);
  b.use(beam(1.0)).arc(90 * D, 1.4, 0.2);
  b.finish();
  return build(b, "pebble", "Pebble Run", 7);
}

type Side = (b: Builder) => void;

function lap(b: Builder, sides: Side[], rc: number, corners: number[], profs: (Prof | null)[] = []) {
  sides.forEach((side, i) => {
    side(b);
    if (i < corners.length) {
      const prof = profs[i];
      if (prof) b.use(prof);
      b.arc(CORNER, rc, corners[i]);
    }
  });
}

function lantern(): Track {
  const b = new Builder([-2.2, 3.6, -3.4], [1, 0, 0]);
  const g = gutter(1.4);
  lap(
    b,
    [
      (b) => b.use(g).cup(2.4, 0.2, true).line(2.0, 0.3),
      (b) => b.use(g).line(0.6).saw(3.0, 1.2).line(0.7),
      (b) => b.use(g).cup().line(2.0, 0.3),
      (b) => b.use(rods(true)).line(4.4, 0.3),
    ],
    1.2,
    [0.2, 0.25, 0.25, 0.2],
    [g, g, g, g],
  );
  lap(
    b,
    [
      (b) => b.use(g).cup().use(flat(1.2)).line(2.0, 0.2),
      (b) => b.use(flat(1.2)).line(1.6, 0.1).drop(0.9, 0.5).use(gutter(1.6)).cup().use(g).line(0.9, 0.1),
      (b) => b.use(beam(1.0)).line(4.4, 0.2),
      (b) => b.use(g).cup(2.2).line(0.3),
    ],
    1.2,
    [0.2, 0.2, 0.2],
    [flat(1.2), g, g],
  );
  b.use(g).arc(CORNER, 1.0, 0.1);
  b.use(rods(true)).line(2.4, 0.2);
  b.flip(1.0);
  const inner: Prof[] = [cage(), rods(true), rods(true), cage()];
  inner.forEach((prof, i) => {
    b.use(prof).arc(-180 * D, 1.3, 0.7);
    if (i < inner.length - 1) b.gate();
  });
  b.use(rods(true)).line(0.4);
  b.finish();
  return build(b, "lantern", "Lantern Loop", 7.5);
}

function longway(): Track {
  const b = new Builder([-2.7, 4.6, -4.0], [1, 0, 0]);
  const g = gutter(1.4);
  const rc = 1.3;
  lap(
    b,
    [
      (b) => b.use(g).cup(2.4, 0.2).line(3.0, 0.3),
      (b) => b.use(g).cup().use(beam(0.8)).line(3.0, 0.2),
      (b) => b.use(g).line(0.6).saw(3.0, 1.2).line(1.7, 0.2),
      (b) => b.use(g).cup().use(rods(true)).line(3.0, 0.3),
    ],
    rc,
    [0.15, 0.15, 0.2, 0.2],
    [g, g, g, g],
  );
  lap(
    b,
    [
      (b) => b.use(g).cup().use(flat(1.0)).line(1.6, 0.1).drop(0.8, 0.4).use(gutter(1.6)).line(1.8),
      (b) => b.use(g).cup().use(beam(0.7)).line(3.0, 0.2),
      (b) => b.use(g).line(0.2).saw(2.5, 1.1).saw(2.5, 1.1),
      (b) => b.use(g).cup().use(rods(false)).line(3.0, 0.2),
    ],
    rc,
    [0.15, 0.2, 0.2, 0.2],
    [g, g, g, g],
  );
  lap(
    b,
    [
      (b) => b.use(g).cup().use(flat(0.9)).line(3.0, 0.2),
      (b) => b.use(g).cup().use(gutter(1.1)).line(1.0).drop(1.0, 0.4).use(g).line(2.4),
      (b) => b.use(g).cup().use(beam(0.7)).line(3.0, 0.2),
      (b) => b.use(g).cup().line(0.4),
    ],
    rc,
    [0.25, 0.15, 0.15],
    [flat(0.9), g, g],
  );
  b.use(g).arc(CORNER, rc, 0.1);
  b.use(rods(true)).line(2.7, 0.2);
  b.flip(1.0);
  const inner: Prof[] = [cage(), rods(true), gutter(1.0), rods(true), flat(0.9), rods(false)];
  inner.forEach((prof, i) => {
    b.use(prof).arc(-180 * D, 1.4, 0.7);
    if (i < inner.length - 1) b.gate();
  });
  b.use(rods(true)).line(0.4);
  b.finish();
  return build(b, "longway", "Long Way Down", 8.5);
}

let built: Track[] | null = null;

export function tracks(): Track[] {
  built ??= [pebble(), lantern(), longway()];
  return built;
}
