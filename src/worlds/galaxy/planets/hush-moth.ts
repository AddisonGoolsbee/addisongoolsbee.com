import { Vector3 } from "three";
import { perpendicular } from "../kit/place";

export type MothState = "rise" | "circle" | "travel" | "mark" | "swoop" | "seek" | "drink" | "leave" | "gone";

export const MOTH = {
  high: 6,
  dive: 3,
  low: 1,
  perch: 1.45,
  arc: (110 * Math.PI) / 180,
  rise: 1.1,
  circle: 1.6,
  settle: 1.5,
  speed: 9,
  mark: 1.5,
  swoop: 2,
  drink: 6.5,
  recover: 4,
  leave: 2.5,
  reach: 2.6,
  touch: 0.7,
  span: 1.2,
  hits: 3,
  calm: 0.65,
  passes: [1, 2, 1],
  seek: 2.4,
  sip: 9,
};

export interface MothOptions {
  center: Vector3;
  radius: number;
  flowers: Vector3[];
  home: Vector3;
  reduced: boolean;
  gone: boolean;
  moon: { dir: Vector3; alt: number };
}

const turn = (d: Vector3, axis: Vector3, angle: number, out: Vector3) => out.copy(d).applyAxisAngle(axis, angle);

const slerpDir = (a: Vector3, b: Vector3, s: number, out: Vector3) => {
  const angle = Math.acos(Math.min(1, Math.max(-1, a.dot(b))));
  if (angle < 1e-4) return out.copy(a);
  const axis = a.clone().cross(b);
  if (axis.lengthSq() < 1e-8) axis.copy(perpendicular(a));
  return turn(a, axis.normalize(), angle * s, out);
};

const ease = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

const toSegment = (p: Vector3, a: Vector3, b: Vector3) => {
  const ab = b.clone().sub(a);
  const k = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / Math.max(1e-9, ab.lengthSq())));
  return p.distanceTo(a.addScaledVector(ab, k));
};

export function createMoth(o: MothOptions) {
  const slow = o.reduced ? MOTH.calm : 1;
  const time = {
    rise: MOTH.rise / slow,
    circle: MOTH.circle / slow,
    mark: MOTH.mark / slow,
    swoop: MOTH.swoop / slow,
    drink: MOTH.drink / slow,
    sip: MOTH.sip / slow,
    seek: MOTH.seek / slow,
  };
  const MOON = o.flowers.length;
  const position = new Vector3();
  const heading = new Vector3();
  const right = new Vector3();
  const dir = o.home.clone().normalize();
  const from = new Vector3();
  const goal = new Vector3();
  const axis = new Vector3();
  const prev = new Vector3();
  const moved = new Vector3();
  const light = [...o.flowers.map(() => 1), 1];
  const bases = [...o.flowers, o.moon.dir].map((f, i) => o.center.clone().addScaledVector(f, o.radius + (i === MOON ? o.moon.alt : 0)));
  let state: MothState = "gone";
  let timer = 0;
  let leg = 1;
  let alt = MOTH.high;
  let hits = 0;
  let flower = -1;
  let progress = 0;
  let seen = 0;
  let left = MOTH.passes[0];
  let lifted = MOTH.perch;
  let start = MOTH.high;

  const place = () => {
    prev.copy(position);
    position.copy(o.center).addScaledVector(dir, o.radius + alt);
    const v = moved.subVectors(position, prev).projectOnPlane(dir);
    if (v.lengthSq() > 1e-8) heading.copy(v.normalize());
    else heading.projectOnPlane(dir).normalize();
    if (heading.lengthSq() < 0.5) heading.copy(perpendicular(dir));
    right.copy(heading).cross(dir).normalize();
  };

  const enter = (s: MothState) => {
    state = s;
    timer = 0;
    progress = 0;
    lifted = alt;
    start = alt;
    if (s === "seek") from.copy(dir);
    if (s !== "circle") return;
    axis.copy(dir).cross(heading);
    if (axis.lengthSq() < 1e-6) axis.copy(perpendicular(dir));
    axis.normalize();
  };

  const plan = (player: Vector3) => {
    const p = player.clone().sub(o.center).normalize();
    flower = flower < 0 || flower === MOON ? o.flowers.reduce((best, f, i) => (f.angleTo(p) < o.flowers[best].angleTo(p) ? i : best), 0) : (flower + 1) % o.flowers.length;
    const f = o.flowers[flower];
    const gap = p.angleTo(f);
    axis.copy(gap > 0.15 && gap < MOTH.arc ? p : dir).cross(f);
    if (axis.lengthSq() < 1e-6) axis.copy(perpendicular(f));
    axis.normalize();
    from.copy(dir);
    turn(f, axis, -MOTH.arc, goal);
    leg = Math.max(0.6, (from.angleTo(goal) * (o.radius + MOTH.high)) / (MOTH.speed * slow));
    enter("travel");
  };

  const pathDir = (u: number, out = new Vector3()) => turn(o.flowers[flower], axis, -MOTH.arc * (1 - u), out);

  const moonBase = () => bases[MOON].copy(o.center).addScaledVector(o.moon.dir, o.radius + o.moon.alt);

  const step = (h: number, player: Vector3, present: boolean) => {
    timer += h;
    moonBase();
    seen = present ? seen + h : 0;
    light.forEach((l, i) => {
      if (state === "drink" && i === flower) return;
      light[i] = Math.min(1, l + h / MOTH.recover);
    });
    if (state === "gone") return;
    if (state === "rise") {
      alt = lifted + (MOTH.high - lifted) * ease(timer / time.rise);
      if (timer >= time.rise) enter("circle");
    } else if (state === "circle") {
      turn(dir, axis, (h * MOTH.speed * slow * 0.6) / (o.radius + MOTH.high), dir);
      alt = MOTH.high;
      if (timer >= time.circle && seen >= MOTH.settle) plan(player);
    } else if (state === "travel") {
      slerpDir(from, goal, ease(timer / leg), dir);
      if (timer >= leg) enter("mark");
    } else if (state === "mark") {
      progress = Math.min(1, timer / time.mark);
      dir.copy(goal);
      alt = MOTH.high + (MOTH.dive - MOTH.high) * ease(progress);
      if (timer >= time.mark) enter("swoop");
    } else if (state === "swoop") {
      progress = Math.min(1, timer / time.swoop);
      pathDir(progress, dir);
      alt = progress < 0.25 ? MOTH.dive + (MOTH.low - MOTH.dive) * ease(progress / 0.25) : progress < 0.85 ? MOTH.low : MOTH.low + (MOTH.perch - MOTH.low) * ease((progress - 0.85) / 0.15);
      if (timer >= time.swoop) {
        left--;
        if (left > 0) enter("rise");
        else if (hits >= MOTH.hits - 1) {
          flower = MOON;
          enter("seek");
        } else enter("drink");
      }
    } else if (state === "seek") {
      const k = ease(timer / time.seek);
      slerpDir(from, o.moon.dir, k, dir);
      alt = start + (o.moon.alt + MOTH.perch - start) * k;
      if (timer >= time.seek) enter("drink");
    } else if (state === "drink") {
      const moon = flower === MOON;
      dir.copy(moon ? o.moon.dir : o.flowers[flower]);
      alt = MOTH.perch + (moon ? o.moon.alt : 0);
      light[flower] = Math.max(0, light[flower] - h / (moon ? time.sip : time.drink));
      progress = 1 - light[flower];
      if (light[flower] <= 0) {
        left = MOTH.passes[hits];
        enter("rise");
      }
    } else if (state === "leave") {
      alt = lifted + 45 * ease(timer / MOTH.leave);
      if (timer >= MOTH.leave) enter("gone");
    }
    place();
  };

  const pound = (point: Vector3) => {
    if (state !== "drink" || point.distanceTo(bases[flower]) > MOTH.reach) return false;
    hits++;
    light[flower] = 1;
    left = MOTH.passes[Math.min(hits, MOTH.hits - 1)];
    enter(hits >= MOTH.hits ? "leave" : "rise");
    return true;
  };

  const touches = (feet: Vector3, up: Vector3) => {
    if (state !== "swoop") return false;
    const head = feet.clone().addScaledVector(up, 1.45);
    const foot = feet.clone().addScaledVector(up, 0.3);
    for (let i = -2; i <= 2; i++) {
      const p = position.clone().addScaledVector(right, (i / 2) * MOTH.span);
      if (toSegment(p, foot.clone(), head) < MOTH.touch + (i === 0 ? 0.2 : 0)) return true;
    }
    return false;
  };

  const reset = () => {
    if (state === "gone" || state === "leave") return;
    flower = -1;
    dir.copy(o.home).normalize();
    alt = MOTH.high;
    left = MOTH.passes[hits];
    light.fill(1);
    enter("circle");
    timer = -1.5;
    place();
  };

  place();
  if (!o.gone) enter("circle");
  return {
    position,
    heading,
    right,
    light,
    bases,
    step,
    pound,
    touches,
    reset,
    pathDir,
    get state() {
      return state;
    },
    get hits() {
      return hits;
    },
    get flower() {
      return flower;
    },
    get onMoon() {
      return flower === MOON && (state === "drink" || state === "seek");
    },
    get left() {
      return left;
    },
    get progress() {
      return progress;
    },
    get altitude() {
      return alt;
    },
    get up() {
      return dir;
    },
  };
}

export type Moth = ReturnType<typeof createMoth>;
