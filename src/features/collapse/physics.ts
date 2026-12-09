import Matter from "matter-js";
import { centroid, planFall, riseDelays, shardCount, shatter, type Box, type PieceKind } from "./layout";
import { TILES, frame, hide, overlay, scanPage, shardFrame, transformAt, type Found } from "./pieces";
import { createSound } from "./sound";
import { Sparks } from "./sparks";
import { settled, springStep, type Spring } from "./spring";
import type { Collapse, CollapseOptions, Gravity } from "./types";

const { Bodies, Body, Bounds, Collision, Composite, Constraint, Engine, Events, Sleeping, Vector } = Matter;

const STEP = 1000 / 60;
const G = 1.35;
const WALL = 1;
const CARD = 2;
const PIECE = 4;
const MOON = 8;
const THICK = 800;
const TAU = Math.PI * 2;

const DIRS: Record<string, [number, number, Gravity]> = {
  ArrowDown: [0, 1, "down"],
  ArrowUp: [0, -1, "up"],
  ArrowLeft: [-1, 0, "left"],
  ArrowRight: [1, 0, "right"],
};

interface Flight {
  x: Spring;
  y: Spring;
  a: Spring;
  s: Spring;
  tx: number;
  ty: number;
  ta: number;
  ts: number;
  omega: number;
  zeta: number;
}

interface Piece {
  kind: PieceKind;
  homeKey: string;
  start: Box;
  wrap: HTMLElement;
  body: Matter.Body;
  ox: number;
  oy: number;
  width: number;
  delay: number;
  live: boolean;
  ghost: boolean;
  gone: boolean;
  target: { x: number; y: number; s: number } | null;
  launchAt: number;
  flight: Flight | null;
  done: boolean;
}

interface Drag {
  piece: Piece;
  c: Matter.Constraint;
  trail: { x: number; y: number; t: number }[];
}

const cardOptions = (): Matter.IChamferableBodyDefinition => ({
  restitution: 0.12,
  friction: 0.5,
  frictionStatic: 0.7,
  frictionAir: 0.012,
  density: 0.0004,
  collisionFilter: { category: CARD, mask: WALL | PIECE | MOON },
});

function makeBody(f: Found) {
  const [gw, gh] = f.tile ? TILES[f.tile].grow : [0, 0];
  const w = Math.max(f.box.width + gw, 8);
  const h = Math.max(f.box.height + gh, 8);
  const radius = Math.min(f.radius, w / 2 - 0.5, h / 2 - 0.5);
  const x = f.box.left + f.box.width / 2;
  const y = f.box.top + f.box.height / 2;
  if (f.kind === "card") return Bodies.rectangle(x, y, w, h, { ...cardOptions(), density: 0.00016, chamfer: { radius } });
  return Bodies.rectangle(x, y, w, h, {
    chamfer: radius >= 1 ? { radius } : undefined,
    restitution: 0.26,
    friction: 0.5,
    frictionStatic: 0.7,
    frictionAir: 0.012,
    density: 0.0016,
    collisionFilter: { category: PIECE, mask: WALL | PIECE | MOON },
  });
}

export function createCollapse(o: CollapseOptions): Collapse {
  const scan = scanPage()!;
  const random = Math.random;
  const coarse = matchMedia("(pointer: coarse)").matches;
  const { root, layer } = overlay();
  let impacts = 0;
  let shownImpacts = -1;
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 w-full h-full";
  root.append(canvas);
  const ctx = canvas.getContext("2d")!;
  const hint = document.createElement("p");
  hint.className =
    "absolute left-1/2 top-[150px] -translate-x-1/2 w-max max-w-[86vw] text-center font-display text-sm sm:text-base text-starlight/80 tracking-wide opacity-0 transition-opacity duration-700";
  hint.textContent = coarse
    ? "fling the pieces · tilt your phone · pull the cord to rebuild"
    : "grab and throw the pieces · arrow keys steer gravity · pull the cord to rebuild";
  root.append(hint);

  const sound = createSound();
  const sparks = new Sparks(random);
  const engine = Engine.create({ enableSleeping: true, positionIterations: 8, velocityIterations: 6 });
  engine.gravity.y = G;
  const world = engine.world;

  let vw = innerWidth;
  let vh = innerHeight;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  let walls: Matter.Body[] = [];
  let moon: Matter.Body | null = null;

  const pieces: Piece[] = scan.found.map((found) => ({
    kind: found.kind,
    homeKey: found.key,
    start: found.box,
    wrap: frame(found),
    body: makeBody(found),
    ox: found.box.width / 2,
    oy: found.box.height / 2,
    width: found.box.width,
    delay: 0,
    live: false,
    ghost: found.kind !== "card",
    gone: false,
    target: null,
    launchAt: 0,
    flight: null,
    done: false,
  }));
  const plan = planFall(
    pieces.map((p) => ({ kind: p.kind, box: p.start })),
    scan.card,
    random,
  );
  pieces.forEach((p, i) => (p.delay = plan.delays[i]));
  const cardFound = scan.found.find((f) => f.kind === "card")!;
  const card = pieces.find((p) => p.kind === "card")!;
  layer.append(card.wrap, ...pieces.filter((p) => p !== card).map((p) => p.wrap));

  const draw = (p: Piece, x: number, y: number, angle: number, scale = 1) => {
    p.wrap.style.transform = transformAt(x, y, p.ox, p.oy, angle, scale);
  };
  const rest = (p: Piece) => ({ x: p.start.left + p.ox, y: p.start.top + p.oy });
  for (const p of pieces) {
    const r = rest(p);
    draw(p, r.x, r.y, 0);
  }
  const restore = hide(scan.originals);

  const cardW = cardFound.box.width;
  const cardH = cardFound.box.height;
  const pins = [-1, 1].map((side) => {
    const dx = side * (cardW / 2 - 18);
    const dy = -cardH / 2 + 10;
    return Constraint.create({
      bodyB: card.body,
      pointB: { x: dx, y: dy },
      pointA: { x: card.body.position.x + dx, y: card.body.position.y + dy },
      stiffness: 1,
      length: 0,
    });
  });
  const pinned = [true, true];
  Composite.add(world, [card.body, ...pins]);
  card.live = true;
  let shards: Matter.Body[] = [];
  let crash: Matter.Vector | null = null;

  const sizeCanvas = () => {
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
  };

  const buildWalls = () => {
    Composite.remove(world, walls);
    const opts = { isStatic: true, friction: 0.7, restitution: 0.1, collisionFilter: { category: WALL } };
    walls = [
      Bodies.rectangle(vw / 2, vh + THICK / 2, vw + THICK * 2, THICK, opts),
      Bodies.rectangle(vw / 2, -THICK / 2, vw + THICK * 2, THICK, opts),
      Bodies.rectangle(-THICK / 2, vh / 2, THICK, vh + THICK * 2, opts),
      Bodies.rectangle(vw + THICK / 2, vh / 2, THICK, vh + THICK * 2, opts),
    ];
    Composite.add(world, walls);
  };

  const buildMoon = () => {
    if (moon) Composite.remove(world, moon);
    moon = null;
    const r = document.querySelector('[data-testid="moon"]')?.getBoundingClientRect();
    if (!r || r.width < 8) return;
    moon = Bodies.circle(r.left + r.width / 2, r.top + r.height / 2, (r.width * 0.8) / 3.4, {
      isStatic: true,
      restitution: 0.7,
      collisionFilter: { category: MOON },
    });
    Composite.add(world, moon);
  };

  sizeCanvas();
  buildWalls();
  buildMoon();

  const loose = () => pieces.filter((p) => p.live && !p.gone && !p.flight);
  const wakeAll = () => loose().forEach((p) => Sleeping.set(p.body, false));

  let tgx = 0;
  let tgy = 1;
  let floating = false;
  let tilting = false;
  let rising = false;

  const setGravity = (x: number, y: number, name: Gravity) => {
    tgx = x;
    tgy = y;
    floating = name === "zero";
    engine.enableSleeping = !floating;
    for (const p of pieces) p.body.frictionAir = floating ? 0.003 : 0.012;
    wakeAll();
    o.onGravity(name);
  };

  const popPin = (i: number, kick: number) => {
    if (!pinned[i]) return;
    pinned[i] = false;
    Composite.remove(world, pins[i]);
    const at = Vector.add(card.body.position, pins[i].pointB);
    sparks.burst(at.x, at.y, 0, -1, 9);
    sound.ping();
    Body.setAngularVelocity(card.body, card.body.angularVelocity + kick);
    if (i === 1) for (const t of layer.querySelectorAll<HTMLElement>("[data-tile]")) t.style.opacity = "1";
  };

  const release = (p: Piece) => {
    if (p.live) return;
    p.live = true;
    Composite.add(world, p.body);
    const top = p.kind === "top";
    Body.setVelocity(p.body, {
      x: (random() - 0.5) * (top ? 4 : 5),
      y: top ? -2.5 - random() * 2.5 : -1.5 + random() * 2.5,
    });
    Body.setAngularVelocity(p.body, (random() - 0.5) * (top ? 0.14 : 0.2));
  };

  const drags = new Map<number, Drag>();
  let z = 1;
  let hintState: "waiting" | "shown" | "gone" = "waiting";
  const dismissHint = () => {
    hintState = "gone";
    hint.style.opacity = "0";
  };

  const dropDrag = (id: number) => {
    const d = drags.get(id);
    if (!d) return null;
    drags.delete(id);
    Composite.remove(world, d.c);
    d.piece.wrap.style.cursor = rising ? "" : "grab";
    return d;
  };

  const endDrag = (e: PointerEvent, toss: boolean) => {
    const d = dropDrag(e.pointerId);
    if (!d || !toss || d.piece.gone) return;
    const first = d.trail[0];
    const last = d.trail[d.trail.length - 1];
    const span = last.t - first.t;
    if (span <= 0) return;
    const b = d.piece.body;
    const vx = ((last.x - first.x) / span) * STEP;
    const vy = ((last.y - first.y) / span) * STEP;
    const k = Math.min(1, 42 / (Math.hypot(vx, vy) || 1));
    Body.setVelocity(b, { x: b.velocity.x * 0.4 + vx * 0.6 * k, y: b.velocity.y * 0.4 + vy * 0.6 * k });
  };

  const bind = (p: Piece) => {
    const w = p.wrap;
    Object.assign(w.style, { pointerEvents: "auto", touchAction: "none", cursor: "grab" });
    w.addEventListener("pointerdown", (e) => {
      if (rising || p.gone) return;
      e.preventDefault();
      w.setPointerCapture(e.pointerId);
      release(p);
      if (p === card) {
        popPin(1, 0);
        popPin(0, 0);
      }
      const b = p.body;
      Sleeping.set(b, false);
      const c = Constraint.create({
        pointA: { x: e.clientX, y: e.clientY },
        bodyB: b,
        pointB: { x: e.clientX - b.position.x, y: e.clientY - b.position.y },
        stiffness: 0.2,
        damping: 0.1,
        length: 0,
      });
      Composite.add(world, c);
      drags.set(e.pointerId, { piece: p, c, trail: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] });
      if (p.kind !== "card") w.style.zIndex = String(++z);
      w.style.cursor = "grabbing";
      dismissHint();
    });
    w.addEventListener("pointermove", (e) => {
      const d = drags.get(e.pointerId);
      if (!d) return;
      d.c.pointA = { x: e.clientX, y: e.clientY };
      d.trail.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
      while (d.trail.length > 2 && e.timeStamp - d.trail[0].t > 90) d.trail.shift();
      Sleeping.set(d.piece.body, false);
    });
    w.addEventListener("pointerup", (e) => endDrag(e, true));
    w.addEventListener("pointercancel", (e) => endDrag(e, false));
  };
  pieces.forEach(bind);

  const breakCard = (impact: Matter.Vector) => {
    const b = card.body;
    for (const [id, d] of drags) if (d.piece === card) dropDrag(id);
    Composite.remove(world, b);
    card.gone = true;
    card.wrap.remove();
    const polys = shatter(cardW, cardH, shardCount(cardW, cardH), random);
    const made: Piece[] = polys.map((poly) => {
      const [cx, cy] = centroid(poly);
      const offset = Vector.rotate({ x: cx - cardW / 2, y: cy - cardH / 2 }, b.angle);
      const pos = Vector.add(b.position, offset);
      const body = Bodies.fromVertices(pos.x, pos.y, [poly.map(([x, y]) => ({ x: x - cx, y: y - cy }))], cardOptions());
      Body.setPosition(body, pos);
      Body.setAngle(body, b.angle);
      const away = Vector.normalise(Vector.sub(pos, impact));
      const push = 1.2 + random() * 2.6;
      Body.setVelocity(body, {
        x: b.velocity.x - b.angularVelocity * offset.y + away.x * push,
        y: b.velocity.y + b.angularVelocity * offset.x + away.y * push - 1.5 - random() * 2,
      });
      Body.setAngularVelocity(body, b.angularVelocity + (random() - 0.5) * 0.14);
      Composite.add(world, body);
      return {
        kind: "card",
        homeKey: card.homeKey,
        start: card.start,
        wrap: shardFrame(cardFound, poly, [cx, cy], (random() - 0.5) * 0.14),
        body,
        ox: cx,
        oy: cy,
        width: cardW,
        delay: 0,
        live: true,
        ghost: false,
        gone: false,
        target: null,
        launchAt: 0,
        flight: null,
        done: false,
      };
    });
    shards = made.map((p) => p.body);
    layer.prepend(...made.map((p) => p.wrap));
    made.forEach(bind);
    pieces.push(...made);
    for (const p of made) draw(p, p.body.position.x, p.body.position.y, p.body.angle);
    sparks.burst(impact.x, impact.y, 0, -1, 24);
    for (let i = 0; i < 6; i++) {
      const at = Vector.add(b.position, Vector.rotate({ x: (random() - 0.5) * cardW, y: cardH / 2 }, b.angle));
      sparks.burst(at.x, at.y, 0, -1, 5);
    }
    sound.crack();
  };

  Events.on(engine, "collisionStart", (e) => {
    for (const pair of e.pairs) {
      const { bodyA: a, bodyB: b, collision } = pair;
      const n = collision.normal;
      const speed = Math.abs((a.velocity.x - b.velocity.x) * n.x + (a.velocity.y - b.velocity.y) * n.y);
      const s = collision.supports[0];
      if (!s) continue;
      if (!card.gone && !crash && !pinned[0] && !pinned[1] && (a === card.body || b === card.body) && speed > 1.5) {
        crash = { x: s.x, y: s.y };
      }
      if (speed < 3) continue;
      impacts++;
      sparks.burst(s.x, s.y, -n.x, -n.y, speed);
      sound.thud(speed / 16);
    }
  });

  const onKey = (e: KeyboardEvent) => {
    const d = DIRS[e.key];
    if (!d || rising || (e.target as Element | null)?.closest?.("input, textarea, [contenteditable]")) return;
    tilting = false;
    setGravity(d[0], d[1], d[2]);
  };

  const onTilt = (e: DeviceOrientationEvent) => {
    if (e.beta === null || e.gamma === null || floating || rising) return;
    const dx = Math.sin((e.gamma * Math.PI) / 180);
    const dy = Math.sin((e.beta * Math.PI) / 180);
    const th = (screen.orientation.angle * Math.PI) / 180;
    const sx = dx * Math.cos(th) + dy * Math.sin(th);
    const sy = -dx * Math.sin(th) + dy * Math.cos(th);
    const m = Math.hypot(sx, sy);
    if (m < 0.3) return;
    const moved = Math.hypot(sx / m - tgx, sy / m - tgy) > 0.05;
    tgx = sx / m;
    tgy = sy / m;
    if (!tilting) {
      tilting = true;
      o.onGravity("tilt");
    }
    if (moved) wakeAll();
  };

  const onResize = () => {
    vw = innerWidth;
    vh = innerHeight;
    sizeCanvas();
    buildWalls();
    buildMoon();
    for (const p of loose()) {
      const b = p.body;
      let bw = b.bounds.max.x - b.bounds.min.x;
      let bh = b.bounds.max.y - b.bounds.min.y;
      if (bh > vh - 4 && bw < vh - 4) {
        Body.setAngle(b, b.angle + Math.PI / 2);
        [bw, bh] = [bh, bw];
      }
      const x = bw >= vw ? vw / 2 : Math.min(Math.max(b.position.x, bw / 2), vw - bw / 2);
      const y = bh >= vh ? vh / 2 : Math.min(Math.max(b.position.y, bh / 2), vh - bh / 2);
      Body.setPosition(b, { x, y });
    }
    wakeAll();
  };

  let raf = 0;
  let last = performance.now();
  let elapsed = 0;
  let acc = 0;
  let painted = false;
  const fallDone = Math.max(...plan.delays, plan.secondPin);
  let fell = false;
  let resolveFall!: () => void;
  let resolveRise!: () => void;
  const fallen = new Promise<void>((r) => (resolveFall = r));
  let risen: Promise<void> | null = null;
  let alive = true;
  let riseAt = 0;
  let fading = 0;

  const fly = (p: Piece, dt: number) => {
    const f = p.flight!;
    springStep(f.x, f.tx, f.omega, f.zeta, dt);
    springStep(f.y, f.ty, f.omega, f.zeta, dt);
    springStep(f.a, f.ta, f.omega, f.zeta, dt);
    springStep(f.s, f.ts, 15, 0.34, dt);
    if (
      settled(f.x, f.tx, 0.35, 14) &&
      settled(f.y, f.ty, 0.35, 14) &&
      settled(f.a, f.ta, 0.003, 0.06) &&
      settled(f.s, f.ts, 0.003, 0.06)
    ) {
      p.done = true;
      draw(p, f.tx, f.ty, 0, f.ts);
      sound.tick();
      return;
    }
    draw(p, f.x.value, f.y.value, f.a.value, f.s.value);
  };

  const launch = (p: Piece) => {
    const b = p.body;
    const pos = p.live ? { ...b.position } : rest(p);
    const angle = p.live ? b.angle : 0;
    const v = p.live ? b.velocity : { x: 0, y: 0 };
    const av = p.live ? b.angularVelocity : 0;
    if (p.live) Composite.remove(world, b);
    const t = p.target!;
    const shard = p.kind === "card";
    p.wrap.style.zIndex = "";
    for (const t of p.wrap.querySelectorAll<HTMLElement>("[data-tile]")) {
      Object.assign(t.style, { transition: "opacity .55s ease-in", opacity: "0" });
    }
    p.flight = {
      x: { value: pos.x, velocity: v.x * 60 + (random() - 0.5) * 320 },
      y: { value: pos.y, velocity: v.y * 60 - (shard ? 160 : 260) },
      a: { value: angle, velocity: av * 60 },
      s: { value: 1, velocity: shard ? 0.8 : 2.4 },
      tx: t.x,
      ty: t.y,
      ta: Math.round(angle / TAU) * TAU,
      ts: t.s,
      omega: shard ? 9 : p.kind === "top" ? 11 : 10,
      zeta: shard ? 0.52 : 0.5,
    };
  };

  const finish = () => {
    restore();
    teardown();
    resolveRise();
  };

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    elapsed += dt * 1000;

    if (!rising) {
      if (elapsed >= plan.firstPin) popPin(1, 0.028);
      if (elapsed >= plan.secondPin) popPin(0, 0.004);
      for (const p of pieces) if (!p.live && elapsed >= p.delay) release(p);
      if (!fell && elapsed >= fallDone) {
        fell = true;
        resolveFall();
      }
      if (hintState === "waiting" && elapsed > fallDone + 700) {
        hintState = "shown";
        hint.style.opacity = "1";
      }
      if (hintState === "shown" && elapsed > fallDone + 7000) dismissHint();
    }

    const k = 1 - Math.exp(-dt * 5);
    const strength = floating ? 0 : G;
    engine.gravity.x += (tgx * strength - engine.gravity.x) * k;
    engine.gravity.y += (tgy * strength - engine.gravity.y) * k;

    acc += dt * 1000;
    let steps = 0;
    while (acc >= STEP && steps < 3) {
      Engine.update(engine, STEP);
      acc -= STEP;
      steps++;
      if (crash && !rising) {
        breakCard(crash);
        crash = null;
      }
    }
    if (acc >= STEP) acc = 0;

    const solids = card.gone ? shards : [card.body];
    for (const p of pieces) {
      if (!p.ghost || !p.live || p.flight) continue;
      const touching = solids.some((s) => Bounds.overlaps(p.body.bounds, s.bounds) && Collision.collides(p.body, s));
      if (touching) continue;
      p.ghost = false;
      p.body.collisionFilter.mask |= CARD;
    }

    const shiver = Math.max(0, 1 - Math.abs(elapsed - plan.shiver * 0.7) / (plan.shiver * 0.7));
    let flying = false;
    for (const p of pieces) {
      if (p.gone) continue;
      if (p.flight) {
        if (!p.done) {
          fly(p, dt);
          flying = true;
        }
        continue;
      }
      if (rising && p.target) {
        flying = true;
        if (elapsed - riseAt >= p.launchAt) {
          launch(p);
          continue;
        }
      }
      if (p.live) {
        if (!p.body.isSleeping) draw(p, p.body.position.x, p.body.position.y, p.body.angle);
      } else if (shiver > 0) {
        const r = rest(p);
        draw(p, r.x + (random() - 0.5) * 1.6 * shiver, r.y + (random() - 0.5) * 1.2 * shiver, (random() - 0.5) * 0.012 * shiver);
      }
    }

    sparks.step(dt, engine.gravity.x / G, engine.gravity.y / G);
    if (sparks.count || painted) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);
      sparks.draw(ctx);
      painted = sparks.count > 0;
    }

    if (impacts !== shownImpacts) {
      shownImpacts = impacts;
      root.dataset.impacts = String(impacts);
      root.dataset.pieces = String(pieces.filter((p) => !p.gone).length);
    }
    if (rising && !flying && !fading) finish();
  };

  const onVisibility = () => {
    cancelAnimationFrame(raf);
    if (document.hidden || !alive) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };

  addEventListener("keydown", onKey);
  addEventListener("deviceorientation", onTilt);
  addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);
  onVisibility();
  sound.clack();

  function teardown() {
    if (!alive) return;
    alive = false;
    cancelAnimationFrame(raf);
    removeEventListener("keydown", onKey);
    removeEventListener("deviceorientation", onTilt);
    removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisibility);
    Events.off(engine, "collisionStart");
    Composite.clear(world, false);
    Engine.clear(engine);
    sound.close();
    root.remove();
  }

  return {
    fall: () => fallen,
    rise() {
      if (risen) return risen;
      risen = new Promise<void>((r) => (resolveRise = r));
      rising = true;
      riseAt = elapsed;
      dismissHint();
      sound.whoosh();
      for (const id of [...drags.keys()]) dropDrag(id);
      pinned.forEach((on, i) => on && Composite.remove(world, pins[i]));
      const homes = new Map(scanPage()!.found.map((f) => [f.key, f.box]));
      const active = pieces.filter((p) => !p.gone);
      const delays = riseDelays(active.map((p) => p.kind));
      active.forEach((p, i) => {
        const home = homes.get(p.homeKey);
        p.launchAt = delays[i];
        p.wrap.style.cursor = "";
        if (home) {
          const s = home.width / p.width;
          p.target = { x: home.left + p.ox * s, y: home.top + p.oy * s, s };
          return;
        }
        fading++;
        p.wrap
          .animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: "ease-out", fill: "forwards" })
          .finished.then(() => fading--);
      });
      return risen;
    },
    destroy() {
      if (!alive) return;
      restore();
      teardown();
    },
    float() {
      if (floating) {
        setGravity(0, 1, "down");
        return false;
      }
      setGravity(0, 0, "zero");
      for (const p of loose()) {
        const b = p.body;
        Body.setVelocity(b, { x: b.velocity.x + (random() - 0.5) * 4, y: b.velocity.y - 2 - random() * 4.5 });
        Body.setAngularVelocity(b, b.angularVelocity + (random() - 0.5) * 0.09);
      }
      return true;
    },
    tilt() {
      const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
      D.requestPermission?.().catch(() => undefined);
    },
  };
}
