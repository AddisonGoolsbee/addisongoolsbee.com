import { createEffect, createSignal, For, on, onCleanup, onMount, Show } from "solid-js";
import { muted, setMuted } from "../../engine/audio/context";
import { sfx } from "../../engine/sound";
import { SpeakerGlyph } from "../../engine/sound/Speaker";
import { ramps } from "../../palette";
import { nowPlaying, playSong, stopSong } from "./player";
import { CREDITS_URL, RECORDINGS } from "./recordings";
import { fresh, lastAdded, seenSongs, songs } from "./songs";

export const [jukeboxOpen, setJukeboxOpen] = createSignal(false);

const RECORDED = new Set(RECORDINGS.map((r) => r.id));

const gold = ramps.gold;
const teal = ramps.teal;

const HORN: [string, string][] = [
  ["25.1,31.0 31.4,15.4 32.8,8.2 26.5,32.5", gold[1]],
  ["31.4,15.4 33.2,3.5 32.8,8.2", gold[0]],
  ["26.5,32.5 32.8,8.2 36.9,15.7", gold[2]],
  ["26.5,32.5 36.9,15.7 43.9,23.1", gold[2]],
  ["26.5,32.5 43.9,23.1 51.1,27.6 27.9,34.0", gold[3]],
  ["27.9,34.0 51.1,27.6 55.8,27.5 43.9,28.6", gold[4]],
];
const HORN_EDGE = "25.1,31.0 31.4,15.4 33.2,3.5 37.9,3.4 45.1,7.9 52.1,15.3 56.2,22.8 55.8,27.5 43.9,28.6 27.9,34.0";
const MOUTH = "55.8,27.5 56.2,22.8 52.1,15.3 45.1,7.9 37.9,3.4 33.2,3.5 32.8,8.2 36.9,15.7 43.9,23.1 51.1,27.6";
const MOUTH_BACK = "56.2,22.8 52.1,15.3 45.1,7.9 37.9,3.4 33.2,3.5 43.9,16.0";
const THROAT = "44.3,19.0 43.3,16.7 41.0,15.5 42.0,17.9";
const NECK = "24.7,31.0 28.3,34.0 24.5,40.5 20.5,39.8";
const BOX: [string, string][] = [
  ["11.0,37.5 43.0,37.5 40.0,42.5 7.0,42.5", teal[2]],
  ["7.0,42.5 40.0,42.5 7.0,58.0", teal[5]],
  ["40.0,42.5 40.0,58.0 7.0,58.0", teal[7]],
  ["40.0,42.5 43.0,37.5 43.0,53.0 40.0,58.0", teal[9]],
];
const BOX_EDGE = "7.0,42.5 11.0,37.5 43.0,37.5 43.0,53.0 40.0,58.0 7.0,58.0";
const RECORD = "11.5,40.0 16.0,38.6 23.0,38.1 30.0,38.6 34.5,40.0 30.0,41.4 23.0,41.9 16.0,41.4";

function Gramophone() {
  return (
    <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
      {BOX.map(([points, fill]) => (
        <polygon points={points} fill={fill} stroke={fill} stroke-width="0.6" stroke-linejoin="round" />
      ))}
      <polygon class="jb-edge" points={BOX_EDGE} />
      <polygon class="jb-record" points={RECORD} />
      <polygon class="jb-label" points="21.4,40 23,39.4 24.6,40 23,40.6" />
      <polyline class="jb-crank" points="43,45 48,45 48,49.5" fill="none" />
      <polygon class="jb-knob" points="46.6,49 48,48 49.4,49 49.4,51 48,52 46.6,51" />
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
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setJukeboxOpen(false);
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", esc, true);
    onCleanup(() => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", esc, true);
      seenSongs();
      sfx("panel.close");
    });
    panel.focus({ preventScroll: true });
  });

  return (
    <div
      ref={panel}
      class="jb-panel"
      data-testid="jukebox-panel"
      role="dialog"
      aria-label="Jukebox"
      tabindex="-1"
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
      <div class="jb-controls">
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
        <Show when={songs().some((s) => RECORDED.has(s.id))}>
          <a class="jb-credits" href={CREDITS_URL} target="_blank" rel="noopener" aria-label="Recording credits">
            credits
          </a>
        </Show>
      </div>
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
