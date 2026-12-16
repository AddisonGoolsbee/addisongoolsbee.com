import { createEffect, createMemo, createRoot, createSignal, onCleanup } from "solid-js";
import { pocket } from "../../pocket";
import { parse, serialize, STORE_KEY } from "../../pocket/store";
import { showSecretMessage } from "../../utils/handlers";
import { revealSkins } from "../../features/clapskins/choice";
import { deliver, due } from "../../features/neighbor";
import { RUNGS } from "../../features/neighbor/ids";
import { AUTO_CLAPPER, autoClapping, hushed, multiplier, setAutoClapping } from "./upgrades";

export const HIGH_FIVES_STORE = "high-fives";
const SEAL_STORE = "high-fives-seal";
export const MOST_PER_SECOND = 20;
export const BURST = 20;
export const AUTO_MS = 1000 / 7;
export const RATE_MS = 1000;
const HINT_AT = 456;
const AUTO_LOCK = "high-fives-auto-clapper";
export const stepId = (n: number) => `high-five-${n}`;

export interface Rung {
  count: number;
  id: string;
  name: string;
  blurb: string;
  message?: string;
  announces?: readonly string[];
  reward?: () => void;
}

const rung = (count: number, name: string, blurb: string, more: Pick<Rung, "message" | "announces" | "reward"> = {}): Rung => ({ count, id: stepId(count), name, blurb, ...more });

export const JUKEBOX_AT = 100;

export const LADDER: readonly Rung[] = [
  rung(25, "Clappy Plant", "Twenty five claps grew a plant.", { message: "You got the Clappy Plant", announces: [stepId(25)] }),
  rung(JUKEBOX_AT, "Jukebox", "A hundred claps bought the music.", { message: "You got the Jukebox", announces: [stepId(JUKEBOX_AT)] }),
  rung(400, "Party mode unlocked", "Four hundred claps got you into the party.", { message: "Party mode unlocked", announces: [stepId(400)] }),
  rung(1600, "Speed Clapper", "Sixteen hundred claps."),
  rung(6400, "6,400 Claps", "Sixty four hundred claps, and a hand to help.", {
    message: "You got the Auto Clapper",
    announces: [AUTO_CLAPPER],
    reward: () => {
      if (pocket.give(AUTO_CLAPPER)) setAutoClapping(true);
    },
  }),
  rung(25_600, "Clap Skins", "Twenty five thousand six hundred claps, your way.", { message: "You got Clap Skins", announces: [stepId(25_600)], reward: () => revealSkins() }),
  rung(RUNGS.complaint, "Noise Complaint", "A hundred and two thousand four hundred claps, and somebody heard."),
  rung(RUNGS.cease, "Cease and Desist", "Four hundred and nine thousand six hundred claps, and now it's legal."),
  // TODO: prizes for the rungs from here up
  rung(RUNGS.postcard, "Moved Out", "A million six hundred thirty eight thousand four hundred claps, and he moved."),
  rung(RUNGS.invite, "The Invitation", "Six million five hundred fifty three thousand six hundred claps, and he asked you over."),
  rung(10_000_000, "Ten Million Claps", "The top of the ladder."),
];

pocket.register({ unlocks: LADDER.map(({ id, name, blurb }) => ({ id, name, blurb, model: { shape: "orb", color: "#ffcf3f", accent: "#fff5dc" } })) });

const LEGACY = new Set(["golden-hand", "high-five-cooked", ...[250, 500, 1000, 2000, 5000, 10_000].map(stepId)]);
const saved = parse(localStorage.getItem(STORE_KEY));
if ([...saved.found, ...saved.items].some((id) => LEGACY.has(id))) {
  const kept = (ids: string[]) => ids.filter((id) => !LEGACY.has(id));
  const raw = serialize({ v: 1, items: kept(saved.items), found: kept(saved.found), held: saved.held && LEGACY.has(saved.held) ? null : saved.held });
  localStorage.setItem(STORE_KEY, raw);
  pocket.reload(raw);
}

export const jukeboxUnlocked = () => pocket.found(stepId(JUKEBOX_AT));

export const nextStep = (n: number) => LADDER.find((r) => r.count > n)?.count ?? null;

const seal = (n: number) => ((n + 1) * 7919).toString(36);
function unseal(s: string | null) {
  if (!s) return null;
  const n = parseInt(s, 36) / 7919 - 1;
  return Number.isSafeInteger(n) && n >= 0 && seal(n) === s ? n : null;
}

const [mine, setMine] = createSignal(0);
const [press, setPress] = createSignal(0);
const [autoPress, setAutoPress] = createSignal(0);
const [rate, setRate] = createSignal(0);
const [autoRunning, setAutoRunning] = createSignal(false);
const [counted, setCounted] = createSignal(0, { equals: false });
const [inView, setInView] = createSignal(false);
export const myHighFives = mine;
export const highFivePress = press;
export const autoClapPress = autoPress;
export const clapsPerSecond = rate;
export const autoClapperParked = () => {
  const n = mine();
  return autoRunning() && nextStep(n) === n + 1;
};
export const autoClapperRunning = () => autoRunning() && !autoClapperParked();
export const clapAt = counted;
export const clapButtonInView = inView;
export const setClapButtonInView = setInView;

export function readHighFives() {
  const raw = localStorage.getItem(HIGH_FIVES_STORE);
  const sealed = unseal(localStorage.getItem(SEAL_STORE));
  if (sealed !== null && raw === String(sealed)) return setMine(sealed);
  if (raw === null && sealed === null) return setMine(0);
  return store(sealed ?? 0);
}

function store(n: number) {
  localStorage.setItem(HIGH_FIVES_STORE, String(n));
  localStorage.setItem(SEAL_STORE, seal(n));
  return setMine(n);
}

const stamps: number[] = [];
let decay: ReturnType<typeof setTimeout> | undefined;
function settle(now: number) {
  while (stamps.length && stamps[0] + RATE_MS <= now) stamps.shift();
  setRate(stamps.length);
  clearTimeout(decay);
  if (stamps.length) {
    const at = stamps[0] + RATE_MS;
    decay = setTimeout(() => settle(at), at - now);
  }
}

function climb(n: number) {
  const fresh = LADDER.filter((r) => r.count <= n && !pocket.found(r.id));
  for (const r of fresh) {
    pocket.unlock(r.id);
    r.reward?.();
  }
  const letter = due(n);
  if (letter) return deliver(letter);
  const top = fresh.at(-1);
  if (!top) return;
  const next = nextStep(n);
  const line = top.message ?? (next === null ? null : `Next thing at ${next.toLocaleString()}.`);
  if (line) showSecretMessage(line, 4000, top.announces);
}

let tokens = BURST;
let filled = -Infinity;

export function countHighFive(now = performance.now(), source: "hand" | "auto" = "hand") {
  if (source === "hand") {
    tokens = Math.min(BURST, tokens + ((now - filled) * MOST_PER_SECOND) / 1000);
    filled = now;
    if (tokens < 1) return null;
    tokens -= 1;
  }
  const was = readHighFives();
  const next = nextStep(was);
  const n = next === null ? was + multiplier() : Math.min(was + multiplier(), source === "auto" ? next - 1 : next);
  if (n === was) return null;
  store(n);
  stamps.push(now);
  settle(now);
  setCounted(now);
  if (source === "auto") setAutoPress((p) => p + 1);
  if (!hushed()) setPress((p) => p + 1);
  if (was < HINT_AT && n >= HINT_AT) showSecretMessage("There must be a better way...", 4000);
  if (source === "hand") climb(n);
  return n;
}

window.addEventListener("storage", (e) => e.key === SEAL_STORE && readHighFives());

const [visible, setVisible] = createSignal(document.visibilityState === "visible");
document.addEventListener("visibilitychange", () => setVisible(document.visibilityState === "visible"));

createRoot(() => {
  const wanted = createMemo(() => autoClapping() && visible());
  createEffect(() => {
    if (!wanted()) return;
    const stop = new AbortController();
    navigator.locks
      .request(AUTO_LOCK, { signal: stop.signal }, () => {
        const timer = setInterval(() => countHighFive(performance.now(), "auto"), AUTO_MS);
        setAutoRunning(true);
        return new Promise<void>((done) =>
          stop.signal.addEventListener("abort", () => {
            clearInterval(timer);
            setAutoRunning(false);
            done();
          }),
        );
      })
      .catch((err: unknown) => {
        if (!(err instanceof DOMException && err.name === "AbortError")) throw err;
      });
    onCleanup(() => stop.abort());
  });
});
