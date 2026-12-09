import type { ArcadeMount } from "../../types";
import { createSound } from "./audio";
import { Effects } from "./effects";
import { Juggle, type JuggleEvent } from "./engine";
import type { Hand } from "./physics";
import { createView } from "./render";
import { missText, plural, timingBar } from "./verdict";

const LEFT = new Set(["ArrowLeft", "KeyA", "KeyF", "KeyZ"]);
const RIGHT = new Set(["ArrowRight", "KeyD", "KeyJ", "KeyM"]);
const RESTART_DELAY = 600;
const KBD = "inline-block min-w-[1.6em] rounded-md border-2 border-ink/25 bg-white px-1 font-display font-bold text-ink";

const CARD =
  "paper absolute left-1/2 w-[min(88%,25rem)] -translate-x-1/2 rounded-3xl px-6 py-5 text-center text-ink shadow-float transition-[transform,opacity] duration-500 ease-spring";

function card(html: string, extra: string) {
  const el = document.createElement("div");
  el.className = `${CARD} ${extra}`;
  el.innerHTML = html;
  return el;
}

function show(el: HTMLElement, on: boolean) {
  el.style.opacity = on ? "1" : "0";
  el.style.transform = `translateX(-50%) scale(${on ? 1 : 0.85})`;
  el.style.visibility = on ? "visible" : "hidden";
}

const mount: ArcadeMount = (root, host) => {
  const el = document.createElement("div");
  el.dataset.testid = "juggle";
  el.className = "absolute inset-0 overflow-hidden select-none font-display";
  el.style.touchAction = "none";
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 h-full w-full";
  el.append(canvas);

  const keys = host.touch
    ? "Tap the <b>right</b> side to throw. Tap a side just as a ball drops into its ring."
    : `Press <kbd class="${KBD}">→</kbd> to throw. Press <kbd class="${KBD}">←</kbd> or <kbd class="${KBD}">→</kbd> just as a ball drops into that hand's ring.`;
  const ready = card(
    `<p class="text-2xl font-bold">Keep them all up</p><p class="mt-2 font-sans text-[15px] leading-snug text-muted">${keys} Grab too early and it slips through. More balls join as you go.</p>`,
    "pointer-events-none top-[16%]",
  );
  const over = card(
    `<p class="text-lg font-bold text-berry" data-role="title">Dropped!</p>
     <p class="text-6xl font-bold leading-none mt-1" data-role="score">0</p>
     <p class="mt-3 font-sans text-[15px] font-bold" data-role="why"></p>
     <div class="relative mx-auto mt-1 h-10 w-full max-w-[17rem]" aria-hidden="true">
       <div class="absolute inset-x-0 top-3 h-2.5 rounded-full bg-ink/10"></div>
       <div data-role="window" class="absolute top-3 h-2.5 rounded-full bg-turquoise/80"></div>
       <div class="absolute left-1/2 top-1.5 h-[22px] w-0.5 -translate-x-1/2 bg-ink/50"></div>
       <div data-role="press" class="absolute top-1 h-6 w-2 -translate-x-1/2 rounded-full border-2 border-white bg-berry shadow"></div>
       <span class="absolute left-0 top-6 font-sans text-[11px] text-muted">early</span>
       <span class="absolute left-1/2 top-6 -translate-x-1/2 font-sans text-[11px] text-muted">lands</span>
       <span class="absolute right-0 top-6 font-sans text-[11px] text-muted">late</span>
     </div>
     <p class="mt-1 font-sans text-sm text-muted" data-role="stats"></p>
     <p class="mt-1 font-sans text-sm font-bold text-turquoise" data-role="best"></p>
     <button data-testid="juggle-restart" class="press mt-4 rounded-full bg-gold px-6 py-2 text-lg font-bold text-ink hover:scale-105 active:scale-95">Play again</button>
     <p class="mt-2 font-sans text-xs text-muted">${host.touch ? "or tap anywhere" : "or press space"}</p>`,
    "top-[7%]",
  );
  const paused = card(
    `<p class="text-2xl font-bold">Paused</p><p class="mt-1 font-sans text-sm text-muted">${host.touch ? "Tap" : "Press any key"} to keep juggling.</p>`,
    "pointer-events-none top-[16%]",
  );
  el.append(ready, over, paused);
  root.append(el);
  const field = (name: string) => over.querySelector<HTMLElement>(`[data-role=${name}]`)!;

  const sound = createSound();
  const view = createView(canvas, { calm: host.reducedMotion, touch: host.touch });
  let fx = new Effects(host.reducedMotion);
  let game = new Juggle();
  let isPaused = false;
  let overAt = 0;
  let bestBefore = host.best();
  let raf = 0;
  let last = 0;
  let shownPhase = "";

  const resize = () => {
    view.resize(root.clientWidth, root.clientHeight, Math.min(window.devicePixelRatio, 2));
    if (!raf) view.draw(game, fx, 0, 0, 1);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);

  const sync = () => {
    const zone = game.zone();
    const data = {
      state: game.phase,
      paused: String(isPaused),
      score: String(game.score),
      balls: String(game.count),
      catches: String(game.catches),
      zone: [zone[0] ? "left" : "", zone[1] ? "right" : ""].filter(Boolean).join(" "),
      miss: game.miss ? missText(game.miss) : "",
    };
    for (const [key, value] of Object.entries(data)) if (el.dataset[key] !== value) el.dataset[key] = value;
  };

  const handle = (events: JuggleEvent[]) => {
    fx.apply(events, game);
    for (const e of events) {
      if (e.kind === "catch") sound.caught(e.combo, e.perfect);
      else if (e.kind === "whiff" || e.kind === "fumble") sound.whiff();
      else if (e.kind === "add") sound.added();
      else if (e.kind === "bounce") sound.bounce(e.speed);
      else if (e.kind === "drop") {
        sound.dropped();
        host.submit(e.score);
      } else if (e.kind === "over") {
        field("score").textContent = String(e.score);
        const miss = game.miss!;
        const bar = timingBar(miss);
        field("why").textContent = missText(miss);
        Object.assign(field("window").style, { left: `${bar.windowFrom * 100}%`, width: `${(bar.windowTo - bar.windowFrom) * 100}%` });
        field("press").style.left = `${(bar.press ?? 0) * 100}%`;
        field("press").style.visibility = bar.press === null ? "hidden" : "visible";
        field("stats").textContent = `${plural(game.catches, "catch", "catches")} · ${plural(game.count, "ball", "balls")} · best combo ${game.bestCombo}`;
        field("best").textContent = e.score > bestBefore ? "New best!" : `Best ${host.best()}`;
        overAt = performance.now();
        show(over, true);
      }
    }
    if (game.phase !== shownPhase) show(ready, (shownPhase = game.phase) === "ready");
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (isPaused) return;
    game.advance(dt * (game.guiding() ? 0.45 : fx.timeScale()));
    handle(game.drain());
    fx.step(dt);
    const preview = game.phase === "playing" ? Math.max(0, 1 - game.catches / 28) * 0.55 : 0;
    view.draw(game, fx, dt, preview, Math.max(0, 1 - game.catches / 14));
    sync();
  };

  const restart = () => {
    game = new Juggle();
    fx = new Effects(host.reducedMotion);
    bestBefore = host.best();
    show(over, false);
    handle([]);
    sync();
  };

  const act = (hand: Hand | null) => {
    sound.unlock();
    if (isPaused) {
      isPaused = false;
      show(paused, false);
      sound.resume();
      sync();
      return;
    }
    if (game.phase === "over") {
      if (performance.now() - overAt > RESTART_DELAY) restart();
      return;
    }
    if (hand === null) {
      if (game.phase === "ready") game.press(1);
    } else game.press(hand);
    handle(game.drain());
    sync();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.code === "Escape") return;
    const hand = LEFT.has(e.code) ? 0 : RIGHT.has(e.code) ? 1 : null;
    const start = e.code === "Space" || e.code === "Enter";
    if (hand === null && !start && !isPaused) return;
    if ((e.target as HTMLElement).closest?.("button") && start) return;
    e.preventDefault();
    act(hand);
  };

  const onPointer = (e: PointerEvent) => {
    if (e.button > 0) return;
    e.preventDefault();
    const box = el.getBoundingClientRect();
    act(e.clientX - box.left < box.width / 2 ? 0 : 1);
  };

  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      sound.pause();
      if (game.phase === "playing") {
        isPaused = true;
        show(paused, true);
        sync();
      }
      return;
    }
    if (!isPaused) sound.resume();
    last = 0;
    raf = requestAnimationFrame(frame);
  };

  const restartButton = over.querySelector("button")!;
  const onRestart = (e: Event) => {
    e.stopPropagation();
    sound.unlock();
    restart();
  };
  const stop = (e: Event) => e.stopPropagation();
  const noMenu = (e: Event) => e.preventDefault();

  restartButton.addEventListener("click", onRestart);
  restartButton.addEventListener("pointerdown", stop);
  el.addEventListener("pointerdown", onPointer);
  el.addEventListener("contextmenu", noMenu);
  window.addEventListener("keydown", onKey);
  document.addEventListener("visibilitychange", onVisibility);

  show(over, false);
  show(paused, false);
  resize();
  handle([]);
  sync();
  onVisibility();

  return () => {
    cancelAnimationFrame(raf);
    raf = 0;
    ro.disconnect();
    restartButton.removeEventListener("click", onRestart);
    restartButton.removeEventListener("pointerdown", stop);
    el.removeEventListener("pointerdown", onPointer);
    el.removeEventListener("contextmenu", noMenu);
    window.removeEventListener("keydown", onKey);
    document.removeEventListener("visibilitychange", onVisibility);
    sound.dispose();
    el.remove();
  };
};

export default mount;
