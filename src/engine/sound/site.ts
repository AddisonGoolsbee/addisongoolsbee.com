import { createEffect, createRoot, on } from "solid-js";
import { siteAudio } from "../audio/context";

export { unlockAudio } from "../audio/context";
import { blurbType, changelogVisible, partyModeActive, recursionLevel } from "../../utils/state";
import { takeover } from "../../utils/takeover";
import { midWord } from "../../secrets/typing";
import { RESET_EVENT } from "../../secrets/resetEvent";
import { clapSkin } from "../../features/clapskins/choice";
import { CLAP_URL, clapBuffer, playClap, warmClap } from "../../features/clapskins/sound";
import { autoClapPress, clapButtonInView } from "../../secrets/spots/highfives";
import { muted } from "../../secrets/spots/upgrades";
import { bindLayer, sfx } from "./index";
import { createLayer } from "./layer";

const INTERACTIVE =
  'button:not([disabled]), a[href], [role="button"], [role="tab"], [role="switch"], [data-sfx], summary, select, label, input[type="checkbox"], input[type="radio"], [data-testid="name"]';
const PRESS: [string, string][] = [
  ["[data-high-five]", "highfive"],
  ['[data-testid="name"]', "name"],
];
const clap = clapBuffer();

const clapNow = () => playClap(clapSkin());

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface First {
  type: string;
  target: EventTarget | undefined;
  mouse: boolean;
  button: number;
}

const pathTarget = (e: Event) => targetOf(e.composedPath()[0]);

function targetOf(first: EventTarget | undefined) {
  if (!(first instanceof Element)) return null;
  if (first.getRootNode() !== document) return null;
  const el = first.closest(INTERACTIVE);
  if (!el || el.closest('[data-sfx="off"]')) return null;
  return el;
}

function pressCue(el: Element) {
  const own = (el as HTMLElement).dataset.sfx;
  if (own) return own;
  for (const [sel, id] of PRESS) if (el.matches(sel)) return id;
  return "ui.press";
}

function press(el: Element) {
  const id = pressCue(el);
  if (id === "highfive") clapNow();
  else sfx(id);
}

function delegate() {
  let hovered: Element | null = null;
  window.addEventListener(
    "pointerover",
    (e) => {
      if (e.pointerType !== "mouse") return;
      const el = pathTarget(e);
      if (el === hovered) return;
      hovered = el;
      if (el) sfx("ui.hover");
    },
    { capture: true, passive: true },
  );
  window.addEventListener("pointerdown", onPress, { capture: true, passive: true });
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.repeat || (e.key !== "Enter" && e.key !== " ")) return;
      if (e.key === " " && midWord()) return;
      const el = pathTarget(e);
      if (!el || el.matches("input:not([type=checkbox]):not([type=radio]), select, textarea")) return;
      press(el);
    },
    { capture: true },
  );
}

function onPress(e: Event) {
  const p = e as PointerEvent;
  if (p.pointerType === "mouse" && p.button !== 0) return;
  const el = pathTarget(e);
  if (el) press(el);
}

function watchSignals() {
  createRoot(() => {
    const flip = (sig: () => unknown, onId: string, offId: string) =>
      createEffect(on(sig, (v) => sfx(v ? onId : offId), { defer: true }));
    createEffect(on(autoClapPress, () => !muted() && clapButtonInView() && clapNow(), { defer: true }));
    createEffect(on(clapSkin, warmClap));
    flip(changelogVisible, "panel.open", "panel.close");
    flip(() => blurbType() === "secrets", "secrets.open", "secrets.close");
    flip(partyModeActive, "party.on", "party.off");
    createEffect(on(recursionLevel, (n, prev) => n > (prev ?? 0) && sfx("recursion", { value: n }), { defer: true }));
    createEffect(on(takeover, (now) => now === "travel" && sfx("travel.go", { kind: calm() ? "calm" : "" }), { defer: true }));
  });
}

function watchAttributes() {
  new MutationObserver((records) => {
    for (const r of records) {
      const el = r.target as HTMLElement;
      const now = el.getAttribute(r.attributeName!) ?? "";
      if (now === (r.oldValue ?? "")) continue;
      if (r.attributeName === "data-hovered" && now) sfx("tile.hover");
      else if (r.attributeName === "data-selected" && el.dataset.testid === "projects") sfx(now ? (r.oldValue ? "tile.hover" : "tile.open") : "tile.close");
      else if (r.attributeName === "data-leaving" && now === "true") sfx("travel.back", { kind: calm() ? "calm" : "" });
      else if (r.attributeName === "data-open" && el.dataset.testid === "pocket" && r.oldValue === "1") sfx("pocket.close");
    }
  }).observe(document.body, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["data-hovered", "data-selected", "data-leaving", "data-open"] });
}

export function start(first: First) {
  const ctx = siteAudio()!;
  const layer = createLayer(ctx, ctx.ui);
  layer.preload(CLAP_URL, clap);
  bindLayer(layer);
  delegate();
  watchSignals();
  watchAttributes();
  window.addEventListener(RESET_EVENT, () => sfx("reset"));
  const el = first.type === "pointerdown" && !(first.mouse && first.button !== 0) ? targetOf(first.target) : null;
  if (el) press(el);
}
