import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show, untrack, type Component } from "solid-js";
import { useNavigate, useSearchParams } from "@solidjs/router";
import HomePill from "../../components/HomePill";
import { dissolve, leave, take } from "../../engine/handoff";
import { pocket } from "../../pocket";
import "./pocket";
import { catalog, type ArcadeGame } from "./catalog";
import type { Room } from "./room/scene";
import { gameStation, homeStation, layout, type Station } from "./room/stations";
import { clearBests, formatDate, formatRecord, readBest, recordBest, storedBest, storedBestDate } from "./scores";
import type { ArcadeHost, ArcadeMeta, ArcadeMount } from "./types";

const games = catalog(
  import.meta.glob<ArcadeMeta>("./games/*/meta.ts", { eager: true, import: "default" }),
  import.meta.glob<ArcadeMount>("./games/*/game.ts", { import: "default" }),
);
const stations = layout(games);
const stationKey = (s: Station) => (s.kind === "game" ? s.game.meta.id : s.kind);
const LAST_STOP = "arcade:last-stop";

function lastStop() {
  const key = sessionStorage.getItem(LAST_STOP);
  const i = stations.findIndex((s) => stationKey(s) === key);
  return i < 0 ? homeStation(stations) : i;
}

const dateOf = (id: string) => {
  const date = storedBestDate(localStorage, id);
  return date ? formatDate(date) : null;
};

type Mode = "room" | "entering" | "game";

const pop = (calm: boolean) => (el: HTMLElement) => {
  if (calm) return;
  queueMicrotask(() =>
    el.animate([{ opacity: 0, transform: "translateY(10px) scale(.94)" }, { opacity: 1, transform: "none" }], { duration: 480, easing: "cubic-bezier(.34,1.56,.64,1)" }),
  );
};

const Arcade: Component = () => {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const current = createMemo(() => games.find((g) => g.meta.id === params.game));
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const opening = untrack(current);
  const arrival = take();
  const [mode, setMode] = createSignal<Mode>(opening ? "game" : "room");
  const [best, setBest] = createSignal(0);
  const [bests, setBests] = createSignal<Record<string, number | null>>(
    Object.fromEntries(games.map((g) => [g.meta.id, storedBest(localStorage, g.meta.id)])),
  );
  const readShowcases = () => Object.fromEntries(games.map((g) => [g.meta.id, g.meta.showcase?.(localStorage)]));
  const [showcases, setShowcases] = createSignal(readShowcases());
  const [roomReady, setRoomReady] = createSignal(false);
  let canvas!: HTMLCanvasElement;
  let shell!: HTMLDivElement;
  let stage!: HTMLDivElement;
  let room: Room | undefined;
  let gone = false;

  const refreshShowcase = (id: string) => {
    const game = games.find((g) => g.meta.id === id)!;
    if (!game.meta.showcase) return;
    const showcase = game.meta.showcase(localStorage);
    setShowcases((all) => ({ ...all, [id]: showcase }));
    room?.setShowcase(id, showcase);
  };

  const exit = () => {
    if ((history.state as { arcadeEntered?: boolean } | null)?.arcadeEntered) history.back();
    else setParams({ game: undefined }, { replace: true });
  };

  const activate = async (i: number) => {
    if (mode() !== "room") return;
    const station = stations[i];
    if (station.kind === "board") {
      if (Object.values(bests()).some((b) => b !== null && b > 0)) {
        room?.coin();
        pocket.give("token");
      }
      return;
    }
    if (station.kind !== "game") return;
    sessionStorage.setItem(LAST_STOP, station.game.meta.id);
    setMode("entering");
    if (room) await room.enter(i);
    if (gone) return;
    setParams({ game: station.game.meta.id });
    history.replaceState({ ...history.state, arcadeEntered: true }, "");
  };

  const reset = () => {
    clearBests(localStorage, games.map((g) => g.meta.id));
    setBests(Object.fromEntries(games.map((g) => [g.meta.id, null])));
    for (const g of games) {
      room?.setScore(g.meta.id, null, null);
      refreshShowcase(g.meta.id);
    }
  };

  onMount(() => {
    import("./room/scene").then(({ createRoom }) => {
      if (gone) return;
      const game = current();
      room = createRoom({
        root: shell,
        canvas,
        stations,
        facing: game ? gameStation(stations, game.meta.id) : lastStop(),
        inside: game ? gameStation(stations, game.meta.id) : -1,
        calm,
        scores: bests(),
        dates: Object.fromEntries(games.map((g) => [g.meta.id, dateOf(g.meta.id)])),
        showcases: showcases(),
        arrival: game ? null : arrival,
        onActivate: (i) => void activate(i),
        onReset: reset,
        handoff: (route, h) => leave(navigate, route, h, canvas),
        rendered: dissolve,
      });
      if (import.meta.env.DEV) (window as unknown as { __arcade: Room["probe"] }).__arcade = room.probe;
      if (game) room.setPaused(true, !game.meta.sharedAudio);
      setRoomReady(true);
    });
  });

  createEffect(
    on(current, (game, previous) => {
      if (game) {
        if (mode() !== "entering") room?.inside(gameStation(stations, game.meta.id));
        setMode("game");
        room?.setPaused(true, !game.meta.sharedAudio);
      } else if (previous) {
        for (const g of games) refreshShowcase(g.meta.id);
        setMode("room");
        room?.setPaused(false, false);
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
        room?.setScore(id, score, dateOf(id));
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
    if (params.game && !current()) setParams({ game: undefined }, { replace: true });
  });

  createEffect(() => {
    const game = current();
    const previous = document.title;
    document.title = game ? `${game.meta.title} · Arcade · Addison Goolsbee` : "Arcade · Addison Goolsbee";
    onCleanup(() => (document.title = previous));
  });

  const onKey = (e: KeyboardEvent) => {
    if (mode() === "game" && e.code === "Escape" && !e.metaKey && !e.ctrlKey && !e.altKey) exit();
  };
  window.addEventListener("keydown", onKey);
  onCleanup(() => {
    gone = true;
    window.removeEventListener("keydown", onKey);
    room?.dispose();
    if (import.meta.env.DEV) delete (window as unknown as { __arcade?: unknown }).__arcade;
  });

  const Scores = () => (
    <div class="sr-only">
      <table data-testid="arcade-scores">
        <caption>Your best run on every cabinet, kept in this browser</caption>
        <thead>
          <tr>
            <th scope="col">Game</th>
            <th scope="col">Best</th>
            <th scope="col">Set</th>
          </tr>
        </thead>
        <tbody>
          <For each={games}>
            {(g) => {
              const record = () => bests()[g.meta.id];
              return (
                <tr>
                  <th scope="row">{g.meta.title}</th>
                  <Show when={record() !== null} fallback={<td colSpan={2}>Not played</td>}>
                    <td>{formatRecord(record()!, g.meta.unit)}</td>
                    <td>{dateOf(g.meta.id) ?? ""}</td>
                  </Show>
                </tr>
              );
            }}
          </For>
        </tbody>
      </table>
      <For each={games}>
        {(g) => (
          <Show when={showcases()[g.meta.id]}>
            {(sc) => (
              <p data-testid="arcade-showcase">
                {g.meta.title}: {sc().title} {sc().caption}
              </p>
            )}
          </Show>
        )}
      </For>
      <Show when={Object.values(bests()).some((b) => b !== null)}>
        <button data-testid="arcade-reset" type="button" onClick={reset}>
          Reset scores
        </button>
      </Show>
    </div>
  );

  const GameFrame = (props: { game: ArcadeGame }) => {
    const meta = props.game.meta;
    return (
      <div ref={pop(calm)} class="sky absolute inset-0 z-20 flex flex-col bg-space">
        <header class="grid h-[132px] shrink-0 grid-cols-[1fr_auto] grid-rows-[48px_1fr] items-center gap-x-2 px-2 sm:h-16 sm:grid-cols-[1fr_auto_1fr] sm:grid-rows-1 sm:px-6 2xl:h-24">
          <button
            data-testid="arcade-exit"
            onClick={exit}
            class="press col-start-1 row-start-1 justify-self-start rounded-full bg-white/10 px-4 py-1.5 text-sm font-bold text-starlight hover:bg-white/20 sm:text-base 2xl:px-6 2xl:py-2.5 2xl:text-xl"
          >
            ← Arcade
          </button>
          <span
            class="col-span-2 row-start-2 max-w-[calc(100%-80px)] justify-self-start pl-2 text-4xl sm:truncate font-bold sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:max-w-none sm:justify-self-center sm:pl-0 sm:text-3xl 2xl:text-5xl"
            style={{ color: meta.accent, "text-shadow": `0 0 20px ${meta.accent}88` }}
          >
            {meta.title}
          </span>
          <span class="col-start-2 row-start-1 justify-self-end rounded-full bg-white/10 px-4 py-1.5 text-sm font-bold sm:col-start-3 sm:text-base 2xl:px-6 2xl:py-2.5 2xl:text-xl">
            Best <span data-testid="arcade-best">{best()}</span>
          </span>
        </header>
        <div
          class="relative mx-1.5 mb-1.5 flex-1 rounded-[24px] p-[3px] sm:mx-6 sm:mb-6"
          style={{
            background: `linear-gradient(160deg, ${meta.accent}, #2dd4bf55 45%, ${meta.accent}aa)`,
            "box-shadow": `0 0 60px -10px ${meta.accent}aa, 0 30px 80px -20px #000`,
          }}
        >
          <div ref={stage} data-testid="arcade-stage" class="absolute inset-[3px] overflow-hidden rounded-[21px] bg-space" />
        </div>
      </div>
    );
  };

  return (
    <div
      ref={shell}
      data-testid="arcade"
      data-game={current()?.meta.id ?? ""}
      data-mode={mode()}
      data-room={roomReady() ? "ready" : "loading"}
      class="sky fixed inset-0 select-none overflow-hidden font-display text-starlight"
    >
      <canvas ref={canvas} data-testid="arcade-room" aria-hidden="true" class="absolute inset-0 h-full w-full touch-none" />
      <Show when={!current()}>
        <div class="pointer-events-none absolute inset-x-0 top-0 z-10 p-3 transition-opacity duration-300 sm:p-5" classList={{ "opacity-0": mode() === "entering" }}>
          <HomePill
            scene={() => shell}
            toward="berry"
            testid="arcade-home"
            class="press pointer-events-auto inline-block rounded-full bg-moonlit px-4 py-2 text-base font-bold text-ink hover:scale-105 2xl:px-6 2xl:py-3 2xl:text-xl"
          >
            ← Home
          </HomePill>
        </div>
        <Scores />
      </Show>
      <Show when={current()} keyed>
        {(game) => <GameFrame game={game} />}
      </Show>
    </div>
  );
};

export default Arcade;
