import { createEffect, createRoot, createSignal, on } from "solid-js";
import { currentLooks, hideMoves, showMoves, type Move } from "../../secrets/look";
import { meter, type Change } from "./rate";
import { beatTheRecord, onClap, speedClapperUnlocked } from "./source";
import { SPEED_CLAPPER, SPEED_CLAPPER_BLURB } from "./constants";
import { BEAT_THE_RECORD } from "../../trophies/gates";
import { RESET_EVENT } from "../../secrets/resetEvent";

const BEST_STORE = "clap-best";
export const OFF_STORE = "speed-clapper-off";

const PERSONA: Move[] = [{ channel: "persona", id: SPEED_CLAPPER, data: { name: "Speed Clapper", blurb: SPEED_CLAPPER_BLURB } }];

const m = meter(Number(localStorage.getItem(BEST_STORE)) || 0);
const [live, setLive] = createSignal(0);
const [best, setBest] = createSignal(m.best);
const [cheering, setCheering] = createSignal(false);
export const shownClapRate = live;
export const bestClapsPerSecond = best;
export const crowdCheering = cheering;

let frame = 0;
function settle(change: Change) {
  if (m.best > best()) {
    localStorage.setItem(BEST_STORE, String(m.best));
    setBest(m.best);
  }
  if (change === "start") {
    setCheering(true);
    beatTheRecord();
  } else if (change === "stop") setCheering(false);
}

function step(t: number) {
  settle(m.tick(t));
  setLive(m.shown);
  frame = m.idle(t) ? 0 : requestAnimationFrame(step);
}

export function clap(at: number) {
  if (!speedClapperUnlocked()) return;
  settle(m.hit(at));
  frame ||= requestAnimationFrame(step);
}

export function wearSpeedClapper() {
  localStorage.removeItem(OFF_STORE);
  showMoves(PERSONA);
}

const wearing = () => currentLooks().persona.some((e) => e.id === SPEED_CLAPPER);

createRoot(() =>
  createEffect(
    on(speedClapperUnlocked, (unlocked, was) => {
      const off = localStorage.getItem(OFF_STORE) !== null;
      if (unlocked && !off && !wearing()) showMoves(PERSONA);
      if ((unlocked && off && wearing()) || (!unlocked && was)) hideMoves(PERSONA);
    }),
  ),
);
window.addEventListener(RESET_EVENT, () => speedClapperUnlocked() && localStorage.setItem(OFF_STORE, "on"));
window.addEventListener("storage", (e) => e.key === OFF_STORE && e.newValue !== null && wearing() && hideMoves(PERSONA));
onClap(clap);

declare global {
  interface Window {
    __speedClap?: { records: number; fake(rate: number): void };
  }
}

if (import.meta.env.DEV) {
  let faking = 0;
  const hook = {
    records: 0,
    fake(rate: number) {
      clearInterval(faking);
      if (rate > 0) faking = window.setInterval(() => clap(performance.now()), 1000 / rate);
    },
  };
  window.addEventListener(BEAT_THE_RECORD, () => hook.records++);
  window.__speedClap = hook;
}
