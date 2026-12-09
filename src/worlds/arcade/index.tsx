import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show, untrack, type Component } from "solid-js";
import { A, useNavigate, useSearchParams } from "@solidjs/router";
import { catalog, type ArcadeGame } from "./catalog";
import type { Room } from "./room/scene";
import { gameStation, homeStation, layout, type Station } from "./room/stations";
import { readBest, recordBest } from "./scores";
import type { ArcadeHost, ArcadeMeta, ArcadeMount } from "./types";

const games = catalog(
  import.meta.glob<ArcadeMeta>("./games/*/meta.ts", { eager: true, import: "default" }),
  import.meta.glob<ArcadeMount>("./games/*/game.ts", { import: "default" }),
);
const stations = layout(games);
const stationKey = (s: Station) => (s.kind === "game" ? s.game.meta.id : s.kind);
const SPRING = "cubic-bezier(.34,1.56,.64,1)";

type Mode = "room" | "entering" | "game";

const pop = (calm: boolean) => (el: HTMLElement) => {
  if (calm) return;
  queueMicrotask(() =>
    el.animate([{ opacity: 0, transform: "translateY(10px) scale(.94)" }, { opacity: 1, transform: "none" }], { duration: 480, easing: SPRING }),
  );
};

const Arcade: Component = () => {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const current = createMemo(() => games.find((g) => g.meta.id === params.game));
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const opening = untrack(current);
  const [focus, setFocus] = createSignal(opening ? gameStation(stations, opening.meta.id) : Math.max(0, homeStation(stations)));
  const [mode, setMode] = createSignal<Mode>(opening ? "game" : "room");
  const [best, setBest] = createSignal(0);
  const [bests, setBests] = createSignal<Record<string, number>>(
    Object.fromEntries(games.map((g) => [g.meta.id, readBest(localStorage, g.meta.id)])),
  );
  const [roomReady, setRoomReady] = createSignal(false);
  let canvas!: HTMLCanvasElement;
  let stage!: HTMLDivElement;
  let room: Room | undefined;
  let gone = false;

  const exit = () => setParams({ game: undefined });

  const look = (i: number) => {
    const next = Math.min(stations.length - 1, Math.max(0, i));
    setFocus(next);
    room?.focus(next);
  };

  const activate = async (i: number) => {
    if (mode() !== "room") return;
    const station = stations[i];
    look(i);
    if (station.kind === "board") return;
    setMode("entering");
    room?.unlock();
    if (room) await room.enter(i);
    if (gone) return;
    if (station.kind === "door") navigate("/");
    else setParams({ game: station.game.meta.id });
  };

  onMount(() => {
    import("./room/scene").then(({ createRoom }) => {
      if (gone) return;
      room = createRoom({
        canvas,
        stations,
        focus: focus(),
        inside: !!current(),
        calm,
        scores: bests(),
        onFocus: setFocus,
        onActivate: activate,
      });
      if (current()) room.setPaused(true);
      setRoomReady(true);
    });
  });

  createEffect(
    on(current, (game, previous) => {
      if (game) {
        const i = gameStation(stations, game.meta.id);
        setFocus(i);
        setMode("game");
        room?.inside(i);
        room?.setPaused(true);
      } else if (previous) {
        setMode("room");
        room?.setPaused(false);
        room?.leave();
      }
    }),
  );

  createEffect(() => {
    const game = current();
    if (!game) return;
    const id = game.meta.id;
    setBest(readBest(localStorage, id));
    const host: ArcadeHost = {
      reducedMotion: calm,
      touch,
      best: () => readBest(localStorage, id),
      submit: (score) => {
        if (!recordBest(localStorage, id, score)) return;
        setBest(score);
        setBests((all) => ({ ...all, [id]: score }));
        room?.setScore(id, score);
      },
      exit,
    };
    let unmount: (() => void) | undefined;
    let left = false;
    game.load().then((mount) => {
      if (!left) unmount = mount(stage, host);
    });
    onCleanup(() => {
      left = true;
      unmount?.();
    });
  });

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (mode() === "game") {
      if (e.code === "Escape") exit();
      return;
    }
    if (mode() !== "room") return;
    const onControl = (e.target as HTMLElement).closest?.("button, a, input");
    if (e.code === "ArrowLeft" || e.code === "KeyA") look(focus() - 1);
    else if (e.code === "ArrowRight" || e.code === "KeyD") look(focus() + 1);
    else if (e.code === "ArrowUp" || e.code === "KeyW" || (!onControl && (e.code === "Enter" || e.code === "Space"))) void activate(focus());
    else return;
    e.preventDefault();
  };
  window.addEventListener("keydown", onKey);
  onCleanup(() => {
    gone = true;
    window.removeEventListener("keydown", onKey);
    room?.dispose();
  });

  const focused = () => stations[focus()];

  const Caption = (props: { station: Station }) => {
    const s = props.station;
    const meta = s.kind === "game" ? s.game.meta : null;
    const title = meta ? meta.title : s.kind === "door" ? "Home" : "High scores";
    const line = meta ? meta.tagline : s.kind === "door" ? "Step through to addisongoolsbee.com" : "Your best run on every cabinet";
    const color = meta ? meta.accent : s.kind === "door" ? "#2dd4bf" : "#ffcf3f";
    const score = () => (meta ? bests()[meta.id] : 0);
    return (
      <div ref={pop(calm)} class="flex flex-col items-center gap-3 px-6 sm:flex-row sm:gap-6">
        <div class="text-center sm:text-left">
          <h1 class="text-4xl font-bold leading-tight" style={{ color, "text-shadow": `0 0 24px ${color}99, 0 2px 0 #05070f` }}>
            {title}
          </h1>
          <p class="max-w-md font-sans text-base text-starlight/85">
            {line}
            <Show when={meta && score()}>
              <span class="ml-2 font-bold text-starlight/60">· best {score()}</span>
            </Show>
          </p>
        </div>
        <Show when={s.kind !== "board"}>
          <button
            data-testid="arcade-play"
            class="press pointer-events-auto shrink-0 rounded-full px-7 py-2.5 text-lg font-bold text-ink hover:scale-105 active:scale-95"
            style={{ background: color, "--shadow": "0,0,0" }}
            onClick={() => void activate(focus())}
          >
            {meta ? "Play" : "Go home"}
            <Show when={!touch}>
              <span class="ml-2 rounded-md bg-ink/15 px-1.5 py-0.5 text-sm">Enter</span>
            </Show>
          </button>
        </Show>
      </div>
    );
  };

  const GameFrame = (props: { game: ArcadeGame }) => {
    const meta = props.game.meta;
    return (
      <div ref={pop(calm)} class="absolute inset-0 z-20 flex flex-col bg-space/70">
        <header class="grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-2 sm:h-16 sm:px-6">
          <button
            data-testid="arcade-exit"
            onClick={exit}
            class="press justify-self-start rounded-full bg-white/10 px-4 py-1.5 text-sm font-bold text-starlight hover:bg-white/20 sm:text-base"
          >
            ← Arcade
          </button>
          <span class="truncate text-xl font-bold sm:text-3xl" style={{ color: meta.accent, "text-shadow": `0 0 20px ${meta.accent}88` }}>
            {meta.title}
          </span>
          <span class="justify-self-end rounded-full bg-white/10 px-4 py-1.5 text-sm font-bold sm:text-base">
            Best <span data-testid="arcade-best">{best()}</span>
          </span>
        </header>
        <div
          class="relative mx-1.5 flex-1 rounded-[24px] p-[3px] sm:mx-6"
          style={{
            background: `linear-gradient(160deg, ${meta.accent}, #2dd4bf55 45%, ${meta.accent}aa)`,
            "box-shadow": `0 0 60px -10px ${meta.accent}aa, 0 30px 80px -20px #000`,
          }}
        >
          <div ref={stage} data-testid="arcade-stage" class="absolute inset-[3px] overflow-hidden rounded-[21px] bg-space" />
        </div>
        <footer class="flex h-10 shrink-0 items-center justify-center px-4 text-center font-sans text-xs text-starlight/70 sm:h-12 sm:text-sm">
          {meta.controls}
          <Show when={!touch}>
            <span class="ml-1">· Esc to leave</span>
          </Show>
        </footer>
      </div>
    );
  };

  return (
    <div
      data-testid="arcade"
      data-game={current()?.meta.id ?? ""}
      data-focus={stationKey(focused())}
      data-mode={mode()}
      data-room={roomReady() ? "ready" : "loading"}
      class="sky fixed inset-0 select-none overflow-hidden font-display text-starlight"
    >
      <canvas ref={canvas} data-testid="arcade-room" aria-hidden="true" class="absolute inset-0 h-full w-full touch-none" />
      <Show when={!current()}>
        <div
          class="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
          classList={{ "opacity-0": mode() === "entering" }}
        >
          <div class="flex items-center justify-between p-3 sm:p-5">
            <A
              href="/"
              data-testid="arcade-home"
              class="press pointer-events-auto rounded-full bg-moonlit px-4 py-2 text-base font-bold text-ink hover:scale-105"
            >
              ← Home
            </A>
            <span class="hidden font-sans text-sm text-starlight/60 sm:block">Drag or press ← → to look around</span>
          </div>
          <div class="absolute inset-x-0 bottom-24 flex justify-center">
            <Show when={focused()} keyed>
              {(station) => <Caption station={station} />}
            </Show>
          </div>
          <nav class="absolute inset-x-0 bottom-4 flex items-center justify-center gap-2 px-3 sm:bottom-6">
            <button
              aria-label="Previous"
              class="pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-xl font-bold hover:bg-white/20 disabled:opacity-30"
              disabled={focus() === 0 || mode() !== "room"}
              onClick={() => look(focus() - 1)}
            >
              ‹
            </button>
            <div class="flex min-w-0 gap-2 overflow-x-auto py-1">
              <For each={games}>
                {(g) => {
                  const i = gameStation(stations, g.meta.id);
                  return (
                    <button
                      ref={(el) => createEffect(() => focus() === i && el.scrollIntoView({ block: "nearest", inline: "center", behavior: calm ? "auto" : "smooth" }))}
                      data-testid={`arcade-pick-${g.meta.id}`}
                      class="pointer-events-auto flex shrink-0 items-center gap-2 rounded-full border-2 px-4 py-2 text-sm font-bold transition-transform duration-300 ease-spring sm:text-base"
                      classList={{ "scale-110": focus() === i }}
                      style={{
                        "border-color": focus() === i ? g.meta.accent : "rgba(232,237,255,0.15)",
                        background: focus() === i ? `${g.meta.accent}33` : "rgba(5,7,15,0.6)",
                      }}
                      onPointerEnter={(e) => e.pointerType === "mouse" && mode() === "room" && look(i)}
                      onClick={() => void activate(i)}
                    >
                      <span class="h-2.5 w-2.5 rounded-full" style={{ background: g.meta.accent, "box-shadow": `0 0 10px ${g.meta.accent}` }} />
                      {g.meta.title}
                    </button>
                  );
                }}
              </For>
            </div>
            <button
              aria-label="Next"
              class="pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-xl font-bold hover:bg-white/20 disabled:opacity-30"
              disabled={focus() === stations.length - 1 || mode() !== "room"}
              onClick={() => look(focus() + 1)}
            >
              ›
            </button>
          </nav>
        </div>
      </Show>
      <Show when={current()} keyed>
        {(game) => <GameFrame game={game} />}
      </Show>
    </div>
  );
};

export default Arcade;
