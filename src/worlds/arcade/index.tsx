import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show, untrack, type Component } from "solid-js";
import { A, useNavigate, useSearchParams } from "@solidjs/router";
import { pocket } from "../../pocket";
import { catalog, type ArcadeGame } from "./catalog";
import type { Room } from "./room/scene";
import { gameStation, homeStation, layout, type Station } from "./room/stations";
import { clearBests, formatDate, formatRecord, readBest, recordBest, storedBest, storedBestDate } from "./scores";
import type { ArcadeHost, ArcadeMeta, ArcadeMount, ArcadeShowcase } from "./types";

const games = catalog(
  import.meta.glob<ArcadeMeta>("./games/*/meta.ts", { eager: true, import: "default" }),
  import.meta.glob<ArcadeMount>("./games/*/game.ts", { import: "default" }),
);
const stations = layout(games);
const stationKey = (s: Station) => (s.kind === "game" ? s.game.meta.id : s.kind);
const SPRING = "cubic-bezier(.34,1.56,.64,1)";
const TEAL = "#2dd4bf";
const GOLD = "#ffcf3f";

const stopTitle = (s: Station) => (s.kind === "game" ? s.game.meta.title : s.kind === "door" ? "Home" : "High scores");
const stopColor = (s: Station) => (s.kind === "game" ? s.game.meta.accent : s.kind === "door" ? TEAL : GOLD);
const stopTestId = (s: Station) => (s.kind === "game" ? `arcade-pick-${s.game.meta.id}` : `arcade-stop-${s.kind}`);

const LAST_STOP = "arcade:last-stop";

function savedStop() {
  const key = (history.state as { arcadeStop?: string } | null)?.arcadeStop ?? sessionStorage.getItem(LAST_STOP) ?? undefined;
  const i = stations.findIndex((s) => stationKey(s) === key);
  return i < 0 ? null : i;
}

type Mode = "room" | "entering" | "game";

const pop = (calm: boolean) => (el: HTMLElement) => {
  if (calm) return;
  queueMicrotask(() =>
    el.animate([{ opacity: 0, transform: "translateY(10px) scale(.94)" }, { opacity: 1, transform: "none" }], { duration: 480, easing: SPRING }),
  );
};

const StopIcon = (props: { station: Station; color: string }) => {
  const glow = { filter: `drop-shadow(0 0 6px ${props.color})` };
  if (props.station.kind === "game")
    return <span class="h-3 w-3 rounded-full" style={{ background: props.color, "box-shadow": `0 0 10px ${props.color}` }} />;
  return (
    <svg viewBox="0 0 20 20" class="h-[18px] w-[18px]" fill="none" stroke={props.color} stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" style={glow} aria-hidden="true">
      {props.station.kind === "door" ? (
        <path d="M3 9.5 10 3l7 6.5M5.5 8v9h9V8" />
      ) : (
        <path d="M6 3h8v4a4 4 0 0 1-8 0V3Zm0 1.5H3.5A2.5 2.5 0 0 0 6 8M14 4.5h2.5A2.5 2.5 0 0 1 14 8M10 11v3m-3.5 3h7" />
      )}
    </svg>
  );
};

const Arcade: Component = () => {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const current = createMemo(() => games.find((g) => g.meta.id === params.game));
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const opening = untrack(current);
  const saved = opening ? null : savedStop();
  const [focus, setFocus] = createSignal(opening ? gameStation(stations, opening.meta.id) : saved ?? Math.max(0, homeStation(stations)));
  const [mode, setMode] = createSignal<Mode>(opening ? "game" : "room");
  const [best, setBest] = createSignal(0);
  const [bests, setBests] = createSignal<Record<string, number | null>>(
    Object.fromEntries(games.map((g) => [g.meta.id, storedBest(localStorage, g.meta.id)])),
  );
  const readShowcases = () => Object.fromEntries(games.map((g) => [g.meta.id, g.meta.showcase?.(localStorage)]));
  const [showcases, setShowcases] = createSignal<Record<string, ArcadeShowcase | undefined>>(readShowcases());
  const refreshShowcase = (id: string) => {
    const game = games.find((g) => g.meta.id === id)!;
    if (!game.meta.showcase) return;
    const showcase = game.meta.showcase(localStorage);
    setShowcases((all) => ({ ...all, [id]: showcase }));
    room?.setShowcase(id, showcase);
  };
  const [roomReady, setRoomReady] = createSignal(false);
  const [hover, setHover] = createSignal<{ i: number; x: number; y: number } | null>(null);
  let canvas!: HTMLCanvasElement;
  let stage!: HTMLDivElement;
  let room: Room | undefined;
  let dock!: HTMLDivElement;
  let gone = false;

  const exit = () => setParams({ game: undefined }, { replace: true });

  const look = (i: number) => {
    const next = Math.min(stations.length - 1, Math.max(0, i));
    setFocus(next);
    room?.focus(next);
  };

  const step = (delta: number) => look((focus() + delta + stations.length) % stations.length);

  const activate = async (i: number) => {
    if (mode() !== "room") return;
    const station = stations[i];
    look(i);
    if (station.kind === "board") {
      if (Object.values(bests()).some((b) => b !== null && b > 0)) {
        room?.unlock();
        room?.coin();
        pocket.give("token");
      }
      return;
    }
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
        intro: saved === null,
        scores: bests(),
        showcases: showcases(),
        onFocus: setFocus,
        onActivate: activate,
        onHover: (i, x, y) => setHover(i < 0 ? null : { i, x, y }),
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
        for (const g of games) refreshShowcase(g.meta.id);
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
        refreshShowcase(id);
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

  createEffect(() => {
    const game = current();
    if (params.game && !game) setParams({ game: undefined }, { replace: true });
  });

  createEffect(() => {
    const game = current();
    const previous = document.title;
    document.title = game ? `${game.meta.title} · Arcade · Addison Goolsbee` : "Arcade · Addison Goolsbee";
    onCleanup(() => (document.title = previous));
  });

  createEffect(
    on(focus, (i) => {
      const key = stationKey(stations[i]);
      sessionStorage.setItem(LAST_STOP, key);
      history.replaceState({ ...history.state, arcadeStop: key }, "");
      const chip = dock?.children[i] as HTMLElement | undefined;
      if (!chip) return;
      dock.scrollTo({ left: chip.offsetLeft - (dock.clientWidth - chip.offsetWidth) / 2, behavior: calm ? "auto" : "smooth" });
      if (dock.contains(document.activeElement) && document.activeElement !== chip) chip.focus({ preventScroll: true });
    }),
  );

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (mode() === "game") {
      if (e.code === "Escape") exit();
      return;
    }
    if (mode() !== "room") return;
    const onControl = (e.target as HTMLElement).closest?.("button, a, input");
    if (e.code === "ArrowLeft" || e.code === "KeyA") step(-1);
    else if (e.code === "ArrowRight" || e.code === "KeyD") step(1);
    else if (!onControl && (e.code === "Enter" || e.code === "Space")) void activate(focus());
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

  const anyPlayed = () => Object.values(bests()).some((b) => b !== null);
  const reset = () => {
    clearBests(localStorage, games.map((g) => g.meta.id));
    setBests(Object.fromEntries(games.map((g) => [g.meta.id, null])));
    for (const g of games) {
      room?.setScore(g.meta.id, null);
      refreshShowcase(g.meta.id);
    }
  };

  const Scores = () => (
    <div class="mt-2 min-w-[15rem]">
      <table data-testid="arcade-scores" class="w-full text-left font-sans text-sm sm:text-base">
        <caption class="sr-only">Your best run on every cabinet, kept in this browser</caption>
        <thead class="text-xs uppercase tracking-wider text-starlight/55">
          <tr>
            <th scope="col" class="py-1 pr-4 font-semibold">Game</th>
            <th scope="col" class="py-1 pr-3 text-right font-semibold">Best</th>
            <th scope="col" class="py-1 font-semibold">Set</th>
          </tr>
        </thead>
        <tbody>
          <For each={games} fallback={<tr><td colSpan={3} class="py-2 text-starlight/60">No cabinets yet</td></tr>}>
            {(g) => {
              const record = () => bests()[g.meta.id];
              const date = () => storedBestDate(localStorage, g.meta.id);
              return (
                <tr class="border-t border-white/10">
                  <th scope="row" class="py-1.5 pr-4 font-display text-base font-bold sm:text-lg" style={{ color: g.meta.accent }}>
                    {g.meta.title}
                  </th>
                  <Show
                    when={record() !== null}
                    fallback={
                      <td colSpan={2} class="py-1.5 text-right italic text-starlight/50">
                        Not played
                      </td>
                    }
                  >
                    <td class="whitespace-nowrap py-1.5 pr-3 text-right font-display text-base font-bold tabular-nums sm:text-lg">
                      {formatRecord(record()!, g.meta.unit)}
                    </td>
                    <td class="py-1.5 text-starlight/60">{date() ? formatDate(date()!) : "—"}</td>
                  </Show>
                </tr>
              );
            }}
          </For>
        </tbody>
      </table>
      <div class="mt-2 flex items-center justify-between gap-3">
        <span class="font-sans text-xs text-starlight/45">Saved in this browser only</span>
        <Show when={anyPlayed()}>
          <button
            data-testid="arcade-reset"
            class="press pointer-events-auto rounded-full bg-white/10 px-3 py-1 font-sans text-xs font-bold text-starlight/80 hover:bg-white/20"
            onClick={reset}
          >
            Reset scores
          </button>
        </Show>
      </div>
    </div>
  );

  const Caption = (props: { station: Station }) => {
    const s = props.station;
    const meta = s.kind === "game" ? s.game.meta : null;
    const line = meta ? meta.tagline : s.kind === "door" ? "Step through to addisongoolsbee.com" : null;
    const color = stopColor(s);
    const record = () => (meta ? bests()[meta.id] : null);
    const showcase = () => (meta ? showcases()[meta.id] : undefined);
    return (
      <div
        ref={pop(calm)}
        class="pointer-events-auto mx-3 flex max-w-[calc(100vw-1.5rem)] flex-col items-center gap-3 rounded-3xl bg-space/80 px-5 py-4 shadow-float backdrop-blur-sm [@media(max-height:640px)]:gap-2 [@media(max-height:640px)]:py-3 sm:flex-row sm:gap-6 sm:bg-space/60 sm:px-7 2xl:gap-9 2xl:px-10 2xl:py-6"
      >
        <div class="text-center sm:text-left">
          <h1 class="text-3xl font-bold leading-tight sm:text-4xl 2xl:text-6xl" style={{ color, "text-shadow": `0 0 24px ${color}99, 0 2px 0 #05070f` }}>
            {stopTitle(s)}
          </h1>
          <Show when={line}>
            <p class="max-w-md font-sans text-[15px] leading-snug text-starlight/85 [@media(max-height:640px)]:line-clamp-2 sm:text-base 2xl:max-w-xl 2xl:text-xl">
              {line}
              <Show when={meta && record() !== null}>
                <span class="ml-2 whitespace-nowrap font-bold text-starlight/60">· best {formatRecord(record()!, meta!.unit)}</span>
              </Show>
            </p>
          </Show>
          <Show when={showcase()}>
            {(sc) => (
              <p data-testid="arcade-showcase" class="mt-1 max-w-md font-sans text-sm leading-snug text-starlight/70 [@media(max-height:640px)]:line-clamp-1">
                <span class="font-display font-bold" style={{ color }}>
                  {sc().title}
                </span>
                <span class="ml-1.5">{sc().caption}</span>
              </p>
            )}
          </Show>
          <Show when={s.kind === "board"}>
            <Scores />
          </Show>
        </div>
        <Show when={s.kind !== "board"}>
          <button
            data-testid="arcade-play"
            class="press pointer-events-auto shrink-0 rounded-full px-7 py-2.5 text-lg font-bold text-ink hover:scale-105 active:scale-95 2xl:px-10 2xl:py-4 2xl:text-2xl"
            style={{ background: color, "--shadow": "0,0,0" }}
            onClick={() => void activate(focus())}
          >
            {meta ? "Play" : "Go home"}
            <Show when={!touch}>
              <span class="ml-2 rounded-md bg-ink/15 px-1.5 py-0.5 text-sm 2xl:text-lg">Enter</span>
            </Show>
          </button>
        </Show>
      </div>
    );
  };

  const GameFrame = (props: { game: ArcadeGame }) => {
    const meta = props.game.meta;
    return (
      <div ref={pop(calm)} class="sky absolute inset-0 z-20 flex flex-col bg-space">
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
        <Show when={touch ? meta.touchControls : `${meta.controls} · Esc to leave`}>
          {(hint) => (
            <footer
              data-testid="arcade-controls"
              class="flex h-10 shrink-0 items-center justify-center px-4 text-center font-sans text-xs text-starlight/70 sm:h-12 sm:text-sm"
            >
              {hint()}
            </footer>
          )}
        </Show>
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
              class="press pointer-events-auto rounded-full bg-moonlit px-4 py-2 text-base font-bold text-ink hover:scale-105 2xl:px-6 2xl:py-3 2xl:text-xl"
            >
              ← Home
            </A>
            <span
              data-testid="arcade-hint"
              class="font-sans text-xs text-starlight/60 sm:text-sm 2xl:text-lg"
              classList={{ hidden: !touch, "sm:block": true }}
            >
              {touch ? "Swipe to look · tap a cabinet to play" : "Move the mouse to look · click a cabinet to play"}
            </span>
          </div>
          <div class="absolute inset-x-0 bottom-[4.25rem] flex justify-center sm:bottom-24">
            <Show when={focused()} keyed>
              {(station) => <Caption station={station} />}
            </Show>
          </div>
          <nav aria-label="Arcade stops" class="absolute inset-x-0 bottom-3 flex items-center justify-center gap-1.5 px-2 sm:bottom-6 sm:gap-2">
            <button
              aria-label="Previous stop"
              class="pointer-events-auto grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 text-xl font-bold hover:bg-white/20 disabled:opacity-30 sm:h-11 sm:w-11 2xl:h-14 2xl:w-14 2xl:text-3xl"
              disabled={mode() !== "room"}
              onClick={() => step(-1)}
            >
              ‹
            </button>
            <div ref={dock} style={{ "scrollbar-width": "none" }} class="flex min-w-0 items-center gap-1 overflow-x-auto px-0.5 py-1.5 sm:gap-2 sm:px-1">
              <For each={stations}>
                {(station, index) => {
                  const selected = () => focus() === index();
                  const color = stopColor(station);
                  return (
                    <button
                      data-testid={stopTestId(station)}
                      aria-label={stopTitle(station)}
                      aria-current={selected() ? "true" : undefined}
                      tabIndex={selected() ? 0 : -1}
                      class="pointer-events-auto flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-full border-2 text-sm font-bold transition-[transform,background-color] duration-300 ease-spring sm:h-11 sm:w-auto sm:px-4 sm:text-base 2xl:h-14 2xl:gap-3 2xl:px-6 2xl:text-xl"
                      classList={{ "scale-110": selected() }}
                      style={{
                        "border-color": selected() ? color : "rgba(232,237,255,0.15)",
                        background: selected() ? `${color}40` : "rgba(5,7,15,0.6)",
                      }}
                      onClick={() => (selected() ? void activate(index()) : mode() === "room" && look(index()))}
                    >
                      <StopIcon station={station} color={color} />
                      <span class="hidden sm:inline">{stopTitle(station)}</span>
                    </button>
                  );
                }}
              </For>
            </div>
            <button
              aria-label="Next stop"
              class="pointer-events-auto grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 text-xl font-bold hover:bg-white/20 disabled:opacity-30 sm:h-11 sm:w-11 2xl:h-14 2xl:w-14 2xl:text-3xl"
              disabled={mode() !== "room"}
              onClick={() => step(1)}
            >
              ›
            </button>
          </nav>
        </div>
      </Show>
      <Show when={mode() === "room" && !current() && hover()}>
        {(h) => {
          const station = () => stations[h().i];
          const action = () => (station().kind === "game" ? "click to play" : station().kind === "door" ? "click to go home" : "click to read");
          return (
            <div
              data-testid="arcade-hover"
              class="pointer-events-none absolute z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-space/85 px-3.5 py-1 text-base font-bold shadow-float"
              style={{ left: `clamp(8rem, ${h().x}px, calc(100vw - 8rem))`, top: `${h().y + 24}px`, color: stopColor(station()) }}
            >
              {stopTitle(station())}
              <span class="ml-1.5 font-sans text-sm font-semibold text-starlight/70">· {action()}</span>
            </div>
          );
        }}
      </Show>
      <Show when={current()} keyed>
        {(game) => <GameFrame game={game} />}
      </Show>
    </div>
  );
};

export default Arcade;
