import { createSignal } from "solid-js";
import { pocket, type UseContext } from ".";
import "./vaultArchive";
import "./farPlaces";
import "../hidden";

const [version, setVersion] = createSignal(0);
pocket.on("change", () => setVersion((v) => v + 1));
pocket.on("world", () => setVersion((v) => v + 1));

export const snapshot = () => {
  version();
  return { items: pocket.items(), found: pocket.discovered(), held: pocket.held(), count: pocket.count(), world: pocket.world() };
};

let chain: Promise<typeof import("./chain")> | undefined;
export const loadChain = () =>
  (chain ??= Promise.all([import("./chain"), import("./sky"), import("./galaxy"), import("../worlds/station/pocket"), import("../worlds/moon/finds/defs"), import("../worlds/arcade/pocket"), import("../worlds/garden/pocket"), import("./places"), import("./hyperbolic")]).then(([m, s, g, , , , , places, hyper]) => {
    pocket.register(m.chain);
    s.registerSky(pocket);
    g.registerGalaxy(pocket);
    places.registerPlaces();
    hyper.registerHyperbolic();
    setVersion((v) => v + 1);
    return m;
  }));

export const [opened, setOpened] = createSignal(false);

let free = false;
export const closeFree = () => {
  free = true;
  setOpened(false);
};
export const takeFree = () => {
  const f = free;
  free = false;
  return f;
};
export const [pouchEl, setPouchEl] = createSignal<HTMLElement>();
export const [cornerEl, setCornerEl] = createSignal<HTMLElement>();
export const pouchCorner = () => {
  const el = cornerEl();
  return el?.isConnected ? el.getBoundingClientRect() : undefined;
};
export const [pulse, setPulse] = createSignal(0);
export const [reveals, setReveals] = createSignal<string[]>([]);
export const [effects, setEffects] = createSignal<UseContext[]>([]);
export const [thumbs, setThumbs] = createSignal<Record<string, string>>({});
export const [universe, setUniverse] = createSignal(false);
export const [bubble, setBubble] = createSignal<{ id: number; text: string } | null>(null);

let bubbleId = 0;
let bubbleTimer: ReturnType<typeof setTimeout> | undefined;
export function say(text: string, ms = 4200) {
  clearTimeout(bubbleTimer);
  const id = ++bubbleId;
  setBubble({ id, text });
  bubbleTimer = setTimeout(() => setBubble((b) => (b?.id === id ? null : b)), ms);
}

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const [hands, setHands] = createSignal(0);

export const [nudged, setNudged] = createSignal<{ id: string; n: number } | null>(null);
export const nudge = (id: string) => setNudged((p) => ({ id, n: (p?.n ?? 0) + 1 }));

export const [cursor, setCursor] = createSignal<{ x: number; y: number } | null>(null);
