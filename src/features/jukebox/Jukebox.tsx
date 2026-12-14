import { createEffect, createSignal, For, on, onCleanup, onMount, Show } from "solid-js";
import { muted, setMuted } from "../../engine/audio/context";
import { sfx } from "../../engine/sound";
import { SpeakerGlyph } from "../../engine/sound/Speaker";
import { ramps } from "../../palette";
import { nowPlaying, playSong, stopSong } from "./player";
import { fresh, lastAdded, seenSongs, songs } from "./songs";

export const [jukeboxOpen, setJukeboxOpen] = createSignal(false);

const gold = ramps.gold;
const teal = ramps.teal;

const HORN: [string, string][] = [
  ["30.2,32.3 36,16.3 36.8,7.9 36.6,11.8", gold[1]],
  ["36,16.3 36.8,7.9 36.6,11.8", gold[0]],
  ["30.2,32.3 36.6,11.8 40.2,17.6 31.5,33.5", gold[2]],
  ["31.5,33.5 40.2,17.6 46.2,22.9", gold[2]],
  ["31.5,33.5 46.2,22.9 52.4,25.8 32.8,34.7", gold[3]],
  ["32.8,34.7 52.4,25.8 56.2,25.1 48,26.9", gold[4]],
];
const HORN_EDGE = "30.2,32.3 36,16.3 36.8,7.9 40.6,7.2 46.8,10.1 52.8,15.4 56.4,21.2 56.2,25.1 48,26.9 32.8,34.7";
const MOUTH = "56.2,25.1 56.4,21.2 52.8,15.4 46.8,10.1 40.6,7.2 36.8,7.9 36.6,11.8 40.2,17.6 46.2,22.9 52.4,25.8";
const MOUTH_BACK = "56.4,21.2 52.8,15.4 46.8,10.1 40.6,7.2 36.8,7.9 44,15.8";
const THROAT = "43.4,17.3 45.6,15.4 47.2,17.3 45,19.2";
const NECK = "29.6,31.6 33.4,35.2 28.2,42.4 24.6,41.6";
const BOX: [string, string][] = [
  ["11,41.5 45,41.5 42,46.5 8,46.5", teal[2]],
  ["8,46.5 42,46.5 8,57", teal[5]],
  ["42,46.5 42,57 8,57", teal[7]],
  ["42,46.5 45,41.5 45,52 42,57", teal[9]],
];
const BOX_EDGE = "8,46.5 11,41.5 45,41.5 45,52 42,57 8,57";
const RECORD = "14,44 18,42.6 24,42.1 30,42.6 34,44 30,45.4 24,45.9 18,45.4";

function Gramophone() {
  return (
    <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
      {BOX.map(([points, fill]) => (
        <polygon points={points} fill={fill} stroke={fill} stroke-width="0.6" stroke-linejoin="round" />
      ))}
      <polygon class="jb-edge" points={BOX_EDGE} />
      <polygon class="jb-record" points={RECORD} />
      <polygon class="jb-label" points="22.4,44 24,43.4 25.6,44 24,44.6" />
      <polyline class="jb-crank" points="45,47 50,47 50,51.5" fill="none" />
      <polygon class="jb-knob" points="48.6,51 50,50 51.4,51 51.4,53 50,54 48.6,53" />
      <polygon class="jb-neck" points={NECK} />
      {HORN.map(([points, fill]) => (
        <polygon points={points} fill={fill} stroke={fill} stroke-width="0.6" stroke-linejoin="round" />
      ))}
      <polygon class="jb-mouth" points={MOUTH} />
      <polygon class="jb-mouth-back" points={MOUTH_BACK} />
      <polygon class="jb-throat" points={THROAT} />
      <polygon class="jb-rim" points={MOUTH} />
      <polygon class="jb-edge" points={HORN_EDGE} />
    </svg>
  );
}

export function JukeboxButton() {
  const [shines, setShines] = createSignal(fresh().length ? 1 : 0);
  createEffect(
    on(
      lastAdded,
      (a) => {
        if (!a) return;
        setShines((n) => n + 1);
        sfx("jukebox.add");
      },
      { defer: true },
    ),
  );
  const label = () => `Jukebox, ${songs().length} songs${muted() ? ", sound off" : ""}`;
  return (
    <button
      type="button"
      class="jb-button"
      classList={{ "jb-open": jukeboxOpen() }}
      data-testid="jukebox"
      data-shines={shines()}
      data-fresh={fresh().length}
      aria-label={label()}
      aria-expanded={jukeboxOpen()}
      on:pointerdown={(e) => e.stopPropagation()}
      onClick={() => setJukeboxOpen(!jukeboxOpen())}
    >
      <span class="jb-bob">
        <span class="jb-wobble" data-shine={shines() ? shines() % 2 : undefined}>
          <Gramophone />
        </span>
      </span>
      <Show when={shines()} keyed>
        <span class="jb-glint" aria-hidden="true">
          <svg viewBox="0 0 20 20" width="20" height="20">
            <polygon points="10,0 12.2,7.8 20,10 12.2,12.2 10,20 7.8,12.2 0,10 7.8,7.8" />
          </svg>
        </span>
      </Show>
      <Show when={fresh().length && !jukeboxOpen()}>
        <span class="jb-dot" aria-hidden="true" />
      </Show>
      <Show when={muted()}>
        <span class="jb-hush" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="16" height="16">
            <path d="M5 5l6 6M11 5l-6 6" />
          </svg>
        </span>
      </Show>
    </button>
  );
}

export function JukeboxPanel() {
  let panel!: HTMLDivElement;
  const pad = (n: number) => String(n).padStart(2, "0");

  onMount(() => {
    sfx("panel.open");
    const outside = (e: PointerEvent) => {
      const path = e.composedPath();
      if (!path.includes(panel) && !path.some((el) => el instanceof HTMLElement && el.dataset.testid === "jukebox")) setJukeboxOpen(false);
    };
    window.addEventListener("pointerdown", outside, true);
    onCleanup(() => {
      window.removeEventListener("pointerdown", outside, true);
      seenSongs();
      sfx("panel.close");
    });
    requestAnimationFrame(() => panel.focus({ preventScroll: true }));
  });

  return (
    <div
      ref={panel}
      class="jb-panel"
      data-testid="jukebox-panel"
      role="dialog"
      aria-label="Jukebox"
      tabindex="-1"
      on:keydown={(e) => {
        if (e.key === "Escape") setJukeboxOpen(false);
      }}
    >
      <header class="jb-head">
        <h2>Jukebox</h2>
        <div class="jb-tally" aria-label={`${songs().length} songs`}>
          <b>{pad(songs().length)}</b>
          <span>songs</span>
        </div>
        <button type="button" class="jb-close" data-testid="jukebox-close" aria-label="Close" onClick={() => setJukeboxOpen(false)}>
          ×
        </button>
      </header>
      <button
        type="button"
        class="jb-mute"
        data-testid="jukebox-mute"
        aria-pressed={muted()}
        aria-label={muted() ? "Turn sound on" : "Turn sound off"}
        onClick={() => {
          setMuted(!muted());
          sfx("ui.press");
        }}
      >
        <SpeakerGlyph off={muted()} />
        <span>{muted() ? "Sound off" : "Sound on"}</span>
      </button>
      <ol class="jb-list" data-testid="jukebox-songs">
        <For each={songs()}>
          {(s) => (
            <li>
              <button
                type="button"
                class="jb-song"
                classList={{ "jb-playing": nowPlaying() === s.id }}
                data-song={s.id}
                aria-pressed={nowPlaying() === s.id}
                onClick={() => (nowPlaying() === s.id ? stopSong() : void playSong(s.id))}
              >
                <span class="jb-play" aria-hidden="true">
                  <Show when={nowPlaying() === s.id} fallback={<svg viewBox="0 0 16 16"><path d="M5 3.5v9l7.5-4.5z" /></svg>}>
                    <span class="jb-bars">
                      <i />
                      <i />
                      <i />
                    </span>
                  </Show>
                </span>
                <span class="jb-title">{s.title}</span>
                <Show when={fresh().includes(s.id)}>
                  <span class="jb-new">new</span>
                </Show>
              </button>
            </li>
          )}
        </For>
      </ol>
    </div>
  );
}
