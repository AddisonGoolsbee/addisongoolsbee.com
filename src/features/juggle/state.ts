import { createSignal } from "solid-js";
import { globalCount } from "../../utils/globalCount";
import { readArea } from "./area";
import { JUGGLE_LADDER, reward } from "./rewards";
import type { Run, RunPhase } from "./runtime";

export const JUGGLES_STORE = "juggles";
export const SKIN_STORE = "juggle-skin";
export const COUNTER = "juggle";
export const SKINS_AT = 400;

interface Saved {
  total: number;
  best: number;
}

export function parseJuggles(raw: string | null): Saved {
  if (!raw) return { total: 0, best: 0 };
  try {
    const d = JSON.parse(raw) as { v?: unknown; total?: unknown; best?: unknown };
    const whole = (n: unknown) => (Number.isSafeInteger(n) && (n as number) >= 0 ? (n as number) : 0);
    return d?.v === 1 ? { total: whole(d.total), best: whole(d.best) } : { total: 0, best: 0 };
  } catch {
    return { total: 0, best: 0 };
  }
}

export function nextJuggleStep(n: number) {
  const at = JUGGLE_LADDER.find((s) => s > n);
  return at === undefined ? null : { at, last: at === JUGGLE_LADDER.at(-1) };
}

const [saved, setSaved] = createSignal(parseJuggles(localStorage.getItem(JUGGLES_STORE)));
const [mode, setMode] = createSignal(false);
const [phase, setPhase] = createSignal<RunPhase | null>(null);
const [run, setRun] = createSignal(0);
const [skin, setSkinSignal] = createSignal(localStorage.getItem(SKIN_STORE) ?? "planets");

export const juggling = mode;
export const jugglePhase = phase;
export const myJuggles = () => saved().total;
export const bestRun = () => saved().best;
export const runJuggles = run;
const shared = globalCount(COUNTER, { load: "Failed to fetch juggle count:", hit: "Failed to count juggle:" });
export const globalJuggles = shared.shown;
export const juggleSkin = skin;
export const skinsOpen = () => myJuggles() >= SKINS_AT;

export function setJuggleSkin(id: string) {
  localStorage.setItem(SKIN_STORE, id);
  setSkinSignal(id);
}

function save(next: Saved) {
  localStorage.setItem(JUGGLES_STORE, JSON.stringify({ v: 1, ...next }));
  setSaved(next);
}

export function countJuggle() {
  const was = parseJuggles(localStorage.getItem(JUGGLES_STORE));
  const total = was.total + 1;
  setRun((n) => n + 1);
  save({ total, best: Math.max(was.best, run()) });
  shared.add();
  if (JUGGLE_LADDER.includes(total as (typeof JUGGLE_LADDER)[number])) reward(total as (typeof JUGGLE_LADDER)[number]);
}

let current: Run | null = null;
let defaults: StartOptions = {};
let fetched = false;

export interface StartOptions {
  seed?: number;
  manual?: boolean;
}

export async function startJuggle(given: StartOptions = {}) {
  const o = { ...defaults, ...given };
  if (mode() || !readArea()) return null;
  setMode(true);
  setRun(0);
  document.documentElement.dataset.juggling = "";
  if (!fetched) {
    fetched = true;
    void shared.load();
  }
  const [{ startRun }, { SKINS }] = await Promise.all([import("./runtime"), import("./skins")]);
  if (!mode()) return null;
  current = startRun({
    seed: o.seed ?? Math.floor(Math.random() * 2 ** 31),
    manual: o.manual ?? false,
    skin: () => (skinsOpen() && SKINS.some((s) => s.id === skin()) ? skin() : "planets"),
    onJuggle: countJuggle,
    onPhase: setPhase,
    onEnd: () => {
      current = null;
      setPhase(null);
      setMode(false);
      delete document.documentElement.dataset.juggling;
    },
  });
  return current;
}

export function stopJuggle() {
  if (current) return current.stop();
  if (!mode()) return;
  setMode(false);
  delete document.documentElement.dataset.juggling;
}

export const currentRun = () => current;

const probe = {
  configure: (o: StartOptions) => (defaults = o),
  start: (o?: StartOptions) => startJuggle(o).then((r) => !!r),
  put: (id: number, x: number, y: number) => current?.put(id, x, y),
  step: (ms: number) => current?.step(ms),
  state: () => (current ? current.state() : null),
  mode: () => mode(),
  stop: stopJuggle,
};

declare global {
  interface Window {
    __juggle?: typeof probe;
  }
}

if (import.meta.env.DEV) window.__juggle = probe;
