import { ballRadius, readArea } from "./area";
import { createSound } from "./audio";
import { flyAway, homeBodies, popBack, profileCenter } from "./cutscene";
import { Juggle, type JuggleEvent } from "./engine";
import { createOverlay } from "./overlay";
import { skinById } from "./skins";

export type RunPhase = "cutscene" | "playing" | "falling" | "restoring" | "over";

export interface RunOptions {
  seed: number;
  manual: boolean;
  skin: () => string;
  onJuggle(juggles: number): void;
  onPhase(phase: RunPhase): void;
  onEnd(juggles: number): void;
}

const MAX_DT = 0.05;
const SWALLOW_MS = 600;
const BUTTON = "[data-high-five]";

export function startRun(opts: RunOptions) {
  const area = readArea();
  if (!area) throw new Error("juggle needs the card");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finger = matchMedia("(pointer: coarse)").matches;
  if (finger && document.activeElement?.matches("input, textarea")) (document.activeElement as HTMLElement).blur();
  const bodies = homeBodies();
  const flight = flyAway(bodies, calm);
  const start = profileCenter();
  const r = ballRadius(area, finger);
  const game = new Juggle(area, r, opts.seed, Math.min(area.w - r, Math.max(r, start.x)));
  const overlay = createOverlay(opts.seed);
  let skin = opts.skin();
  overlay.setSkin(skinById(skin));
  const sound = createSound();
  sound.unlock();
  let phase: RunPhase = "cutscene";
  let t = 0;
  let pop: ReturnType<typeof popBack> | null = null;
  let popAt = 0;
  let raf = 0;
  let last = 0;
  let swallowUntil = 0;
  const root = document.documentElement;

  const setPhase = (next: RunPhase) => {
    phase = next;
    overlay.canvas.dataset.phase = next;
    opts.onPhase(next);
  };

  const handle = (events: JuggleEvent[]) => {
    for (const e of events) {
      if (e.kind === "juggle") {
        sound.caught(e.juggles, false);
        opts.onJuggle(e.juggles);
      } else if (e.kind === "early") sound.whiff();
      else if (e.kind === "add" && e.ball.id > 0) sound.added();
      else if (e.kind === "bounce") sound.bounce(e.speed * 8);
      else if (e.kind === "drop") {
        sound.dropped();
        setPhase("falling");
      } else if (e.kind === "done") {
        pop = popBack(bodies, calm);
        pop.seek(0);
        flight.cancel();
        popAt = t;
        setPhase("restoring");
      }
    }
  };

  const advance = (dt: number) => {
    t += dt;
    if (phase === "cutscene") {
      flight.seek(t);
      if (t >= flight.length) setPhase("playing");
    } else if (phase === "playing" || phase === "falling") {
      game.advance(dt);
      handle(game.drain());
    } else if (phase === "restoring") {
      pop!.seek(t - popAt);
      if (t - popAt >= pop!.length) return finish();
    }
    const now = opts.skin();
    if (now !== skin) {
      skin = now;
      overlay.setSkin(skinById(skin));
    }
    overlay.canvas.dataset.balls = String(game.balls.filter((b) => !b.gone).length);
    overlay.canvas.dataset.juggles = String(game.juggles);
    overlay.draw(phase === "cutscene" ? [] : game.balls, t);
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(MAX_DT, (now - last) / 1000) : 0;
    last = now;
    advance(dt);
  };

  const swallow = (e: Event) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const onDown = (e: PointerEvent) => {
    if ((e.target as Element | null)?.closest?.(BUTTON)) return swallow(e);
    if (e.button > 0 || phase !== "playing") return;
    if (!game.hit(e.clientX, e.clientY)) return;
    swallow(e);
    swallowUntil = e.timeStamp + SWALLOW_MS;
    handle(game.drain());
  };
  const onAfter = (e: Event) => {
    if (e.timeStamp <= swallowUntil) swallow(e);
  };
  const onKey = (e: KeyboardEvent) => {
    if ((e.key === "Enter" || e.key === " ") && (e.target as Element | null)?.closest?.(BUTTON)) swallow(e);
  };
  const onMove = (e: PointerEvent) => {
    if (phase === "playing" && game.at(e.clientX, e.clientY)) root.dataset.juggleHover = "";
    else delete root.dataset.juggleHover;
  };
  const onResize = () => {
    overlay.resize();
    const next = readArea();
    if (next) game.area = next;
  };
  const onVisibility = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
    if (!document.hidden && !opts.manual) raf = requestAnimationFrame(frame);
  };

  const listeners: [EventTarget, string, EventListener][] = [
    [window, "pointerdown", onDown as EventListener],
    [window, "pointerup", onAfter],
    [window, "mouseup", onAfter],
    [window, "click", onAfter],
    [window, "keydown", onKey as EventListener],
    [window, "pointermove", onMove as EventListener],
    [window, "touchstart", onAfter],
    [window, "touchend", onAfter],
  ];
  for (const [target, type, fn] of listeners) target.addEventListener(type, fn, { capture: true, passive: false });
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);

  let ended = false;
  const teardown = () => {
    if (ended) return false;
    ended = true;
    cancelAnimationFrame(raf);
    for (const [target, type, fn] of listeners) target.removeEventListener(type, fn, true);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisibility);
    delete root.dataset.juggleHover;
    flight.cancel();
    pop?.cancel();
    overlay.destroy();
    sound.dispose();
    return true;
  };
  const finish = () => {
    if (!teardown()) return;
    phase = "over";
    opts.onPhase("over");
    opts.onEnd(game.juggles);
  };

  setPhase("cutscene");
  flight.seek(0);
  advance(0);
  onVisibility();

  return {
    step(ms: number) {
      for (let left = ms / 1000; left > 1e-9 && !ended; left -= MAX_DT) advance(Math.min(MAX_DT, left));
    },
    state() {
      return {
        phase,
        t,
        seed: opts.seed,
        skin,
        juggles: game.juggles,
        r,
        area: { w: game.area.w, h: game.area.h },
        planets: bodies.map((b) => b.id),
        balls: game.balls.map((b) => ({ id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: b.r, loose: b.loose, gone: b.gone, hits: b.hits, wall: game.area.wall(b.y) })),
      };
    },
    put(id: number, x: number, y: number) {
      Object.assign(game.balls[id], { x, y, vx: 0, vy: 0 });
      advance(0);
    },
    stop: () => finish(),
  };
}

export type Run = ReturnType<typeof startRun>;
