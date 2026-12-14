import { createEffect, createRoot, createSignal, on } from "solid-js";
import { readHighFives } from "../../secrets/spots/highfives";
import { currentLooks, hideMoves, showMoves, type Move } from "../../secrets/look";
import { meter, type Change } from "./rate";
import { onClap, speedClapperUnlocked } from "./source";
import { SPEED_CLAP_GIF, SPEED_CLAPPER, SPEED_CLAPPER_BLURB } from "./constants";

const BEST_STORE = "clap-best";

const PERSONA: Move[] = [{ channel: "persona", id: SPEED_CLAPPER, data: { name: "Speed Clapper", blurb: SPEED_CLAPPER_BLURB, portrait: SPEED_CLAP_GIF } }];

const m = meter(Number(localStorage.getItem(BEST_STORE)) || 0);
const [live, setLive] = createSignal(0);
const [best, setBest] = createSignal(m.best);
const [cheering, setCheering] = createSignal(false);
export const clapsPerSecond = live;
export const bestClapsPerSecond = best;
export const crowdCheering = cheering;

const beaten = new Set<() => void>();
export function onBeatTheRecord(fn: () => void) {
  beaten.add(fn);
  return () => void beaten.delete(fn);
}

let frame = 0;
function settle(change: Change) {
  if (m.best > best()) {
    localStorage.setItem(BEST_STORE, String(m.best));
    setBest(m.best);
  }
  if (change === "start") {
    setCheering(true);
    for (const fn of beaten) fn();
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

readHighFives();
createRoot(() =>
  createEffect(
    on(speedClapperUnlocked, (unlocked, was) => {
      if (unlocked && !currentLooks().persona.some((e) => e.id === SPEED_CLAPPER)) showMoves(PERSONA);
      if (!unlocked && was) hideMoves(PERSONA);
    }),
  ),
);
onClap(clap);

if (import.meta.env.DEV) {
  let faking = 0;
  const hook = {
    records: 0,
    fake(rate: number) {
      clearInterval(faking);
      if (rate > 0) faking = window.setInterval(() => clap(performance.now()), 1000 / rate);
    },
  };
  onBeatTheRecord(() => hook.records++);
  (window as unknown as { __speedClap: typeof hook }).__speedClap = hook;
}
