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
  // Held for a future secret: no one is given it yet, and anyone who already has it keeps it. Swap it for a find to give it out.
  prize?: true;
  db?: number;
  load: () => Promise<Track>;
}

const tracks = () => import("./tracks");
const starters = () => import("./starters");

export const SONGS: readonly Song[] = [
  { id: "comet-hop", title: "Comet Hop", start: true, load: () => starters().then((m) => m.cometHop) },
  { id: "five-moons", title: "Five Moons", prize: true, load: () => import("./originals/five-moons").then((m) => m.fiveMoons) },
  { id: "saucer-lounge", title: "Saucer Lounge", prize: true, load: () => import("./originals/saucer-lounge").then((m) => m.saucerLounge) },
  { id: "soft-landing", title: "Soft Landing", prize: true, load: () => import("./originals/soft-landing").then((m) => m.softLanding) },
  { id: "the-plant", title: "Plant Song", start: true, load: () => import("../plant/song").then((m) => m.plantTrack) },
  ...RECORDINGS.map((r): Song => ({ id: r.id, title: r.title, start: r.start, find: r.find, prize: r.prize, load: async () => recording(r) })),
  { id: "low-orbit", title: "Low Orbit", find: "moon-orbit-tag", load: () => starters().then((m) => m.lowOrbit) },
  { id: "night-shift", title: "Night Shift", find: "home-backstage", db: 0.7, load: () => tracks().then((m) => m.nightShift) },
  { id: "out-of-phase", title: "Out of Phase", find: "projects-outside", load: () => import("./originals/out-of-phase").then((m) => m.outOfPhase) },
  { id: "two-satellites", title: "Two Satellites", find: "satellite", load: () => import("./originals/two-satellites").then((m) => m.twoSatellites) },
  { id: "tin-parade", title: "Tin Parade", find: "party:encore", load: () => import("./originals/tin-parade").then((m) => m.tinParade) },
  { id: "sprout", title: "Sprout", find: "green-thumb", load: () => import("./originals/sprout").then((m) => m.sprout) },
  { id: "hothouse", title: "Hothouse", find: "green-thumb", load: () => import("./originals/hothouse").then((m) => m.hothouse) },
  { id: "gnome", title: "Gnome Tune", db: -3.1, load: () => import("../../secrets/tune").then((m) => m.gnomeTrack) },
  { id: "party", title: "Party Mode", db: -1, load: () => tracks().then((m) => m.party) },
  { id: "moon-tune", title: "Moon Tune", find: "jukebox", db: -2.0, load: () => tracks().then((m) => m.moonTune) },
  { id: "look-closer", title: "Look Closer", find: "jukebox", db: -4.2, load: () => tracks().then((m) => m.lookCloser) },
  { id: "henge", title: "Henge Chime", db: -8.2, load: () => tracks().then((m) => m.henge) },
  { id: "tape", title: "Tape Deck", db: -0.8, load: () => tracks().then((m) => m.tape) },
  { id: "cherry-byte", title: "Cherry Byte", db: -1.7, load: () => tracks().then((m) => m.backbeat("cherry-byte")) },
  { id: "glass-rain", title: "Glass Rain", db: -1.5, load: () => tracks().then((m) => m.backbeat("glass-rain")) },
  { id: "neon-drive", title: "Neon Drive", db: -3.4, load: () => tracks().then((m) => m.backbeat("neon-drive")) },
  { id: "midnight-protocol", title: "Midnight Protocol", db: -4.8, load: () => tracks().then((m) => m.backbeat("midnight-protocol")) },
  { id: "juggle-jig", title: "Juggle Jig", find: "juggle-25", db: 7.9, load: () => import("../juggle/song").then((m) => m.juggleJig) },
  { id: "quiet-piece", title: "Quiet Piece for Claps", find: "neighbor-thank-you-note", load: () => import("./originals/quiet-piece").then((m) => m.quietPiece) },
];

export const JUKEBOX_STORE = "jukebox";
const JUKEBOX_RUNG = "high-five-100";
const byId = new Map(SONGS.map((s) => [s.id, s]));
const STARTERS = SONGS.filter((s) => s.start).map((s) => s.id);
const FIRST_STARTERS = ["low-orbit", "comet-hop", "night-shift", "five-moons", "saucer-lounge", "out-of-phase", "soft-landing", "two-satellites", "tin-parade", "moonlight-sonata", "nocturne-op9-2", "gymnopedie-1", "prelude-in-c", "raindrop-prelude"];
const known = (list: unknown[]) => [...new Set(list.filter((id): id is string => typeof id === "string" && byId.has(id)))];

export function song(id: string) {
  const s = byId.get(id);
  if (!s) throw new Error(`No song ${id}`);
  return s;
}

interface Saved {
  songs: string[];
  fresh: string[];
}

export function parseJukebox(raw: string | null, returning = false): Saved {
  const empty = { songs: returning ? known([...FIRST_STARTERS, ...STARTERS]) : [...STARTERS], fresh: [] };
  if (!raw) return empty;
  try {
    const data = JSON.parse(raw) as { v?: unknown; songs?: unknown; fresh?: unknown };
    if ((data?.v !== 1 && data?.v !== 2) || !Array.isArray(data.songs) || !Array.isArray(data.fresh)) return empty;
    const songs = known([...(data.v === 1 ? FIRST_STARTERS : []), ...data.songs, ...STARTERS]);
    return { songs, fresh: known(data.fresh).filter((id) => songs.includes(id)) };
  } catch {
    return empty;
  }
}

const [state, setState] = createSignal<Saved>({ songs: [], fresh: [] });
const [added, setAdded] = createSignal<{ id: string; n: number } | null>(null);

export const songs = () => state().songs.map(song);
export const hasSong = (id: string) => state().songs.includes(id);
export const fresh = () => state().fresh;
export const lastAdded = added;

function save(next: Saved) {
  const raw = JSON.stringify({ v: 2, ...next });
  if (localStorage.getItem(JUKEBOX_STORE) !== raw) localStorage.setItem(JUKEBOX_STORE, raw);
  setState(next);
}

save(parseJukebox(localStorage.getItem(JUKEBOX_STORE), pocket.found(JUKEBOX_RUNG)));

export function addSong(id: string) {
  if (song(id).prize) throw new Error(`${id} is a prize no secret gives out yet`);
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

const probe = { songs: () => state().songs, fresh, heard, addSong };

declare global {
  interface Window {
    __jukebox?: typeof probe;
  }
}

if (import.meta.env.DEV) window.__jukebox = probe;
