import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show, untrack, type Component } from "solid-js";
import { useNavigate, useSearchParams } from "@solidjs/router";
import HomePill from "../../components/HomePill";
import { dissolve, leave, take } from "../../engine/handoff";
import { pocket } from "../../pocket";
import { KEYS } from "../../secrets/keys";
import "./pocket";
import { catalog, type ArcadeGame } from "./catalog";
import { Board } from "./Board";
import { Legend, legendSize } from "./Legend";
import { createLocks } from "./locks";
import { withRewards } from "./rewards";
import type { Room } from "./room/scene";
import { headerBeside, screenSize } from "./room/screen";
import { gameStation, homeStation, layout, type Station } from "./room/stations";
import { clearBests, formatDate, formatRecord, readBest, recordBest, storedBest, storedBestDate } from "./scores";
import type { ArcadeHost, ArcadeLegend, ArcadeMeta, ArcadeMount } from "./types";

function devStubs(): ArcadeGame[] {
  const w = window as unknown as { __arcadeStubs?: number; __arcadeStubFrames?: number };
  const mount: ArcadeMount = (root) => {
    root.dataset.stub = "running";
    return () => delete root.dataset.stub;
  };
  const legend = { goal: "A stand-in.", keys: [{ input: ["space" as const], does: "go" }], touch: [] };
  const accent = (i: number) => ["#ff4d6d", "#2dd4bf", "#ffcf3f", "#6fb8ff", "#b98cff", "#7fe283"][i % 6];
  const stubs = Array.from({ length: w.__arcadeStubs ?? 0 }, (_, i) => ({
    meta: { id: `stub-${i}`, title: `Stub ${String(i).padStart(2, "0")}`, accent: accent(i), legend },
    load: () => Promise.resolve(mount),
  }));
  const frames = Array.from({ length: w.__arcadeStubFrames ?? 0 }, (_, i) => ({
    meta: { id: `stub-frame-${i}`, title: `Frame ${i}`, accent: accent(i + 3), legend, frame: `/arcade-games/stub-frame-${i}/index.html` },
    load: () => import("./room/frame").then((m) => m.frameMount(`/arcade-games/stub-frame-${i}/index.html`)),
  }));
  return [...stubs, ...frames];
}

declare const __ARCADE_BUILDS__: string[];
declare const __ARCADE_ATTRACT__: string[];

const games = [
  ...withRewards(
    catalog(
      import.meta.glob<ArcadeMeta>("./games/*/meta.ts", { eager: true, import: "default" }),
      import.meta.glob<ArcadeMount>("./games/*/game.ts", { import: "default" }),
      new Set(__ARCADE_BUILDS__),
    ),
  ),
  ...(import.meta.env.DEV ? devStubs() : []),
];
const stations = layout(games, (id) => (KEYS as readonly string[]).includes(id));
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

const CLAW_LEGEND: ArcadeLegend = {
  goal: "Put the claw's shadow on a prize and drop. Three tries a coin.",
  keys: [
    { input: ["arrows", "wasd"], does: "move the claw" },
    { input: ["mouse"], does: "move the claw" },
    { input: ["space", "click"], does: "drop" },
  ],
  touch: [
    { input: ["drag"], does: "move the claw" },
    { input: ["tap"], does: "drop" },
  ],
};

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const coarse = () => window.matchMedia("(pointer: coarse)").matches;

function hostFor(meta: ArcadeMeta, exit: () => void, scored: (score: number) => void, legend: (open: boolean) => void): ArcadeHost {
  return {
    reducedMotion: calm(),
    touch: coarse(),
    best: () => readBest(localStorage, meta.id),
    record: () => storedBest(localStorage, meta.id),
    submit: (score) => {
      if (recordBest(localStorage, meta.id, score, Date.now(), meta.order)) scored(score);
    },
    exit,
    legend,
  };
}

function play(game: ArcadeGame, root: HTMLElement, host: ArcadeHost) {
  let unmount: (() => void) | undefined;
  let left = false;
  game.load().then((mount) => {
    if (!left) unmount = mount(root, host);
  });
  return () => {
    left = true;
    unmount?.();
  };
}

const MODIFIERS = new Set(["Shift", "Control", "Alt", "Meta"]);

const Played: Component<{ game: ArcadeGame; class: string; exit: () => void; scored: (score: number) => void; frame: (el: HTMLDivElement) => void }> = (props) => {
  const meta = props.game.meta;
  const touch = coarse();
  const [open, setOpen] = createSignal(true);
  const [size, setSize] = createSignal(legendSize(0));
  let frame!: HTMLDivElement;
  let stage!: HTMLDivElement;
  onMount(() => {
    stage.dataset.title = meta.title;
    props.frame(frame);
    const ro = new ResizeObserver(() => setSize(legendSize(frame.clientWidth)));
    ro.observe(frame);
    const key = (e: KeyboardEvent) => {
      if (e.code !== "Escape" && !MODIFIERS.has(e.key)) setOpen(false);
    };
    const press = () => setOpen(false);
    window.addEventListener("keydown", key, true);
    stage.addEventListener("pointerdown", press, true);
    const stop = play(props.game, stage, hostFor(meta, props.exit, props.scored, setOpen));
    onCleanup(() => {
      stop();
      ro.disconnect();
      window.removeEventListener("keydown", key, true);
      stage.removeEventListener("pointerdown", press, true);
    });
  });
  return (
    <div ref={frame} class={`overflow-hidden ${props.class}`} style={{ "will-change": "transform" }}>
      <div ref={stage} data-testid="arcade-stage" class="absolute inset-0 overflow-hidden bg-[#04060d]" />
      <Legend title={meta.title} legend={meta.legend} touch={touch} open={open()} size={size()} />
    </div>
  );
};

const Solo: Component<{ game: ArcadeGame }> = (props) => {
  const [best, setBest] = createSignal(storedBest(localStorage, props.game.meta.id));
  const [exited, setExited] = createSignal(false);
  const fit = (el: HTMLDivElement) => {
    const size = screenSize({ width: window.innerWidth, height: window.innerHeight }, props.game.meta.fill);
    el.style.width = `${size.width}px`;
    el.style.height = `${size.height}px`;
  };
  return (
    <div data-testid="arcade-solo" data-game={props.game.meta.id} data-best={best() ?? ""} data-exited={exited()} class="sky fixed inset-0 grid place-items-center bg-space">
      <Played game={props.game} class="relative" exit={() => setExited(true)} scored={setBest} frame={fit} />
    </div>
  );
};

const Arcade: Component = () => {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const locks = createLocks(games.map((g) => g.meta));
  onCleanup(locks.dispose);
  const current = createMemo(() => games.find((g) => g.meta.id === params.game && locks.open(g.meta)));
  const reduced = calm();
  const opening = untrack(current);
  if (opening) locks.see(opening.meta.id);
  const arrival = take();
  const [mode, setMode] = createSignal<Mode>(opening ? "game" : "room");
  const [best, setBest] = createSignal<number | null>(null);
  const [bests, setBests] = createSignal<Record<string, number | null>>(
    Object.fromEntries(games.map((g) => [g.meta.id, storedBest(localStorage, g.meta.id)])),
  );
  const readShowcases = () => Object.fromEntries(games.map((g) => [g.meta.id, g.meta.showcase?.(localStorage)]));
  const [showcases, setShowcases] = createSignal(readShowcases());
  const [roomReady, setRoomReady] = createSignal(false);
  const [clawOn, setClawOn] = createSignal(false);
  const [tries, setTries] = createSignal(0);
  const [boardOpen, setBoardOpen] = createSignal(false);
  const openBoard = (on: boolean) => {
    setBoardOpen(on);
    room?.hold(on);
  };
  const [clawLegend, setClawLegend] = createSignal(false);
  let clawTaught = false;
  let canvas!: HTMLCanvasElement;
  let shell!: HTMLDivElement;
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
    if (!current()) return;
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
      openBoard(true);
      return;
    }
    if (station.kind !== "game") return;
    const id = station.game.meta.id;
    sessionStorage.setItem(LAST_STOP, id);
    setMode("entering");
    setParams({ game: id });
    history.replaceState({ ...history.state, arcadeEntered: true }, "");
    if (room) await room.enter(i);
    if (!gone && current()?.meta.id === id) setMode("game");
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
        calm: reduced,
        scores: bests(),
        dates: Object.fromEntries(games.map((g) => [g.meta.id, dateOf(g.meta.id)])),
        showcases: showcases(),
        veiled: new Set(games.filter((g) => untrack(() => locks.veiled(g.meta))).map((g) => g.meta.id)),
        attract: new Set(__ARCADE_ATTRACT__),
        arrival: game ? null : arrival,
        onActivate: (i) => void activate(i),
        onUnveil: locks.see,
        onReset: reset,
        onClaw: (on) => {
          setClawOn(on);
          setClawLegend(on && !clawTaught);
          clawTaught ||= on;
        },
        onTries: setTries,
        handoff: (route, h) => leave(navigate, route, h, canvas),
        rendered: dissolve,
      });
      if (import.meta.env.DEV) (window as unknown as { __arcade: Room["probe"] }).__arcade = room.probe;
      setRoomReady(true);
    });
  });

  createEffect(
    on(current, (game, previous) => {
      if (game) {
        if (mode() !== "entering") {
          room?.inside(gameStation(stations, game.meta.id));
          setMode("game");
        }
      } else if (previous) {
        for (const g of games) refreshShowcase(g.meta.id);
        setMode("room");
        room?.leave();
      }
    }),
  );

  createEffect(() => {
    if (params.game && !current()) setParams({ game: undefined }, { replace: true });
  });

  createEffect(() => {
    if (!roomReady()) return;
    for (const g of games) if (locks.open(g.meta) && locks.veiled(g.meta)) room!.unveil(g.meta.id);
  });

  createEffect(() => {
    const game = current();
    const previous = document.title;
    document.title = game ? `${game.meta.title} · Arcade · Addison Goolsbee` : "Arcade · Addison Goolsbee";
    onCleanup(() => (document.title = previous));
  });

  const closeClawLegend = (e: Event) => {
    if (e instanceof KeyboardEvent && (e.code === "Escape" || MODIFIERS.has(e.key))) return;
    if (clawLegend()) setClawLegend(false);
  };
  window.addEventListener("keydown", closeClawLegend, true);
  window.addEventListener("pointerdown", closeClawLegend, true);
  onCleanup(() => {
    window.removeEventListener("keydown", closeClawLegend, true);
    window.removeEventListener("pointerdown", closeClawLegend, true);
  });

  const onKey = (e: KeyboardEvent) => {
    if (boardOpen() && e.code === "Escape") openBoard(false);
    if (current() && e.code === "Escape" && !e.metaKey && !e.ctrlKey && !e.altKey) exit();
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
                <Show when={!locks.veiled(g.meta)}>
                  <tr>
                    <th scope="row">{g.meta.title}</th>
                    <Show when={record() !== null} fallback={<td colSpan={2}>Not played</td>}>
                      <td>{formatRecord(record()!, g.meta.unit)}</td>
                      <td>{dateOf(g.meta.id) ?? ""}</td>
                    </Show>
                  </tr>
                </Show>
              );
            }}
          </For>
        </tbody>
      </table>
      <For each={games}>
        {(g) => (
          <Show when={!locks.veiled(g.meta) && showcases()[g.meta.id]}>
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

  const Screen = (props: { game: ArcadeGame }) => {
    const meta = props.game.meta;
    setBest(storedBest(localStorage, meta.id));
    const view = () => ({ width: window.innerWidth, height: window.innerHeight });
    const [beside, setBeside] = createSignal(headerBeside(view(), meta.fill));
    const fit = () => setBeside(headerBeside(view(), meta.fill));
    window.addEventListener("resize", fit);
    onCleanup(() => window.removeEventListener("resize", fit));
    const scored = (score: number) => {
      setBest(score);
      setBests((all) => ({ ...all, [meta.id]: score }));
      room?.setScore(meta.id, score, dateOf(meta.id));
      refreshShowcase(meta.id);
    };
    const mounted = (frame: HTMLDivElement) => {
      room!.screen(frame, gameStation(stations, meta.id), meta.fill);
      room!.playing(true, !meta.sharedAudio);
    };
    createEffect(() => {
      const on = mode() === "game";
      const t = setTimeout(() => room?.cover(on), on ? 320 : 0);
      onCleanup(() => clearTimeout(t));
    });
    onCleanup(() => {
      room?.cover(false);
      room?.screen(null);
      room?.playing(false, false);
    });
    return (
      <>
        <div
          data-testid="arcade-backdrop"
          onPointerDown={exit}
          class="absolute inset-0 z-[5] bg-[#04060d] transition-opacity duration-300"
          classList={{ "opacity-0 pointer-events-none": mode() !== "game" }}
        />
        <Played game={props.game} class="absolute left-0 top-0 z-10" exit={exit} scored={scored} frame={mounted} />
        <div class="pointer-events-none absolute inset-x-0 top-0 z-20 flex gap-2 p-3 sm:p-5" classList={{ "flex-col items-start": beside(), "items-center": !beside() }}>
          <button
            data-testid="arcade-exit"
            onClick={exit}
            class="press pointer-events-auto rounded-full bg-moonlit px-4 py-2 text-base font-bold text-ink hover:scale-105 2xl:px-6 2xl:py-3 2xl:text-xl"
          >
            ← Arcade
          </button>
          <Show when={best() !== null}>
            <span class="rounded-full bg-white/10 px-4 py-1.5 text-sm font-bold sm:text-base 2xl:px-6 2xl:py-2.5 2xl:text-xl" style={{ color: meta.accent }}>
              Best <span data-testid="arcade-best">{best()}</span>
            </span>
          </Show>
        </div>
      </>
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
      <canvas
        ref={canvas}
        data-testid="arcade-room"
        aria-hidden="true"
        class="absolute inset-0 h-full w-full touch-none"
        onPointerDown={() => mode() === "game" && exit()}
      />
      <Show when={boardOpen()}>
        <Board
          rows={stations.flatMap((s) => (s.kind === "game" && !locks.veiled(s.game.meta) ? [{ id: s.game.meta.id, title: s.game.meta.title, accent: s.game.meta.accent, unit: s.game.meta.unit, best: bests()[s.game.meta.id], date: dateOf(s.game.meta.id) }] : []))}
          close={() => openBoard(false)}
        />
      </Show>
      <Show when={clawOn()}>
        <div data-testid="arcade-claw" class="pointer-events-none absolute inset-0 z-10">
          <div class="absolute inset-x-0 top-0 flex items-center gap-3 p-3 sm:p-5">
            <button
              data-testid="arcade-claw-exit"
              onClick={() => room?.leaveClaw()}
              class="press pointer-events-auto rounded-full bg-moonlit px-4 py-2 text-base font-bold text-ink hover:scale-105 2xl:px-6 2xl:py-3 2xl:text-xl"
            >
              ← Back
            </button>
            <span data-testid="arcade-claw-tries" data-tries={tries()} class="rounded-full bg-moonlit px-4 py-2 text-base font-bold text-ink 2xl:px-6 2xl:py-3 2xl:text-xl">
              {tries() === 1 ? "1 try left" : `${tries()} tries left`}
            </span>
          </div>
          <div class="absolute inset-x-0 bottom-[6%] mx-auto h-[min(60vh,440px)] w-[min(92vw,560px)]">
            <Legend title="Claw machine" legend={CLAW_LEGEND} touch={coarse()} open={clawLegend()} size={legendSize(Math.min(window.innerWidth, 560))} />
          </div>
        </div>
      </Show>
      <Show when={!current() && !clawOn()}>
        <div class="pointer-events-none absolute inset-x-0 top-0 z-10 p-3 transition-opacity duration-300 sm:p-5" classList={{ "opacity-0": mode() === "entering" }}>
          <HomePill scene={() => shell} testid="arcade-home" />
        </div>
        <Scores />
      </Show>
      <Show when={roomReady() && current()} keyed>
        {(game) => <Screen game={game} />}
      </Show>
    </div>
  );
};

const Entry: Component = () => {
  const [params] = useSearchParams();
  const solo = import.meta.env.DEV ? games.find((g) => g.meta.id === params.solo) : undefined;
  return solo ? <Solo game={solo} /> : <Arcade />;
};

export default Entry;
