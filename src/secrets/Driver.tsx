import { createEffect, on, onCleanup } from "solid-js";
import { defaultBlurbStart } from "../components/Blurb";
import { setProfileImage, stopTune } from "../utils/handlers";
import { setBlurbStart, setMyName, setParticleMode, setProfileSrc } from "../utils/state";
import { pocket } from "../pocket";
import "./extras";
import { currentLooks, FILTER_ORDER, look, NAME_ORDER, showMoves } from "./look";

const EVERY_FILTER = FILTER_ORDER.filter((f) => f !== "prism" && f !== "big" && f !== "small");

const layerIds = () => {
  const l = currentLooks();
  return [
    ...l.persona.map((e) => `persona:${e.id}`),
    ...l.particles.map((e) => `particles:${e.id}`),
    ...l.backdrop.map((e) => `backdrop:${e.id}`),
    ...l.filter.map((id) => `filter:${id}`),
    ...l.name.map((id) => `name:${id}`),
    ...l.marks.map((id) => `marks:${id}`),
    ...l.props.map((id) => `props:${id}`),
    ...l.scene.map((id) => `scene:${id}`),
  ].join(" ");
};

export function applyLookNow() {
  const p = look().persona;
  setProfileSrc(p.portrait);
  setMyName(p.name);
  setBlurbStart(p.blurb ?? defaultBlurbStart);
  setParticleMode(look().particles);
  if (p.title !== document.title && p.id !== "default") document.title = p.title;
}

export default function LookDriver() {
  const root = document.documentElement;
  createEffect(on(() => look().persona.portrait, (src) => void setProfileImage(src), { defer: true }));
  createEffect(on(() => look().persona.name, (name) => setMyName(name), { defer: true }));
  createEffect(on(() => look().persona.blurb, (blurb) => setBlurbStart(blurb ?? defaultBlurbStart), { defer: true }));
  createEffect(on(() => look().persona.title, (title) => (document.title = title), { defer: true }));
  createEffect(on(() => look().persona.sound, (sound) => sound || stopTune(), { defer: true }));
  createEffect(() => setParticleMode(look().particles));
  createEffect(() => ["rainbow", "upside", "echo"].every((s) => look().nameStyles.includes(s as never)) && pocket.unlock("disco-name"));
  createEffect(() => {
    const l = look();
    if (!EVERY_FILTER.every((f) => l.filters.includes(f)) || !NAME_ORDER.every((n) => l.nameStyles.includes(n)) || l.filters.includes("prism")) return;
    pocket.unlock("all-at-once");
    showMoves([{ channel: "filter", id: "prism" }]);
  });
  createEffect(() => {
    const l = look();
    root.dataset.look = layerIds();
    root.dataset.backdrop = l.backdrop;
    root.dataset.scene = [l.scene.slow && "slow", l.scene.gravity && "gravity", l.scene.app && "app"].filter(Boolean).join(" ");
    root.dataset.marks = l.marks.join(" ");
  });
  onCleanup(() => {
    for (const k of ["look", "backdrop", "scene", "marks"]) delete root.dataset[k];
  });
  return null;
}
