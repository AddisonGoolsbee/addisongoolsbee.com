import type { ArcadeMount } from "../../types";
import { createSound } from "./audio";
import { Effects } from "./effects";
import { Juggle, LIVES, type JuggleEvent } from "./engine";
import type { Hand } from "./physics";
import { createView } from "./render";
import { missText, plural, timingBar } from "./verdict";

const LEFT = new Set(["ArrowLeft", "KeyA", "KeyF", "KeyZ"]);
const RIGHT = new Set(["ArrowRight", "KeyD", "KeyJ", "KeyM"]);
const RESTART_DELAY = 1100;
const MUTED = "arcade:juggle:muted";
const ICONS = {
  pause: '<path d="M7 5v10M13 5v10" />',
  play: '<path d="M7 4.5v11l9-5.5-9-5.5Z" fill="currentColor" />',
  sound: '<path d="M3.5 8v4h3l4 3.5v-11L6.5 8h-3ZM13.5 7.5a3.5 3.5 0 0 1 0 5M15.5 5a7 7 0 0 1 0 10" />',
  muted: '<path d="M3.5 8v4h3l4 3.5v-11L6.5 8h-3ZM13.5 8l4 4M17.5 8l-4 4" />',
};
const TOOL = "press grid h-9 w-9 place-items-center rounded-full bg-white/10 text-starlight hover:bg-white/20";
const icon = (name: keyof typeof ICONS) =>
  `<svg viewBox="0 0 20 20" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

const CARD =
  "paper absolute left-1/2 w-[min(88%,25rem)] -translate-x-1/2 rounded-3xl px-6 py-5 text-center text-ink shadow-float transition-[transform,opacity] duration-500 ease-spring";

function card(html: string, extra: string) {
  const el = document.createElement("div");
  el.className = `${CARD} ${extra}`;
  el.innerHTML = html;
  return el;
}


const mount: ArcadeMount = (root, host) => {
  const el = document.createElement("div");
  el.dataset.testid = "juggle";
  el.className = "absolute inset-0 overflow-hidden select-none font-display";
  el.style.touchAction = "none";
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 h-full w-full";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Two hands juggling");
  el.append(canvas);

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
     <button data-testid="juggle-restart" class="press mt-4 rounded-full bg-gold px-6 py-2 text-lg font-bold text-ink hover:scale-105 active:scale-95">Play again</button>`,
    "top-[7%]",
  );
  const paused = card(
    `<p class="text-2xl font-bold">Paused</p>
     <div class="mt-4 flex justify-center gap-3">
       <button data-testid="juggle-resume" class="press rounded-full bg-gold px-5 py-1.5 font-bold text-ink hover:scale-105 active:scale-95">Resume</button>
       <button data-testid="juggle-restart-run" class="press rounded-full bg-ink/10 px-5 py-1.5 font-bold text-ink hover:scale-105 active:scale-95">Restart</button>
     </div>`,
    "top-[16%]",
  );
  const tools = document.createElement("div");
  tools.className = "absolute left-3 top-3 flex gap-2";
  tools.style.transformOrigin = "0 0";
  tools.innerHTML = `<button data-testid="juggle-pause" aria-label="Pause" class="${TOOL}"></button><button data-testid="juggle-mute" class="${TOOL}"></button>`;
  const [pauseButton, muteButton] = tools.querySelectorAll("button");
  el.append(tools, over, paused);
  root.append(el);
  const field = (name: string) => over.querySelector<HTMLElement>(`[data-role=${name}]`)!;

  let muted = localStorage.getItem(MUTED) === "1";
  const sound = createSound(muted);
  const paintMute = () => {
    muteButton.innerHTML = icon(muted ? "muted" : "sound");
    muteButton.setAttribute("aria-label", muted ? "Unmute" : "Mute");
    muteButton.setAttribute("aria-pressed", String(muted));
  };
  const view = createView(canvas, { calm: host.reducedMotion, touch: host.touch });
  let fx = new Effects(host.reducedMotion);
  let game = new Juggle();
  let isPaused = false;
  let overAt = 0;
  let bestBefore = host.best();
  let raf = 0;
  let last = 0;
  let ui = 1;
  const shown = new Map<HTMLElement, boolean>();

  const show = (card: HTMLElement, on: boolean) => {
    shown.set(card, on);
    card.style.opacity = on ? "1" : "0";
    card.style.transformOrigin = "50% 0";
    card.style.transform = `translateX(-50%) scale(${(on ? 1 : 0.85) * ui})`;
    card.style.visibility = on ? "visible" : "hidden";
  };

  const resize = () => {
    ui = Math.min(2, Math.max(1, Math.min(root.clientWidth / 1280, root.clientHeight / 800)));
    tools.style.transform = `scale(${ui})`;
    for (const [card, on] of shown) show(card, on);
    view.resize(root.clientWidth, root.clientHeight, Math.min(window.devicePixelRatio, 2));
    if (!raf) view.draw(game, fx, 0, 0);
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
      lives: String(game.lives),
    };
    for (const [key, value] of Object.entries(data)) if (el.dataset[key] !== value) el.dataset[key] = value;
    pauseButton.style.visibility = game.phase === "playing" ? "visible" : "hidden";
  };

  const hearts = document.createElement("div");
  hearts.className = "flex items-center gap-1 pl-1 text-xl leading-none";
  hearts.dataset.role = "hearts";
  tools.append(hearts);
  const paintHearts = () => {
    hearts.innerHTML = Array.from({ length: LIVES }, (_, i) => `<span class="${i < game.lives ? "text-berry" : "text-dusk"}">♥</span>`).join("");
  };
  paintHearts();

  const verdict = (title: string, final: boolean) => {
    field("title").textContent = title;
    const miss = game.miss!;
    const bar = timingBar(miss);
    field("why").textContent = missText(miss);
    Object.assign(field("window").style, { left: `${bar.windowFrom * 100}%`, width: `${(bar.windowTo - bar.windowFrom) * 100}%` });
    field("press").style.left = `${(bar.press ?? 0) * 100}%`;
    field("press").style.visibility = bar.press === null ? "hidden" : "visible";
    for (const name of ["score", "stats", "best"]) field(name).style.display = final ? "" : "none";
    over.querySelector("button")!.style.display = final ? "" : "none";
  };

  const handle = (events: JuggleEvent[]) => {
    fx.apply(events, game);
    for (const e of events) {
      if (e.kind === "catch") sound.caught(e.combo, e.perfect);
      else if (e.kind === "whiff" || e.kind === "fumble") sound.whiff();
      else if (e.kind === "add") sound.added();
      else if (e.kind === "bounce") sound.bounce(e.speed);
      else if (e.kind === "start") show(over, false);
      else if (e.kind === "recover") {
        verdict(`Dropped! ${plural(e.lives, "heart", "hearts")} left`, false);
        show(over, true);
      } else if (e.kind === "drop") {
        sound.dropped();
        paintHearts();
      } else if (e.kind === "over") {
        host.submit(e.score);
        verdict("Dropped!", true);
        field("score").textContent = String(e.score);
        const cost = game.strayCost ? `\u00a0−${game.strayCost}` : "";
        const strays = game.strays ? ` · ${plural(game.strays, "stray press", "stray presses")}${cost}` : "";
        field("stats").textContent = `${plural(game.catches, "catch", "catches")} · ${plural(game.count, "ball", "balls")} · ${game.perfects} perfect · best run ${game.bestCombo}${strays}`;
        field("best").textContent = e.score > bestBefore ? "New best!" : `Best ${host.best()}`;
        overAt = performance.now();
        show(over, true);
      }
    }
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
    view.draw(game, fx, dt, preview);
    sync();
  };

  const restart = () => {
    game = new Juggle();
    paintHearts();
    fx = new Effects(host.reducedMotion);
    bestBefore = host.best();
    isPaused = false;
    show(paused, false);
    show(over, false);
    pauseButton.innerHTML = icon("pause");
    sound.resume();
    handle([]);
    sync();
  };

  const pause = () => {
    if (game.phase !== "playing" || isPaused) return;
    isPaused = true;
    host.legend(true);
    show(paused, true);
    pauseButton.innerHTML = icon("play");
    pauseButton.setAttribute("aria-label", "Resume");
    sound.pause();
    sync();
  };

  const resume = () => {
    isPaused = false;
    host.legend(false);
    show(paused, false);
    pauseButton.innerHTML = icon("pause");
    pauseButton.setAttribute("aria-label", "Pause");
    sound.resume();
    sync();
  };

  const act = (hand: Hand | null) => {
    sound.unlock();
    if (isPaused) return resume();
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

  const onEscape = (e: KeyboardEvent) => {
    if (e.code !== "Escape" || game.phase !== "playing" || isPaused) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    pause();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.code === "Escape") return;
    if (e.code === "KeyP") {
      e.preventDefault();
      return isPaused ? resume() : pause();
    }
    if (e.code === "KeyR" && game.phase !== "ready") {
      e.preventDefault();
      sound.unlock();
      return restart();
    }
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
      pause();
      sound.pause();
      return;
    }
    if (!isPaused) sound.resume();
    last = 0;
    raf = requestAnimationFrame(frame);
  };

  const onRestart = () => {
    sound.unlock();
    restart();
  };
  const onToggleMute = () => {
    muted = !muted;
    localStorage.setItem(MUTED, muted ? "1" : "0");
    sound.mute(muted);
    paintMute();
  };
  const onTogglePause = () => (isPaused ? resume() : pause());
  const buttons: [HTMLButtonElement, () => void][] = [
    [over.querySelector("button")!, onRestart],
    [paused.querySelector("[data-testid=juggle-resume]")!, resume],
    [paused.querySelector("[data-testid=juggle-restart-run]")!, onRestart],
    [pauseButton, onTogglePause],
    [muteButton, onToggleMute],
  ];
  const click = new Map(
    buttons.map(([button, run]) => [
      button,
      (e: Event) => {
        e.stopPropagation();
        run();
      },
    ]),
  );
  const stop = (e: Event) => e.stopPropagation();
  const noMenu = (e: Event) => e.preventDefault();

  for (const [button, run] of click) {
    button.addEventListener("click", run);
    button.addEventListener("pointerdown", stop);
  }
  el.addEventListener("pointerdown", onPointer);
  el.addEventListener("contextmenu", noMenu);
  window.addEventListener("keydown", onEscape, true);
  window.addEventListener("keydown", onKey);
  document.addEventListener("visibilitychange", onVisibility);

  pauseButton.innerHTML = icon("pause");
  paintMute();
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
    for (const [button, run] of click) {
      button.removeEventListener("click", run);
      button.removeEventListener("pointerdown", stop);
    }
    el.removeEventListener("pointerdown", onPointer);
    el.removeEventListener("contextmenu", noMenu);
    window.removeEventListener("keydown", onEscape, true);
    window.removeEventListener("keydown", onKey);
    document.removeEventListener("visibilitychange", onVisibility);
    sound.dispose();
    el.remove();
  };
};

export default mount;
