import { createSignal } from "solid-js";
import { pocket } from "../../pocket";
import { showSecretMessage } from "../../utils/handlers";
import { showMoves } from "../look";

export const HIGH_FIVES_STORE = "high-fives";
const SEAL_STORE = "high-fives-seal";
export const LADDER = [25, 100, 250, 500, 1000, 2000, 5000, 10_000] as const;
export const EVERY = 10_000;
export const SILLY = 100_000;
export const GAP_MS = 250;
export const COOKED = "high-five-cooked";
export const GOLDEN_HAND = "golden-hand";
export const stepId = (n: number) => `high-five-${n}`;

const gold = { shape: "orb", color: "#ffcf3f", accent: "#fff5dc" } as const;
const GOT = [
  { id: "high-five-25", blurb: "The stars put their hands up." },
  { id: "high-five-100", blurb: "Party mode claps along now." },
  { id: "high-five-250", blurb: "Your hand hurts." },
  { id: "high-five-500", blurb: "Someone drew a hand in the stars." },
  { id: "high-five-1000", blurb: "A title, a blurb and a red palm." },
  { id: "high-five-2000", blurb: "Every high five throws a star now." },
  { id: "high-five-5000", blurb: "Party mode went gold." },
  { id: "high-five-10000", blurb: "The sky high fives back." },
];
pocket.register({
  items: [{ id: GOLDEN_HAND, name: "Golden Hand", blurb: "Warm from two hundred and fifty high fives. Hold it and every high five counts twice.", model: gold }],
  unlocks: [
    ...GOT.map(({ id, blurb }, k) => ({ id, name: `${LADDER[k].toLocaleString()} High Fives`, blurb, model: gold })),
    { id: COOKED, name: "Cooked Books", blurb: "Nobody's hand is that fast.", model: gold },
  ],
});

const CHAMPION = {
  name: "High Five Champion",
  blurb: "Howdy! I'm the High Five Champion. A thousand high fives, one hand, no breaks. My palm is red and I regret nothing.",
};

const REWARD: Partial<Record<(typeof LADDER)[number], () => void>> = {
  25: () => showMoves([{ channel: "particles", id: "hands", data: { kind: "emoji", emoji: "✋" } }]),
  250: () => pocket.give(GOLDEN_HAND),
  1000: () => showMoves([{ channel: "persona", id: "champion", data: CHAMPION }]),
};

export const nextStep = (n: number) => LADDER.find((s) => s > n) ?? (Math.floor(n / EVERY) + 1) * EVERY;

const seal = (n: number) => ((n + 1) * 7919).toString(36);

const [mine, setMine] = createSignal(0);
const [press, setPress] = createSignal(0);
export const myHighFives = mine;
export const highFivePress = press;

export const JUKEBOX_AT = 100;
export const jukeboxUnlocked = () => pocket.found(stepId(JUKEBOX_AT)) || myHighFives() >= JUKEBOX_AT;

export function readHighFives() {
  const raw = localStorage.getItem(HIGH_FIVES_STORE);
  if (raw === null) return setMine(0);
  const n = Number(raw);
  const whole = Number.isSafeInteger(n) && n >= 0;
  if (whole && localStorage.getItem(SEAL_STORE) === seal(n)) return setMine(n);
  if (!whole || n >= SILLY) pocket.unlock(COOKED);
  return store(whole ? n : 0);
}

function store(n: number) {
  localStorage.setItem(HIGH_FIVES_STORE, String(n));
  localStorage.setItem(SEAL_STORE, seal(n));
  return setMine(n);
}

let last = -Infinity;

export function countHighFive(now = performance.now()) {
  if (now - last < GAP_MS) return null;
  last = now;
  const was = readHighFives();
  const n = store(was + (pocket.held() === GOLDEN_HAND ? 2 : 1));
  setPress((p) => p + 1);
  if (was < 150 && n >= 150) showSecretMessage("If only there were a better way...", 4000);
  const step = nextStep(was);
  if (step > n) return n;
  showSecretMessage(`Next thing at ${nextStep(n).toLocaleString()}.`, 4000);
  if (!(LADDER as readonly number[]).includes(step)) return n;
  pocket.unlock(stepId(step));
  REWARD[step as (typeof LADDER)[number]]?.();
  return n;
}
