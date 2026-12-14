import { createSignal } from "solid-js";
import { muted } from "../../engine/audio/context";
import { pocket } from "../../pocket";
import type { Track } from "./notes";
import { recording, RECORDINGS } from "./recordings";

export interface Song {
  id: string;
  title: string;
  start?: true;
  find?: string;
  load: () => Promise<Track>;
}

const tracks = () => import("./tracks");
const starters = () => import("./starters");

export const SONGS: readonly Song[] = [
  { id: "low-orbit", title: "Low Orbit", start: true, load: () => starters().then((m) => m.lowOrbit) },
  { id: "comet-hop", title: "Comet Hop", start: true, load: () => starters().then((m) => m.cometHop) },
  { id: "night-shift", title: "Night Shift", start: true, load: () => tracks().then((m) => m.nightShift) },
  { id: "five-moons", title: "Five Moons", start: true, load: () => import("./originals/five-moons").then((m) => m.fiveMoons) },
  { id: "saucer-lounge", title: "Saucer Lounge", start: true, load: () => import("./originals/saucer-lounge").then((m) => m.saucerLounge) },
  { id: "out-of-phase", title: "Out of Phase", start: true, load: () => import("./originals/out-of-phase").then((m) => m.outOfPhase) },
  { id: "soft-landing", title: "Soft Landing", start: true, load: () => import("./originals/soft-landing").then((m) => m.softLanding) },
  { id: "two-satellites", title: "Two Satellites", start: true, load: () => import("./originals/two-satellites").then((m) => m.twoSatellites) },
  { id: "tin-parade", title: "Tin Parade", start: true, load: () => import("./originals/tin-parade").then((m) => m.tinParade) },
  ...RECORDINGS.map((r): Song => ({ id: r.id, title: r.title, start: true, load: async () => recording(r) })),
  { id: "gnome", title: "Gnome Tune", load: () => import("../../secrets/tune").then((m) => m.gnomeTrack) },
  { id: "party", title: "Party Mode", load: () => tracks().then((m) => m.party) },
  { id: "moon-tune", title: "Moon Tune", find: "jukebox", load: () => tracks().then((m) => m.moonTune) },
  { id: "look-closer", title: "Look Closer", find: "jukebox", load: () => tracks().then((m) => m.lookCloser) },
  { id: "henge", title: "Henge Chime", load: () => tracks().then((m) => m.henge) },
  { id: "tape", title: "Tape Deck", load: () => tracks().then((m) => m.tape) },
  { id: "cherry-byte", title: "Cherry Byte", load: () => tracks().then((m) => m.backbeat("cherry-byte")) },
  { id: "glass-rain", title: "Glass Rain", load: () => tracks().then((m) => m.backbeat("glass-rain")) },
  { id: "neon-drive", title: "Neon Drive", load: () => tracks().then((m) => m.backbeat("neon-drive")) },
  { id: "midnight-protocol", title: "Midnight Protocol", load: () => tracks().then((m) => m.backbeat("midnight-protocol")) },
  { id: "juggle-jig", title: "Juggle Jig", find: "juggle-25", load: () => import("../juggle/song").then((m) => m.juggleJig) },
  { id: "the-plant", title: "The Plant", load: () => import("../plant/song").then((m) => m.plantTrack) },
  { id: "quiet-piece", title: "Quiet Piece for Claps", find: "neighbor-thank-you-note", load: () => import("../neighbor/concert/score").then((m) => m.quietPiece) },
];

export const JUKEBOX_STORE = "jukebox";
const byId = new Map(SONGS.map((s) => [s.id, s]));
const STARTERS = SONGS.filter((s) => s.start).map((s) => s.id);

export function song(id: string) {
  const s = byId.get(id);
  if (!s) throw new Error(`No song ${id}`);
  return s;
}

interface Saved {
  songs: string[];
  fresh: string[];
}

export function parseJukebox(raw: string | null): Saved {
  const empty = { songs: [...STARTERS], fresh: [] };
  if (!raw) return empty;
  try {
    const data = JSON.parse(raw) as { v?: unknown; songs?: unknown; fresh?: unknown };
    if (data?.v !== 1 || !Array.isArray(data.songs) || !Array.isArray(data.fresh)) return empty;
    const known = (list: unknown[]) => [...new Set(list.filter((id): id is string => typeof id === "string" && byId.has(id)))];
    const songs = known([...STARTERS, ...data.songs]);
    return { songs, fresh: known(data.fresh).filter((id) => songs.includes(id)) };
  } catch {
    return empty;
  }
}

const [state, setState] = createSignal(parseJukebox(localStorage.getItem(JUKEBOX_STORE)));
const [added, setAdded] = createSignal<{ id: string; n: number } | null>(null);

export const songs = () => state().songs.map(song);
export const fresh = () => state().fresh;
export const lastAdded = added;

function save(next: Saved) {
  localStorage.setItem(JUKEBOX_STORE, JSON.stringify({ v: 1, ...next }));
  setState(next);
}

export function addSong(id: string) {
  song(id);
  const now = state();
  if (now.songs.includes(id)) return false;
  save({ songs: [...now.songs, id], fresh: [...now.fresh, id] });
  setAdded((a) => ({ id, n: (a?.n ?? 0) + 1 }));
  return true;
}

export function heard(id: string) {
  if (state().songs.includes(id) || muted()) return false;
  return addSong(id);
}

export function seenSongs() {
  if (state().fresh.length) save({ ...state(), fresh: [] });
}

const findsNow = () => SONGS.filter((s) => s.find && pocket.found(s.find)).forEach((s) => addSong(s.id));
findsNow();
pocket.on("discover", findsNow);

window.addEventListener("storage", (e) => {
  if (e.key === JUKEBOX_STORE || e.key === null) setState(parseJukebox(localStorage.getItem(JUKEBOX_STORE)));
});

if (import.meta.env.DEV) (window as unknown as { __jukebox: object }).__jukebox = { songs: () => state().songs, fresh, heard, addSong };
