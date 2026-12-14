import { createSignal } from "solid-js";
import { counterUrl } from "../../utils/counter";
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
const [global, setGlobal] = createSignal<number | "loading" | "failed">("loading");
const [skin, setSkinSignal] = createSignal(localStorage.getItem(SKIN_STORE) ?? "planets");

export const juggling = mode;
export const jugglePhase = phase;
export const myJuggles = () => saved().total;
export const bestRun = () => saved().best;
export const runJuggles = run;
export const globalJuggles = global;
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

async function readCount(res: Response) {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { value } = await res.json();
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Bad count ${JSON.stringify(value)}`);
  return value as number;
}

let server = 0;
let pending = 0;
const showGlobal = () => setGlobal(server + pending);

async function fetchGlobal() {
  try {
    server = Math.max(server, await readCount(await fetch(`${counterUrl}/get/${COUNTER}`)));
    showGlobal();
  } catch (err) {
    if (global() === "loading") setGlobal("failed");
    console.error("Failed to fetch juggle count:", err);
  }
}

async function hitGlobal() {
  pending++;
  if (global() !== "loading" && global() !== "failed") showGlobal();
  try {
    server = Math.max(server, await readCount(await fetch(`${counterUrl}/hit/${COUNTER}`, { method: "POST" })));
  } catch (err) {
    console.error("Failed to count juggle:", err);
  } finally {
    pending--;
    if (global() !== "loading" && global() !== "failed") showGlobal();
  }
}

export function countJuggle() {
  const was = parseJuggles(localStorage.getItem(JUGGLES_STORE));
  const total = was.total + 1;
  setRun((n) => n + 1);
  save({ total, best: Math.max(was.best, run()) });
  void hitGlobal();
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
    void fetchGlobal();
  }
  const { startRun } = await import("./runtime");
  if (!mode()) return null;
  current = startRun({
    seed: o.seed ?? Math.floor(Math.random() * 2 ** 31),
    manual: o.manual ?? false,
    skin: () => (skinsOpen() ? skin() : "planets"),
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

if (import.meta.env.DEV)
  (window as unknown as { __juggle: object }).__juggle = {
    configure: (o: StartOptions) => (defaults = o),
    start: (o?: StartOptions) => startJuggle(o).then((r) => !!r),
    put: (id: number, x: number, y: number) => current?.put(id, x, y),
    step: (ms: number) => current?.step(ms),
    state: () => (current ? current.state() : null),
    mode: () => mode(),
    stop: stopJuggle,
  };
